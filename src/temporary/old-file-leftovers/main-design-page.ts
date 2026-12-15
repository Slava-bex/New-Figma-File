// Old files' main design page: an old plugin version put the design work in the only
// subpage of a leftover page ("Ready for Dev", named "💻  Ready of Dev" in the old
// plugin's files, or "Specs"; or "Playground"), instead of in the template's main design
// page. That subpage becomes a normal page. When its name is generic (GENERIC_SUBPAGE_NAMES,
// e.g. "↪ Subpage", "Exploration"), it's renamed to the template's main design page (its
// "mainDesignPage", e.g. "🚧  CONCEPT: [Project name]" with the title filled in, so it
// follows the templates as they change); a name the user gave it stays, and Create uses
// it as the main design page under that name (see promotionBeforeCreate).
// Only when:
// - the template has a main design page (a top-level one) and the file doesn't have it yet,
// - the file has exactly one Ready for Dev or Playground page with subpages (whatever the
//   template: with more, it's unclear which holds the design work), with exactly one subpage,
// - that page has untouched placeholders only (see untouched-pages.ts), and the subpage
//   has real content (an untouched one is removed with its parent, as a leftover).
// The parent is then a leftover page without subpages, so the leftover clean-up removes it.
//
// With more than one such subpage with a name of its own (ownMainPageCandidates), none is
// promoted, and Create doesn't add an empty main design page next to them either (one
// with template content still is).

import { namesMatch } from '../../name-matching';
import { fileGroups, isSubpageName, type PageNamer, type TemplateDef } from '../../templates';
import { READY_FOR_DEV_NAMES } from './old-placeholders';
import { userContentOn } from './untouched-pages';
import { debugLog } from '../../debug-log';

/**
 * Subpage names that say nothing about the work (the old plugin's default "↪ Subpage",
 * and the like), matched loosely (see namesMatch): only such a subpage is renamed to the
 * main design page; any other name is the user's own and stays.
 */
const GENERIC_SUBPAGE_NAMES = [
  'Subpage', 'Page', 'Page 1', 'Untitled', 'New page',
  'Exploration', 'Explorations', 'Explore', 'Design', 'Designs', 'Concept', 'Concepts',
  'Work', 'WIP', 'Work in progress', 'Draft', 'Drafts', 'Sketch', 'Sketches',
];
const PLAYGROUND = 'Playground';

/** A subpage to make a normal page. */
export interface Promotion {
  subpage: PageNode;
  /** Its new name: the template's main design page, or its own name without the indent. */
  newName: string;
  /** Whether it gets the main design page's name (a generic name), or keeps its own. */
  renamed: boolean;
  /** Its parent's name, e.g. "Specs". */
  parentName: string;
  /** The report line, e.g. "Made 'Exploration' (subpage of 'Playground') the main design page '🚧 CONCEPT: Blocked periods'". */
  line: string;
}

/** The file's Ready for Dev / Specs and Playground pages with subpages (see the top of this file). */
export function oldDesignParents(pages: readonly PageNode[], nameOf: PageNamer) {
  const parentOf = fileGroups(pages, nameOf);
  const topLevel = pages.filter((page) => !page.isPageDivider && !parentOf.has(page));
  const subpagesOf = (page: PageNode) => pages.filter((p) => parentOf.get(p) === page);
  const isReadyForDev = (page: PageNode) => READY_FOR_DEV_NAMES.some((name) => namesMatch(nameOf(page), name));
  const isPlayground = (page: PageNode) => namesMatch(nameOf(page), PLAYGROUND);
  const parents = topLevel.filter((page) => (isReadyForDev(page) || isPlayground(page)) && subpagesOf(page).length > 0);
  return { topLevel, subpagesOf, parents };
}

export const isGenericName = (name: string) => GENERIC_SUBPAGE_NAMES.some((generic) => namesMatch(name, generic));

/**
 * The subpages of the file's Ready for Dev / Specs and Playground pages that look like
 * the user's own design pages: a name of their own (not generic) and real content. Only
 * when the template has a top-level main design page that the file doesn't have yet
 * (`mainPage`: its name in this file, see findPromotion). Changes nothing.
 */
export async function ownMainPageCandidates(
  template: TemplateDef,
  mainPage: string | null,
  pages: readonly PageNode[],
  nameOf: PageNamer,
): Promise<PageNode[]> {
  const main = template.mainDesignPage;
  if (!main || isSubpageName(main) || !mainPage) return [];
  const { topLevel, subpagesOf, parents } = oldDesignParents(pages, nameOf);
  if (topLevel.some((page) => namesMatch(nameOf(page), mainPage))) return [];
  const candidates: PageNode[] = [];
  for (const subpage of parents.flatMap(subpagesOf)) {
    if (!isGenericName(nameOf(subpage)) && (await userContentOn(subpage))) candidates.push(subpage);
  }
  return candidates;
}

/**
 * The subpage to promote (see the top of this file), or null. Changes nothing.
 * `mainPage`: the template's main design page as named in this file (placeholders
 * filled), or null when it can't be named yet (no title). `pages`: the file's pages in
 * order; `nameOf`: their names as planned so far.
 */
export async function findPromotion(
  template: TemplateDef,
  mainPage: string | null,
  pages: readonly PageNode[],
  nameOf: PageNamer,
): Promise<Promotion | null> {
  const main = template.mainDesignPage;
  if (!main || isSubpageName(main) || !mainPage) return null;
  // Every Ready for Dev and Playground page with subpages counts, whatever the template:
  // with more than one, it's unclear which holds the design work.
  const { topLevel, subpagesOf, parents: candidates } = oldDesignParents(pages, nameOf);
  if (candidates.length === 0) return null;
  const skip = (reason: string) => {
    debugLog(`Subpage not promoted to the main design page: ${reason}`);
    return null;
  };
  if (topLevel.some((page) => namesMatch(nameOf(page), mainPage))) return skip(`the file already has a '${mainPage.trim()}' page`);
  if (candidates.length > 1) return skip(`more than one page could hold it: ${candidates.map((page) => `'${nameOf(page).trim()}'`).join(', ')}`);

  const [parent] = candidates;
  if (subpagesOf(parent).length > 1) return skip(`'${nameOf(parent).trim()}' has ${subpagesOf(parent).length} subpages`);
  const [subpage] = subpagesOf(parent);
  const parentName = nameOf(parent).trim();
  const parentContent = await userContentOn(parent);
  if (parentContent) return skip(`'${parentName}' has ${parentContent}`);
  // A subpage with nothing of its own is a leftover too: the leftover clean-up removes both.
  if (!(await userContentOn(subpage))) return null;
  const oldName = nameOf(subpage).trim();
  const rename = isGenericName(nameOf(subpage));
  return rename
    ? { subpage, newName: mainPage, renamed: true, parentName, line: `Made '${oldName}' (subpage of '${parentName}') the main design page '${mainPage.trim()}'` }
    : { subpage, newName: oldName, renamed: false, parentName, line: `Made '${oldName}' (subpage of '${parentName}') a normal page` };
}
