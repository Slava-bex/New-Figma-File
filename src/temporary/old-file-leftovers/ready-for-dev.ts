// Old files' main design page: an old plugin version put the design work in a subpage
// of a "Ready for Dev" page (named "💻  Ready of Dev" in the old plugin's files). When
// that page only has untouched placeholders and exactly one subpage with real content,
// the subpage becomes a normal page: the main design page when it still has the old
// default name ("↪ Subpage"), renamed to the template's main design page. The parent is
// then a leftover page without subpages, so the leftover clean-up removes it.
// Only for templates whose main design page is "💻  Design", and only when the file
// doesn't have that page yet.

import { namesMatch } from '../../name-matching';
import { fileGroups, type PageNamer, type TemplateDef } from '../../templates';
import { READY_FOR_DEV_NAMES } from './old-placeholders';
import { userContentOn } from './untouched-pages';

/** The main design page the promotion is for (see the top of this file). */
const MAIN_DESIGN_PAGE = 'Design';
/** The old plugin's default name for the subpage, e.g. "↪ Subpage". Only a subpage with this name is renamed. */
const DEFAULT_SUBPAGE_NAME = 'Subpage';

/** A subpage to make a normal page. */
export interface Promotion {
  subpage: PageNode;
  /** Its new name: the template's main design page, or its own name without the indent. */
  newName: string;
  /** The report line, e.g. "Made 'Subpage' (subpage of 'Ready of Dev') the main design page '💻 Design'". */
  line: string;
}

/**
 * The subpage to promote (see the top of this file), or null. Changes nothing.
 * `pages`: the file's pages in order; `nameOf`: their names as planned so far.
 */
export async function findPromotion(template: TemplateDef, pages: readonly PageNode[], nameOf: PageNamer): Promise<Promotion | null> {
  const parentOf = fileGroups(pages, nameOf);
  const topLevel = pages.filter((page) => !page.isPageDivider && !parentOf.has(page));
  const candidates = topLevel.filter(
    (page) => READY_FOR_DEV_NAMES.some((name) => namesMatch(nameOf(page), name)) && pages.filter((p) => parentOf.get(p) === page).length === 1,
  );
  if (candidates.length === 0) return null;
  const skip = (reason: string) => {
    console.log(`Ready for Dev subpage not promoted: ${reason}`);
    return null;
  };
  const main = template.mainDesignPage;
  if (!main || !namesMatch(main, MAIN_DESIGN_PAGE)) return skip(`this template's main design page isn't '${MAIN_DESIGN_PAGE}'`);
  if (topLevel.some((page) => namesMatch(nameOf(page), main))) return skip(`the file already has a '${main.trim()}' page`);
  if (candidates.length > 1) return skip(`the file has ${candidates.length} Ready for Dev pages`);

  const [parent] = candidates;
  const subpage = pages.find((p) => parentOf.get(p) === parent) as PageNode;
  const parentName = nameOf(parent).trim();
  const parentContent = await userContentOn(parent);
  if (parentContent) return skip(`'${parentName}' has ${parentContent}`);
  // A subpage with nothing of its own is a leftover too: the leftover clean-up removes both.
  if (!(await userContentOn(subpage))) return null;
  const oldName = nameOf(subpage).trim();
  const rename = namesMatch(nameOf(subpage), DEFAULT_SUBPAGE_NAME);
  return rename
    ? { subpage, newName: main, line: `Made '${oldName}' (subpage of '${parentName}') the main design page '${main.trim()}'` }
    : { subpage, newName: oldName, line: `Made '${oldName}' (subpage of '${parentName}') a normal page` };
}
