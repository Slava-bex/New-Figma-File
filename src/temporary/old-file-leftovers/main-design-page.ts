// Old files' main design page: an old plugin version put the design work in the only
// subpage of a leftover page, instead of in the template's main design page:
// - a "Ready for Dev" page (named "💻  Ready of Dev" in the old plugin's files), for
//   templates whose main design page is "💻  Design". Its subpage is renamed to the main
//   design page only when it still has the old default name ("↪ Subpage"); otherwise it
//   just becomes a normal page.
// - a "Playground" page, for any template with a main design page: its subpage, whatever
//   its name (e.g. "Exploration"), becomes the main design page.
// Only when that page has untouched placeholders only (see untouched-pages.ts) and exactly
// one subpage, which has real content; when it's the only Ready for Dev or Playground
// page with subpages in the file (whatever the template: with both, nothing is
// promoted, as it's unclear which holds the design work); and when
// the file doesn't have the main design page yet. The parent is then a leftover page
// without subpages, so the leftover clean-up removes it.

import { namesMatch } from '../../name-matching';
import { fileGroups, type PageNamer, type TemplateDef } from '../../templates';
import { READY_FOR_DEV_NAMES } from './old-placeholders';
import { userContentOn } from './untouched-pages';

/** The main design page a Ready for Dev subpage is for. */
const READY_FOR_DEV_MAIN_PAGE = 'Design';
/** The old plugin's default name for a Ready for Dev subpage, e.g. "↪ Subpage". Only a subpage with this name is renamed. */
const DEFAULT_SUBPAGE_NAME = 'Subpage';
/** The parent whose only subpage always becomes the main design page. */
const PLAYGROUND = 'Playground';

/** A subpage to make a normal page. */
export interface Promotion {
  subpage: PageNode;
  /** Its new name: the template's main design page, or its own name without the indent. */
  newName: string;
  /** The report line, e.g. "Made 'Exploration' (subpage of 'Playground') the main design page '🚧 CONCEPT: Blocked periods'". */
  line: string;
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
  if (!main || !mainPage) return null;
  const parentOf = fileGroups(pages, nameOf);
  const topLevel = pages.filter((page) => !page.isPageDivider && !parentOf.has(page));
  const subpagesOf = (page: PageNode) => pages.filter((p) => parentOf.get(p) === page);
  const isReadyForDev = (page: PageNode) => READY_FOR_DEV_NAMES.some((name) => namesMatch(nameOf(page), name));
  const isPlayground = (page: PageNode) => namesMatch(nameOf(page), PLAYGROUND);
  // Every Ready for Dev and Playground page with subpages counts, whatever the template:
  // with more than one, it's unclear which holds the design work.
  const candidates = topLevel.filter((page) => (isReadyForDev(page) || isPlayground(page)) && subpagesOf(page).length > 0);
  if (candidates.length === 0) return null;
  const skip = (reason: string) => {
    console.log(`Subpage not promoted to the main design page: ${reason}`);
    return null;
  };
  if (topLevel.some((page) => namesMatch(nameOf(page), mainPage))) return skip(`the file already has a '${mainPage.trim()}' page`);
  if (candidates.length > 1) return skip(`more than one page could hold it: ${candidates.map((page) => `'${nameOf(page).trim()}'`).join(', ')}`);

  const [parent] = candidates;
  if (subpagesOf(parent).length > 1) return skip(`'${nameOf(parent).trim()}' has ${subpagesOf(parent).length} subpages`);
  if (isReadyForDev(parent) && !namesMatch(main, READY_FOR_DEV_MAIN_PAGE)) {
    return skip(`a Ready for Dev subpage is only for a '${READY_FOR_DEV_MAIN_PAGE}' main design page`);
  }
  const [subpage] = subpagesOf(parent);
  const parentName = nameOf(parent).trim();
  const parentContent = await userContentOn(parent);
  if (parentContent) return skip(`'${parentName}' has ${parentContent}`);
  // A subpage with nothing of its own is a leftover too: the leftover clean-up removes both.
  if (!(await userContentOn(subpage))) return null;
  const oldName = nameOf(subpage).trim();
  const rename = isPlayground(parent) || namesMatch(nameOf(subpage), DEFAULT_SUBPAGE_NAME);
  return rename
    ? { subpage, newName: mainPage, line: `Made '${oldName}' (subpage of '${parentName}') the main design page '${mainPage.trim()}'` }
    : { subpage, newName: oldName, line: `Made '${oldName}' (subpage of '${parentName}') a normal page` };
}
