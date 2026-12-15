// Create's clean-up of the file's existing pages, on its own, without building anything
// (CLEAN_UP_BOX_ON_DONE and CLEAN_UP_AFTER_CREATE in code.ts). First works out everything it would
// do, changing nothing (planCleanUp): Check shows that, Clean up then does it.
//
// What it does, for the form's template:
// - empty pages named like dividers ("––––––––") become Figma dividers (see dashNamedPages),
// - orphan subpages lose their leading spaces,
// - pages with a similar name get the template's name,
// - the pages are put in template order; the pages the template doesn't use go where
//   Create puts them, or where the main design page would be if the file has none,
// - dividers only stay between pages (not first, last, or right after another one,
//   e.g. around a template page the file doesn't have); the file's dividers take
//   those places, extra ones are removed. The result is the same on every run.
// Nothing is created: missing template pages and dividers stay missing, "Page 1" isn't
// taken over, and no content, cover or background changes. It stays on the current page.

import { saveBackupVersion } from '../backup';
import { nameFor, usesNamePlaceholder } from '../placeholders';
import { findLeftovers, findPromotion, hasLeftoverPages, ownMainPageCandidates, userContentOn } from '../temporary/old-file-leftovers'; // TEMPORARY: old-file-leftovers
import { fileGroups, indentOf, isDividerName, templateParents, usableTemplate, isFigmaDivider, type DividerCheck, type TemplateDef } from '../templates';
import type { NewFileData } from '../types';
import {
  applyPageOrder,
  dashNamedPages,
  dividerReplacedLine,
  findExistingPage,
  groupsAfterRun,
  movedLine,
  movedPages,
  orphanSubpages,
  removePageGroups,
  replaceWithDividers,
  stuckLine,
  type Entry,
  type PageGroup,
} from './page-structure';
import { debugLog } from '../debug-log'; // TEMPORARY: old-file-leftovers
import { sidePagesLast, isWebsiteCleanup, websitePageCleanup, websitePromotion, websiteSkipMainPage } from '../temporary/website-cleanup'; // TEMPORARY: website-cleanup

/** What the clean-up would do (see planCleanUp). */
interface CleanUpPlan {
  /** New page names, in the order they're decided. */
  renames: Map<PageNode, string>;
  /** The report lines for the renames (dividers' names aren't reported, as in Create). */
  renameLines: string[];
  /** Dividers to remove: more than the template has, or right after another one. */
  extraDividers: PageNode[];
  /** Pages to remove with their subpages, each with its report line. */
  removals: PageGroup[];
  /** The pages that stay, in their new order. */
  order: PageNode[];
  /** The top-level pages that stay (dividers left out), in their order before: to tell which moved. */
  topLevelBefore: PageNode[];
  /** Each top-level page's subpages, which move along with it. */
  groups: Map<PageNode, PageNode[]>;
  addDividersBefore?: PageNode[]; // TEMPORARY: website-cleanup (a new divider goes right before each of these pages, see sidePagesLast)
}

/** Check: what Clean up would do for `data`'s template, in its report's words. Changes nothing. */
/**
 * Whether the file is worth Clean up (CLEAN_UP_BOX_ON_DONE, CLEAN_UP_AFTER_CREATE in code.ts): for now only
 * files with old plugin leftovers, by page name (see src/temporary/old-file-leftovers).
 * Without that rule, every file.
 */
export function worthCleaningUp(): boolean {
  const rules: (() => boolean)[] = [];
  rules.push(hasLeftoverPages); // TEMPORARY: old-file-leftovers
  return rules.every((rule) => rule());
}

export async function checkCleanUp(data: NewFileData): Promise<string[]> {
  const template = usableTemplate(data.fileType);
  // Planned as if the pages to become dividers already were.
  const dashPages = await dashNamedPages(figma.root.children);
  const plan = await planCleanUp(template, data, (page) => page.isPageDivider || dashPages.includes(page));
  const name = (page: PageNode) => plan.renames.get(page) ?? page.name;
  return [
    ...dashPages.map((page) => dividerReplacedLine(page.name)),
    ...plan.renameLines,
    ...dividerLines(plan.extraDividers.length),
    ...plan.removals.map((group) => group.line),
    ...movedPages(plan.topLevelBefore, plan.order).map((page) => movedLine(name(page), plan.groups.get(page)?.length ?? 0)),
    ...(plan.addDividersBefore ?? []).map((page) => dividerAddedLine(name(page))), // TEMPORARY: website-cleanup
  ];
}

/**
 * Clean up: does what checkCleanUp lists, after saving a backup to the version history.
 * Returns the report lines (what it did, and what Figma refused) and the names of the
 * pages it removed, with their subpages (e.g. to drop earlier report lines about them).
 */
export async function cleanUpFile(data: NewFileData): Promise<{ lines: string[]; removedPages: string[] }> {
  const template = usableTemplate(data.fileType);
  const dashPages = await dashNamedPages(figma.root.children);
  let plan = await planCleanUp(template, data, (page) => page.isPageDivider || dashPages.includes(page));
  await saveBackupVersion('cleanUp');

  // First the new dividers, then the rest, planned again with them in place.
  const lines = await replaceWithDividers(dashPages);
  if (dashPages.length) plan = await planCleanUp(template, data);
  lines.push(...plan.renameLines);
  for (const [page, name] of plan.renames) {
    try {
      page.name = name;
    } catch (error) {
      lines.push(`Couldn't rename '${page.name.trimStart()}': ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const dividers = await removePageGroups(plan.extraDividers.map((page) => ({ page, name: page.name, subpages: [], line: '' })));
  lines.push(...dividerLines(dividers.removed.length), ...dividers.failed);
  const { removed, failed } = await removePageGroups(plan.removals);
  lines.push(...removed, ...failed);
  // TEMPORARY: website-cleanup (start)
  for (const before of plan.addDividersBefore ?? []) {
    if (before.removed) continue;
    try {
      plan.order.splice(plan.order.indexOf(before), 0, figma.createPageDivider());
      lines.push(dividerAddedLine(before.name));
    } catch (error) {
      lines.push(`Couldn't add a divider before '${before.name.trim()}': ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  // TEMPORARY: website-cleanup (end)
  const stuck = applyPageOrder(plan.order);
  lines.push(...stuck.map(stuckLine));
  const stayed = plan.topLevelBefore.filter((page) => !page.removed);
  for (const page of movedPages(stayed, figma.root.children).filter((p) => !stuck.includes(p))) {
    lines.push(movedLine(page.name, plan.groups.get(page)?.length ?? 0));
  }
  const removedPages = plan.removals.flatMap((group) => [group, ...group.subpages].filter((p) => p.page.removed).map((p) => p.name));
  return { lines, removedPages };
}

// TEMPORARY: old-file-leftovers (start)
/**
 * For Create (with CLEAN_UP_AFTER_CREATE in code.ts), before it matches pages: the
 * subpage that becomes the main design page (see findPromotion), so Create uses it
 * instead of making a new one: renamed to it (a generic name), or under its own name
 * (`asMainPage`). Never throws.
 */
export async function promotionBeforeCreate(
  data: NewFileData,
): Promise<{ page: PageNode; newName: string; line: string; asMainPage: boolean } | null> {
  if (figma.editorType !== 'figma') return null;
  const template = usableTemplate(data.fileType);
  try {
    const promotion = await promotionFor(template, data, figma.root.children, (page) => page.name);
    if (!promotion) return null;
    const { subpage, newName, renamed, parentName, line } = promotion;
    if (renamed) return { page: subpage, newName, line, asMainPage: false };
    const of = parentName ? ` (subpage of '${parentName}')` : '';
    return { page: subpage, newName, line: `Made '${newName}'${of} the main design page, keeping its name`, asMainPage: true };
  } catch (error) {
    console.warn("Couldn't check for an old main design page", error);
    return null;
  }
}

/**
 * For Create (with CLEAN_UP_AFTER_CREATE in code.ts): when the file has more than one
 * page of the user's own that could be its main design page (see ownMainPageCandidates),
 * why Create shouldn't add an empty one; otherwise null. Never throws.
 */
export async function ownMainPagesBeforeCreate(data: NewFileData): Promise<{ reason: string } | null> {
  if (figma.editorType !== 'figma') return null;
  const template = usableTemplate(data.fileType);
  const mainPage = mainPageName(template, data);
  try {
    if (isWebsiteCleanup(template.id)) return await websiteSkipMainPage(template, mainPage, figma.root.children); // TEMPORARY: website-cleanup
    // One is enough: a single one that could be promoted already is (see promotionBeforeCreate).
    const own = await ownMainPageCandidates(template, mainPage, figma.root.children, (page) => page.name);
    if (own.length === 0 || !mainPage) return null;
    debugLog(`Existing design pages:\n${own.map((page) => page.name.trim()).join('\n')}`);
    return { reason: `Skipped creating '${mainPage.trim()}': existing design pages found` };
  } catch (error) {
    console.warn("Couldn't check for the file's own design pages", error);
    return null;
  }
}

/**
 * For Create's existing design pages check (see src/create/existing-design-pages.ts): whether `page`
 * has content besides the old plugin's untouched placeholders (see userContentOn).
 */
export async function userContentBeforeCreate(page: PageNode): Promise<boolean> {
  return !!(await userContentOn(page).catch(() => 'unchecked'));
}

/** The subpage to become the main design page for `data` (see findPromotion), or null. Changes nothing. */
async function promotionFor(template: TemplateDef, data: NewFileData, pages: readonly PageNode[], nameOf: (page: PageNode) => string) {
  const mainPage = mainPageName(template, data);
  if (isWebsiteCleanup(template.id)) return websitePromotion(template, mainPage, pages, nameOf); // TEMPORARY: website-cleanup
  return findPromotion(template, mainPage, pages, nameOf);
}

/** The template's main design page as named for `data`, or null without one, or when it needs the title and there's none. */
function mainPageName(template: TemplateDef, data: NewFileData): string | null {
  const main = template.mainDesignPage;
  if (!main || (!data.name && usesNamePlaceholder(main, template))) return null;
  return indentOf(main) + nameFor(main.trimStart(), template, data);
}
// TEMPORARY: old-file-leftovers (end)

/** What the clean-up would do (see the top of this file), with the file as it is. Changes nothing. */
async function planCleanUp(template: TemplateDef, data: NewFileData, isDivider: DividerCheck = isFigmaDivider): Promise<CleanUpPlan> {
  const pages = [...figma.root.children];
  const renames = new Map<PageNode, string>();
  const nameOf = (page: PageNode) => renames.get(page) ?? page.name;
  const renameLines: string[] = [];

  for (const page of orphanSubpages(pages, undefined, isDivider)) {
    renames.set(page, page.name.trimStart());
    renameLines.push(`Removed leading spaces from '${page.name.trimStart()}'`);
  }
  // TEMPORARY: old-file-leftovers (start)
  // An old "Ready for Dev" or "Playground" page's only subpage with content can become
  // the main design page, before the pages are matched (its parent is then removed as a leftover).
  if (figma.editorType === 'figma') {
    const promotion = await promotionFor(template, data, pages, nameOf).catch((error) => {
      console.warn("Couldn't check for an old main design page", error);
      return null;
    });
    if (promotion) {
      renames.set(promotion.subpage, promotion.newName);
      renameLines.push(promotion.line);
    }
  }
  // TEMPORARY: old-file-leftovers (end)

  // The template's pages, matched to the file's like Create does, but without creating
  // any: a subpage only among its parent's subpages, a top-level page among the
  // top-level pages. `sequence`: the template's top-level pages and dividers, in order,
  // as far as the file has them (dividers get their pages below).
  const fileParent = fileGroups(pages, nameOf, isDivider);
  const parents = templateParents(template.pages);
  const resolved: (PageNode | null)[] = [];
  const entries: Entry[] = [];
  const matched = new Set<PageNode>();
  const sequence: Slot[] = [];
  let mainPage: PageNode | null = null;
  for (const [index, def] of template.pages.entries()) {
    resolved[index] = null;
    const parentIndex = parents[index];
    const parentPage = parentIndex === null ? null : resolved[parentIndex];
    if (parentIndex !== null && !parentPage) continue; // its parent isn't in the file
    if (isDividerName(def.name)) {
      sequence.push({ divider: def.name });
      continue;
    }
    const isMain = !!template.mainDesignPage && def.name === template.mainDesignPage;
    const found = matchPage(def.name, parentPage);
    if (!found) {
      if (isMain && !parentPage) sequence.push('main');
      continue;
    }
    resolved[index] = found;
    entries.push({ page: found, parent: parentPage });
    if (!parentPage) sequence.push(found);
    if (isMain) mainPage ??= found;
  }

  /** The file's page for a template page, renamed if needed (in `renames`), or null. */
  function matchPage(templateName: string, parentPage: PageNode | null): PageNode | null {
    // Without a name in the form, a page named after it (e.g. "🚧  CONCEPT: [Project name]")
    // can't be matched: it's left as it is.
    if (!data.name && usesNamePlaceholder(templateName, template)) return null;
    // Placeholders are filled after the indent, which tidying would otherwise remove.
    const name = indentOf(templateName) + nameFor(templateName.trimStart(), template, data);
    const pool = parentPage ? pages.filter((p) => fileParent.get(p) === parentPage) : pages.filter((p) => !fileParent.has(p));
    const available = pool.filter((p) => !matched.has(p) && !isDivider(p));
    const found = findExistingPage(name, available, { subpage: !!parentPage, nameOf });
    if (!found) return null;
    const oldName = nameOf(found.page);
    if (found.newName !== oldName) {
      renames.set(found.page, found.newName);
      renameLines.push(`Renamed '${oldName.trimStart()}' to '${found.newName.trimStart()}'`);
    }
    matched.add(found.page);
    return found.page;
  }

  const removals: PageGroup[] = [];
  // TEMPORARY: old-file-leftovers (start)
  // Pages an old plugin version created that nobody used (see src/temporary/old-file-leftovers).
  if (figma.editorType === 'figma') {
    try {
      removals.push(...(await findLeftovers(template, pages, entries.map((entry) => entry.page), nameOf)));
    } catch (error) {
      console.warn("Couldn't check for old file leftovers", error);
    }
  }
  // TEMPORARY: old-file-leftovers (end)
  // TEMPORARY: website-cleanup (start)
  // The Website (TEMP) template's own rules for the pages Blank doesn't have (see src/temporary/website-cleanup/pages.ts).
  if (isWebsiteCleanup(template.id)) {
    try {
      const planned = new Set(removals.flatMap((group) => [group.page, ...group.subpages.map((s) => s.page)]));
      const website = await websitePageCleanup(pages, entries.map((entry) => entry.page), planned, nameOf);
      removals.push(...website.removals);
      for (const { page, newName, line } of website.renames) {
        renames.set(page, newName);
        renameLines.push(line);
      }
    } catch (error) {
      console.warn("Couldn't check the website file's pages", error);
    }
  }
  // TEMPORARY: website-cleanup (end)
  const removed = new Set(removals.flatMap((group) => [group.page, ...group.subpages.map((s) => s.page)]));
  const staying = pages.filter((page) => !removed.has(page));

  const groups = groupsAfterRun(entries, staying, fileParent);
  const withGroups = (list: PageNode[]) => list.flatMap((page) => [page, ...(groups.get(page) ?? [])]);

  // The file's other top-level pages (the ones the template didn't use) go where Create
  // puts them: just before the first divider after the main design page (or at the end).
  // Without a main design page in the file, they take its place; without one in the
  // template, they go at the end.
  const others = staying.filter((page) => !isDivider(page) && !matched.has(page) && !fileParent.has(page));
  const mainAt = sequence.indexOf(mainPage ?? 'main');
  let othersAt = sequence.length;
  if (mainAt !== -1 && !mainPage) othersAt = mainAt;
  else if (mainAt !== -1) {
    const divider = sequence.findIndex((slot, i) => i > mainAt && isDividerSlot(slot));
    if (divider !== -1) othersAt = divider;
  }
  const slots: Slot[] = [...sequence.slice(0, othersAt), ...(others.length ? ['others' as const] : []), ...sequence.slice(othersAt)];

  // Dividers only between pages: not first, not last, not right after another one
  // (template pages that aren't in the file, or removed pages, between them). That way
  // the result is the same on every run.
  const tidy: Slot[] = [];
  for (const slot of slots) {
    if (slot === 'main') continue;
    if (isDividerSlot(slot) && (tidy.length === 0 || isDividerSlot(tidy[tidy.length - 1]))) continue;
    tidy.push(slot);
  }
  while (tidy.length && isDividerSlot(tidy[tidy.length - 1])) tidy.pop();

  // The file's dividers take those places, in order; the rest are removed.
  const extraDividers = staying.filter(isDivider);
  const order: PageNode[] = [];
  for (const slot of tidy) {
    if (slot === 'others') order.push(...withGroups(others));
    else if (isDividerSlot(slot)) {
      const divider = extraDividers.shift();
      if (!divider) continue;
      if (divider.name !== slot.divider) renames.set(divider, slot.divider);
      order.push(divider);
    } else if (slot !== 'main') order.push(...withGroups([slot]));
  }
  for (const page of staying) if (!order.includes(page) && !extraDividers.includes(page)) order.push(page); // shouldn't happen
  // TEMPORARY: website-cleanup (start)
  const sideLast = isWebsiteCleanup(template.id) ? sidePagesLast(order, extraDividers, groups, isDivider, nameOf) : null;
  if (sideLast) order.splice(0, order.length, ...sideLast.order);
  // TEMPORARY: website-cleanup (end)

  return {
    renames,
    renameLines,
    extraDividers,
    removals,
    order,
    topLevelBefore: staying.filter((page) => !isDivider(page) && !fileParent.has(page)),
    groups,
    addDividersBefore: sideLast?.addDividersBefore ?? [], // TEMPORARY: website-cleanup
  };
}

/**
 * A place in the template's top-level order: a page of the file, a divider (the
 * template's name for it), the main design page the file doesn't have ('main'), or the
 * file's pages the template doesn't use ('others').
 */
type Slot = PageNode | { divider: string } | 'main' | 'others';
const isDividerSlot = (slot: Slot): slot is { divider: string } => typeof slot === 'object' && 'divider' in slot;

const dividerAddedLine = (name: string) => `Added a divider before '${name.trim()}'`; // TEMPORARY: website-cleanup

function dividerLines(count: number): string[] {
  if (count === 0) return [];
  return [count === 1 ? 'Removed 1 extra divider' : `Removed ${count} extra dividers`];
}
