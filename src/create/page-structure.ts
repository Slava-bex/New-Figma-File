// The file's pages, for Create and its clean-up (clean-up.ts): matching the template's
// pages to the file's, ordering them, and removing pages. The functions that only work
// something out take a `nameOf`, so the clean-up can plan with the names it would give.

import { namesMatch } from '../name-matching';
import { fileGroups, indentOf, isDividerName, isFigmaDivider, isSubpageName, type DividerCheck, type PageNamer } from '../templates';
import { isThumbnailPageName } from '../thumbnail-page';

const currentName: PageNamer = (page) => page.name;

/** A template page as it ended up in the file, with its parent's page if it's a subpage. */
export interface Entry {
  page: PageNode;
  parent: PageNode | null;
}

/**
 * The file's page for a template page named `name` (placeholders filled), among
 * `available`, and the name it should get:
 * - a page with exactly that name, kept as it is,
 * - or a page with a similar name (see namesMatch), renamed. A thumbnail page also
 *   matches the file's page of the other thumbnail name (e.g. "Cover" for "📷  Thumbnail"),
 *   after any page of its own name. A subpage (`subpage`) keeps its own indent (leading
 *   spaces), so the file's nesting stays; when only the indent differed, its name stays.
 */
export function findExistingPage(
  name: string,
  available: readonly PageNode[],
  { subpage, nameOf = currentName }: { subpage: boolean; nameOf?: PageNamer },
): { page: PageNode; newName: string } | null {
  const exact = available.find((p) => nameOf(p) === name);
  if (exact) return { page: exact, newName: name };
  const similar =
    available.find((p) => namesMatch(nameOf(p), name)) ??
    (isThumbnailPageName(name) ? available.find((p) => isThumbnailPageName(nameOf(p))) : undefined);
  if (!similar) return null;
  return { page: similar, newName: subpage ? indentOf(nameOf(similar)) + name.trimStart() : name };
}

/**
 * Orphan subpages: pages named like subpages (2+ leading spaces) with no page above
 * them in their group, i.e. right after a divider (or at the start of the file),
 * possibly after other orphans. Their leading spaces should go, so they become normal
 * pages (and can match the template's pages).
 */
export function orphanSubpages(order: readonly PageNode[], nameOf: PageNamer = currentName, isDivider: DividerCheck = isFigmaDivider): PageNode[] {
  const parentOf = fileGroups(order, nameOf, isDivider);
  return order.filter((page) => !isDivider(page) && isSubpageName(nameOf(page)) && !parentOf.has(page));
}

/**
 * Empty pages named like a divider (only dashes and spaces, e.g. "––––––––") that aren't
 * Figma dividers: made before Figma had dividers, so Figma still shows them as pages.
 * They should become real dividers. Pages with content stay pages (a divider can't
 * hold any). Figma design files only (FigJam has no dividers to make).
 */
export async function dashNamedPages(pages: readonly PageNode[]): Promise<PageNode[]> {
  if (figma.editorType !== 'figma') return [];
  const found: PageNode[] = [];
  for (const page of pages) {
    if (page.isPageDivider || !isDividerName(page.name)) continue;
    await page.loadAsync();
    if (page.children.length === 0) found.push(page);
  }
  return found;
}

/** "Replaced page '––––––––' with a divider". */
export const dividerReplacedLine = (name: string) => `Replaced page '${name.trim()}' with a divider`;

/**
 * Replaces each page (see dashNamedPages) with a Figma divider in its place. Moves off
 * the current page first if it's one of them. Returns the report lines, also for what
 * Figma refused (that page stays).
 */
export async function replaceWithDividers(pages: readonly PageNode[]): Promise<string[]> {
  const lines: string[] = [];
  if (pages.includes(figma.currentPage)) {
    const other = figma.root.children.find((page) => !pages.includes(page) && !page.isPageDivider);
    if (other) await figma.setCurrentPageAsync(other).catch((error) => console.warn("Couldn't switch pages", error));
  }
  for (const page of pages) {
    const name = page.name;
    let divider: PageNode | null = null;
    try {
      divider = figma.createPageDivider();
      figma.root.insertChild(figma.root.children.indexOf(page), divider);
      page.remove();
      lines.push(dividerReplacedLine(name));
    } catch (error) {
      if (divider && !divider.removed) divider.remove();
      lines.push(`Couldn't replace page '${name.trim()}' with a divider: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return lines;
}

/**
 * Each top-level page's subpages after the run, in order. The file's own subpages
 * keep their order (whether the template used them or not); a template subpage that
 * was created goes right after the one matched to the template's previous subpage
 * in that group, or right after the parent. `pages`: the file's pages, removed ones
 * left out.
 */
export function groupsAfterRun(entries: Entry[], pages: readonly PageNode[], fileParent: Map<PageNode, PageNode>) {
  const groups = new Map<PageNode, PageNode[]>();
  for (const page of pages) {
    const parent = fileParent.get(page);
    if (!parent || page.removed) continue;
    groups.set(parent, [...(groups.get(parent) ?? []), page]);
  }
  const previous = new Map<PageNode, PageNode>();
  for (const { page, parent } of entries) {
    if (!parent) continue;
    const group = groups.get(parent) ?? [];
    if (!group.includes(page)) {
      const after = previous.get(parent);
      group.splice(after ? group.indexOf(after) + 1 : 0, 0, page);
    }
    groups.set(parent, group);
    previous.set(parent, page);
  }
  return groups;
}

/**
 * The pages in template order, each top-level page followed by its group's subpages
 * (see groupsAfterRun). The file's other top-level pages (the ones the template didn't
 * use), with their subpages, go just before the first divider after the main design
 * page (`mainTop`: its top-level page), so they end up in its group. Without a main
 * design page in the file: where it would be (`mainMissingAt`: how many of the
 * template's top-level pages come before it), like the clean-up puts them; otherwise,
 * or without a divider after it, at the end. `pages`: the file's pages, removed ones
 * left out.
 */
export function templatePageOrder(
  entries: Entry[],
  groups: Map<PageNode, PageNode[]>,
  mainTop: PageNode | null,
  pages: readonly PageNode[],
  fileParent: Map<PageNode, PageNode>,
  mainMissingAt: number | null = null,
): PageNode[] {
  const topLevel = entries.filter((e) => !e.parent).map((e) => e.page);
  const ordered = [...new Set(topLevel)];
  const inTemplate = new Set(entries.map((e) => e.page));
  const others = pages.filter((p) => !p.removed && !inTemplate.has(p) && !fileParent.has(p));
  const start = mainTop ? ordered.indexOf(mainTop) : -1;
  const divider = start === -1 ? -1 : ordered.findIndex((p, i) => i > start && p.isPageDivider);
  // Where the missing main design page would be: before the template page that follows it.
  const afterMissingMain = !mainTop && mainMissingAt !== null ? topLevel[mainMissingAt] : undefined;
  const at = afterMissingMain ? ordered.indexOf(afterMissingMain) : divider === -1 ? ordered.length : divider;
  const withGroups = (list: PageNode[]) => list.flatMap((page) => [page, ...(groups.get(page) ?? [])]);
  return [...new Set([...withGroups(ordered.slice(0, at)), ...withGroups(others), ...withGroups(ordered.slice(at))])];
}

/**
 * Puts the pages in `order`, each one right after the one before it. Figma can refuse
 * to move a page (e.g. "unloaded font" for text on it: the plugin doesn't load the
 * fonts of content it doesn't edit). That page stays where it is, and the pages after
 * it in `order` line up after it. Returns the pages that couldn't be moved.
 */
export function applyPageOrder(order: PageNode[]): PageNode[] {
  const stuck: PageNode[] = [];
  let previous: PageNode | null = null;
  for (const page of order) {
    if (page.removed) continue;
    const isInPlace = () => {
      const pages = figma.root.children;
      return previous ? pages[pages.indexOf(previous) + 1] === page : pages[0] === page;
    };
    if (!isInPlace()) {
      const target = previous ? figma.root.children.indexOf(previous) + 1 : 0;
      // Moving forward, the index may or may not count the page itself (and the
      // end may then be out of range): one step less fixes either case.
      const movesForward = figma.root.children.indexOf(page) < target;
      try {
        try {
          figma.root.insertChild(target, page);
        } catch (error) {
          if (!movesForward) throw error;
        }
        if (!isInPlace() && movesForward) figma.root.insertChild(target - 1, page);
        if (!isInPlace()) throw new Error('page ended up elsewhere');
      } catch (error) {
        console.warn(`Couldn't move page "${page.name}"; it stays in place.`, error);
        stuck.push(page);
      }
    }
    previous = page;
  }
  // A page that couldn't move may still have ended up in place, as the others moved around it.
  const final = figma.root.children.filter((page) => order.includes(page));
  const wanted = order.filter((page) => !page.removed);
  return final.every((page, index) => page === wanted[index]) ? [] : stuck;
}

/**
 * The fewest of `before`'s pages that explain their order in `after`: the others kept
 * their order relative to each other (longest such run), so only these moved.
 */
export function movedPages(before: readonly PageNode[], after: readonly PageNode[]): PageNode[] {
  const now = before.map((page) => after.indexOf(page));
  // Longest increasing run of new positions (O(n²), files have few pages).
  const length = now.map(() => 1);
  const previous = now.map(() => -1);
  for (let i = 0; i < now.length; i++) {
    for (let j = 0; j < i; j++) {
      if (now[j] < now[i] && length[j] + 1 > length[i]) {
        length[i] = length[j] + 1;
        previous[i] = j;
      }
    }
  }
  const stayed = new Set<number>();
  let i = length.indexOf(Math.max(0, ...length));
  while (i !== -1) {
    stayed.add(i);
    i = previous[i];
  }
  return before.filter((_, index) => !stayed.has(index));
}

/** For a page Figma refused to move (see applyPageOrder). */
export const stuckLine = (page: PageNode) => `Couldn't move '${page.name.trimStart()}': Figma refused (e.g. a font it uses isn't loaded)`;

/** "Moved 'Archive' (with 2 subpages)", for a page that moved with `subpages` subpages. */
export const movedLine = (name: string, subpages: number) => `Moved '${name.trimStart()}'${withSubpages(subpages)}`;

/** The page a movedLine is about ("Archive" for "Moved 'Archive' (with 2 subpages)"), or null for another line. */
export const movedLinePage = (line: string) => line.match(/^Moved '(.*)'(?: \(with \d+ subpages?\))?$/)?.[1] ?? null;

export const withSubpages = (count: number) => (count === 0 ? '' : count === 1 ? ' (with 1 subpage)' : ` (with ${count} subpages)`);

/** A page to remove with its subpages, their names (a removed page's name can't be read), and the report line. */
export interface PageGroup {
  page: PageNode;
  name: string;
  subpages: { page: PageNode; name: string }[];
  line: string;
}

/**
 * Removes the pages, each with its subpages. Subpages first; the page itself only when
 * all its subpages are gone, so a subpage is never left under another page. Moves off
 * the current page first if it's one of them. What Figma refuses stays, and is reported.
 */
export async function removePageGroups(groups: readonly PageGroup[]) {
  const removed: string[] = [];
  const failed: string[] = [];
  if (groups.length === 0) return { removed, failed };
  const doomed = new Set(groups.flatMap((group) => [group.page, ...group.subpages.map((s) => s.page)]));
  if (doomed.has(figma.currentPage)) {
    const other = figma.root.children.find((page) => !doomed.has(page) && !page.isPageDivider);
    if (other) await figma.setCurrentPageAsync(other).catch((error) => console.warn("Couldn't switch pages", error));
  }
  for (const { page, name, subpages, line } of groups) {
    let subpagesLeft = 0;
    for (const subpage of subpages) {
      const error = tryRemove(subpage.page);
      if (error) {
        subpagesLeft++;
        failed.push(`Couldn't remove '${subpage.name}' (subpage of '${name}'): ${error}`);
      }
    }
    const subpagesRemoved = subpages.length - subpagesLeft;
    const error = subpagesLeft ? 'not all its subpages could be removed' : tryRemove(page);
    if (!error) {
      removed.push(line);
      continue;
    }
    if (subpagesRemoved) removed.push(`Removed ${subpagesRemoved === 1 ? '1 subpage' : `${subpagesRemoved} subpages`} of '${name}'`);
    failed.push(`Couldn't remove '${name}': ${error}`);
  }
  return { removed, failed };
}

/** Removes `page`; returns why it couldn't, or null. */
function tryRemove(page: PageNode): string | null {
  try {
    page.remove();
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
