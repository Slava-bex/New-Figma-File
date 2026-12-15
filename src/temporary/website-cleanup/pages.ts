// The Website (TEMP) template's extra page rules, on top of the clean-up and the old file
// leftovers (src/create/clean-up.ts, src/temporary/old-file-leftovers). Blank has few
// pages, so the clean-up would leave the old files' other pages alone; these rules
// handle them:
// - Known pages: named like a top-level page of another template ("❖  Local components",
//   "🗄️  Archive", "📄  Change log", "💻  Design") or like an old plugin's page ("Design
//   Decisions", "Specs", "Playground", "Ready for Dev"…), loosely (see namesMatch). Empty
//   (nothing besides the old plugin's untouched placeholders, also in their subpages):
//   removed with their subpages. Otherwise kept, named like the other template's page, or
//   else tidied: emoji, then two spaces, then the name in sentence case ("📄  Design decisions").
// - Empty pages with a generic name ("Exploration", "Page 2"…; not "Page 1", which Create
//   takes over), top-level or subpages: removed.
// - An orphan subpage (right after a divider) with content can become the main design page,
//   like an old Ready for Dev or Playground page's only subpage (see websitePromotion).
// - Create adds no empty main design page when the file already has design content (see
//   websiteSkipMainPage).

import { withSubpages, orphanSubpages, type PageGroup } from '../../create/page-structure';
import { NOT_DESIGN_PAGES } from '../../create/existing-design-pages';
import { debugLog } from '../../debug-log';
import { namesMatch } from '../../name-matching';
import { DEFAULT_PAGE_NAME, fileGroups, indentOf, isDividerName, isSubpageName, templateParents, TEMPLATES, type PageNamer, type TemplateDef } from '../../templates';
import { isThumbnailPageName } from '../../thumbnail-page';
import { findPromotion, isGenericName, oldDesignParents, type Promotion } from '../old-file-leftovers/main-design-page';
import { LEFTOVER_PAGE_NAMES, READY_FOR_DEV_NAMES } from '../old-file-leftovers/old-placeholders';
import { userContentOn } from '../old-file-leftovers/untouched-pages';
import { WEBSITE_ID } from './template';

/** The other templates' top-level pages (no thumbnail, dividers or names with placeholders), and whether each is a main design page. */
function templatePages(): { name: string; main: boolean }[] {
  const pages = new Map<string, boolean>();
  for (const template of TEMPLATES) {
    if (template.id === WEBSITE_ID) continue;
    const parents = templateParents(template.pages);
    template.pages.forEach((page, index) => {
      if (parents[index] !== null || isDividerName(page.name) || page.name.includes('[') || isThumbnailPageName(page.name)) return;
      pages.set(page.name, (pages.get(page.name) ?? false) || page.name === template.mainDesignPage);
    });
  }
  return [...pages].map(([name, main]) => ({ name, main }));
}

const OLD_PAGE_NAMES = [...LEFTOVER_PAGE_NAMES, ...READY_FOR_DEV_NAMES];

/** A known page's clean name (see the top of this file), or null for any other page. */
function knownPageName(name: string): string | null {
  const template = templatePages().find((page) => namesMatch(page.name, name));
  if (template) return template.name;
  return OLD_PAGE_NAMES.some((old) => namesMatch(name, old)) ? tidyName(name) : null;
}

/**
 * A page name tidied like the templates' names: its emoji (or other symbols) in front,
 * then two spaces, then the name in sentence case; abbreviations ("PMS") stay. The indent stays.
 */
export function tidyName(name: string): string {
  const indent = indentOf(name);
  const [, symbols = '', rest = ''] = name.trim().replace(/\s+/g, ' ').match(/^([^\p{L}\p{N}\s]*)\s*(.*)$/u) ?? [];
  const words = rest.split(' ').map((word, index) => {
    if (/^[\p{Lu}\p{N}&]{2,}$/u.test(word)) return word;
    return index === 0 ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word.toLowerCase();
  });
  const text = words.join(' ');
  return indent + (symbols ? `${symbols}  ${text}` : text);
}

const isGenericPageName = (name: string) => isGenericName(name) || /^page\s*\d+$/i.test(name.trim());

/** What makes the first of `pages` worth keeping (see userContentOn), or null when they're all empty. */
async function contentOn(pages: PageNode[], nameOf: PageNamer): Promise<string | null> {
  for (const page of pages) {
    try {
      const content = await userContentOn(page);
      if (content) return `'${nameOf(page).trim()}' has ${content}`;
    } catch (error) {
      return `couldn't check '${nameOf(page).trim()}': ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  return null;
}

/**
 * The extra removals and renames (see the top of this file), for the clean-up's plan.
 * `pages`: the file's pages in order; `usedPages`: the pages matched to the template's;
 * `removed`: the pages the plan removes already; `nameOf`: their names as planned.
 */
export async function websitePageCleanup(
  pages: readonly PageNode[],
  usedPages: readonly PageNode[],
  removed: ReadonlySet<PageNode>,
  nameOf: PageNamer,
): Promise<{ removals: PageGroup[]; renames: { page: PageNode; newName: string; line: string }[] }> {
  const parentOf = fileGroups(pages, nameOf);
  const subpagesOf = (page: PageNode) => pages.filter((p) => parentOf.get(p) === page && !removed.has(p));
  const handled = new Set<PageNode>();
  const untouchable = (page: PageNode) => page.isPageDivider || removed.has(page) || usedPages.includes(page) || handled.has(page);
  const removals: PageGroup[] = [];
  const renames: { page: PageNode; newName: string; line: string }[] = [];
  const kept: string[] = [];

  const remove = (page: PageNode, subpages: PageNode[], line: string) => {
    removals.push({ page, name: nameOf(page).trim(), subpages: subpages.map((p) => ({ page: p, name: nameOf(p).trim() })), line });
    for (const p of [page, ...subpages]) handled.add(p);
  };

  for (const page of pages) {
    if (untouchable(page) || parentOf.has(page)) continue;
    const name = nameOf(page);
    const clean = knownPageName(name);
    if (clean === null) continue;
    const subpages = subpagesOf(page);
    if (subpages.some((p) => usedPages.includes(p))) continue;
    const content = await contentOn([page, ...subpages], nameOf);
    if (!content) {
      remove(page, subpages, `Removed empty page '${name.trim()}'${withSubpages(subpages.length)}`);
      continue;
    }
    kept.push(`Keeping '${name.trim()}': ${content}`);
    handled.add(page);
    if (clean !== name) renames.push({ page, newName: clean, line: `Renamed '${name.trim()}' to '${clean.trim()}'` });
  }

  for (const page of pages) {
    if (untouchable(page)) continue;
    const name = nameOf(page).trim();
    if (!isGenericPageName(name) || namesMatch(name, DEFAULT_PAGE_NAME)) continue;
    const parent = parentOf.get(page);
    const subpages = parent ? [] : subpagesOf(page);
    if (subpages.some((p) => usedPages.includes(p))) continue;
    if (await contentOn([page, ...subpages], nameOf)) continue;
    const line = parent
      ? `Removed empty subpage '${name}' of '${nameOf(parent).trim()}'`
      : `Removed empty page '${name}'${withSubpages(subpages.length)}`;
    remove(page, subpages, line);
  }

  if (kept.length) debugLog(`Website pages kept:\n${kept.join('\n')}`);
  return { removals, renames };
}

/** The pages that go last, in this order, each behind a divider (see sidePagesLast). */
const LAST_PAGES = ['Local components', 'Archive'];
/** The page that goes with the thumbnail page, right after it, before the first divider (see sidePagesLast). */
const WITH_THUMBNAIL = 'Design decisions';

/**
 * `order` (the clean-up's planned order) with the Design decisions page (and its subpages)
 * right after the thumbnail page (and its subpages), in its group before the first divider;
 * and the Local components page, then the Archive page (named like "❖  Local components",
 * "🗄️  Archive"), each with its subpages, last, each behind a divider: the one already
 * before it, else a spare one (taken out of `spareDividers`, the dividers the plan
 * removes), else a new one (`addDividersBefore`). Dividers that end up first or in a row
 * join the spares. Without any of these pages, `order` as it is.
 */
export function sidePagesLast(
  order: readonly PageNode[],
  spareDividers: PageNode[],
  groups: Map<PageNode, PageNode[]>,
  isDivider: (page: PageNode) => boolean,
  nameOf: PageNamer,
): { order: PageNode[]; addDividersBefore: PageNode[] } {
  const isTopLevel = (page: PageNode) => !isDivider(page) && !isSubpageName(nameOf(page));
  const groupOf = (page: PageNode) => [page, ...(groups.get(page) ?? [])];
  const lastGroups: PageNode[][] = [];
  for (const name of LAST_PAGES) {
    const page = order.find((p) => isTopLevel(p) && namesMatch(nameOf(p), name) && !lastGroups.some((g) => g[0] === p));
    if (page) lastGroups.push(groupOf(page));
  }
  const decisions = order.find((p) => isTopLevel(p) && namesMatch(nameOf(p), WITH_THUMBNAIL));
  const firstGroup = decisions ? groupOf(decisions) : [];
  if (lastGroups.length === 0 && firstGroup.length === 0) return { order: [...order], addDividersBefore: [] };
  const moving = new Set([...lastGroups.flat(), ...firstGroup]);
  // Design decisions right after the thumbnail page's group (or first, without one).
  const thumbnail = order.find((p) => isTopLevel(p) && isThumbnailPageName(nameOf(p)));
  const withThumbnail = thumbnail ? groupOf(thumbnail) : [];
  const ordered: PageNode[] = [];
  if (firstGroup.length && !thumbnail) ordered.push(...firstGroup);
  for (const page of order) {
    if (!moving.has(page)) ordered.push(page);
    if (firstGroup.length && page === withThumbnail[withThumbnail.length - 1]) ordered.push(...firstGroup);
  }
  const result: PageNode[] = [];
  for (const page of ordered) {
    if (isDivider(page) && (result.length === 0 || isDivider(result[result.length - 1]))) spareDividers.push(page);
    else result.push(page);
  }
  const addDividersBefore: PageNode[] = [];
  for (const group of lastGroups) {
    if (result.length && !isDivider(result[result.length - 1])) {
      const spare = spareDividers.shift();
      if (spare) result.push(spare);
      else addDividersBefore.push(group[0]);
    }
    result.push(...group);
  }
  return { order: result, addDividersBefore };
}

/**
 * The page to become the main design page: like findPromotion, and also an orphan subpage
 * (right after a divider) with content, when it's the only one and the file has no old
 * Ready for Dev or Playground page with subpages (with both, it's unclear which holds the
 * design work). A generic name gets the main design page's name; any other stays.
 */
export async function websitePromotion(
  template: TemplateDef,
  mainPage: string | null,
  pages: readonly PageNode[],
  nameOf: PageNamer,
): Promise<Promotion | null> {
  // By their names as they are: the clean-up may already plan to remove their indent.
  const orphans: PageNode[] = [];
  for (const page of orphanSubpages(pages, (p) => p.name)) if (await userContentOn(page)) orphans.push(page);
  if (orphans.length === 0) return findPromotion(template, mainPage, pages, nameOf);
  const main = template.mainDesignPage;
  if (!main || isSubpageName(main) || !mainPage) return null;
  const { topLevel, parents } = oldDesignParents(pages, nameOf);
  if (topLevel.some((page) => namesMatch(nameOf(page), mainPage))) return null;
  if (parents.length || orphans.length > 1) {
    debugLog(`Orphan subpage not promoted to the main design page: ${[...parents, ...orphans].map((p) => `'${p.name.trim()}'`).join(', ')} could hold it`);
    return null;
  }
  const [orphan] = orphans;
  const oldName = orphan.name.trim();
  return isGenericName(oldName)
    ? { subpage: orphan, newName: mainPage, renamed: true, parentName: '', line: `Made '${oldName}' the main design page '${mainPage.trim()}'` }
    : { subpage: orphan, newName: oldName, renamed: false, parentName: '', line: `Made '${oldName}' the main design page, keeping its name` };
}

/**
 * Why Create shouldn't add an empty main design page (`mainPage`, as named in this file),
 * or null: when nothing becomes the main design page (no page of its name, no "Page 1"
 * to take over, nothing to promote) and the file already has design content: a page with
 * content that isn't the thumbnail page or a known non-design page (Local components,
 * Archive, Design decisions, Guides, Guidelines, Change log), or one of their subpages.
 */
export async function websiteSkipMainPage(template: TemplateDef, mainPage: string | null, pages: readonly PageNode[]): Promise<{ reason: string } | null> {
  if (!mainPage) return null;
  // Top-level pages only, as Create matches them (a subpage "// Pricing" isn't the main design page "Pricing").
  const topLevel = pages.filter((page) => !page.isPageDivider && !isSubpageName(page.name));
  if (topLevel.some((page) => namesMatch(page.name, mainPage) || namesMatch(page.name, DEFAULT_PAGE_NAME))) return null;
  if (await websitePromotion(template, mainPage, pages, (page) => page.name)) return null;
  const sidePages = [...templatePages().filter((page) => !page.main).map((page) => page.name), ...NOT_DESIGN_PAGES];
  const parentOf = fileGroups(pages);
  for (const page of pages) {
    const top = parentOf.get(page) ?? page;
    if (page.isPageDivider || isThumbnailPageName(top.name) || sidePages.some((name) => namesMatch(top.name, name))) continue;
    const content = await contentOn([page], (p) => p.name);
    if (!content) continue;
    debugLog(`Website: no empty main design page, ${content}`);
    return { reason: `Skipped creating '${mainPage.trim()}': existing design pages found` };
  }
  return null;
}
