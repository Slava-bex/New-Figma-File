// Temporary, for old files: the pages an old plugin version created that nobody used
// (old-placeholders.ts lists them and their placeholder content). Only works out what
// to do; the clean-up (src/create/clean-up.ts) shows it (Check) or does it (Clean up).
// Create itself doesn't run it; the Clean up box (CLEAN_UP_BOX_ON_DONE in code.ts) and the Clean up
// right after Create (CLEAN_UP_AFTER_CREATE) do.
//
// First, before the template's pages are matched, the only subpage of an old "Ready for
// Dev" or "Playground" page, with real content, can become the main design page (see
// main-design-page.ts). With CLEAN_UP_AFTER_CREATE, Create does that before it matches
// pages too, so it doesn't make a new main design page instead.
//
// A page is removed with its subpages when:
// - it's a top-level page named like LEFTOVER_PAGE_NAMES or READY_FOR_DEV_NAMES (loosely,
//   see namesMatch),
// - the template has no top-level page with that name (its subpages don't count), and
//   the clean-up didn't match the page or any of its subpages to the template's,
// - the page and every subpage is empty, or has only the old plugin's placeholder
//   content, untouched (see untouched-pages.ts).
//
// The Clean up box only shows in files with such pages, by name (hasLeftoverPages).
//
// To remove this (once old files are cleaned up): delete this folder, and in
// src/create/clean-up.ts, code.ts and TESTING.md (search for "TEMPORARY: old-file-leftovers")
// delete each block from its "(start)" to its "(end)" marker line, and each other marked
// line. Then run `npm run build`.

import { withSubpages } from '../../create/page-structure';
import { namesMatch } from '../../name-matching';
import { fileGroups, isDividerName, isSubpageName, templateParents, TEMPLATES, type PageNamer, type TemplateDef } from '../../templates';
import { LEFTOVER_PAGE_NAMES, READY_FOR_DEV_NAMES } from './old-placeholders';
import { userContentOn } from './untouched-pages';
import { debugLog } from '../../debug-log';

export { findPromotion, ownMainPageCandidates } from './main-design-page';
export { userContentOn } from './untouched-pages';

/** The names of the pages that are removed when untouched. */
const LEFTOVER_NAMES = [...LEFTOVER_PAGE_NAMES, ...READY_FOR_DEV_NAMES];

/**
 * The names that make the Clean up box show (see hasLeftoverPages): the leftover names
 * that no template (of any editor) has as a top-level page, loosely (see namesMatch).
 * Worked out from the templates, so it follows them as they change: e.g. "Changelog"
 * isn't one while the Living feature file has "📄 Change log", since a file with that
 * page alone isn't necessarily an old one.
 */
function launchNames(): string[] {
  const templatePages = TEMPLATES.flatMap((template) => {
    const parents = templateParents(template.pages);
    return template.pages.filter((page, index) => parents[index] === null && !isDividerName(page.name)).map((page) => page.name);
  });
  return LEFTOVER_NAMES.filter((name) => !templatePages.some((page) => namesMatch(page, name)));
}

/**
 * Whether the file has a top-level page (not a divider or subpage) named like one of
 * launchNames (loosely, see namesMatch). By name only: no page is loaded, so it's
 * instant, and a page that turns out to have content still counts.
 */
export function hasLeftoverPages(): boolean {
  const names = launchNames();
  return figma.root.children.some(
    (page) => !page.isPageDivider && !isSubpageName(page.name) && names.some((name) => namesMatch(page.name, name)),
  );
}

/** A leftover page to remove with its subpages (see PageGroup in src/create/page-structure.ts). */
interface Leftover {
  page: PageNode;
  name: string;
  subpages: { page: PageNode; name: string }[];
  /** "Removed empty page 'Playground' (with 2 subpages)". */
  line: string;
}

/**
 * The leftover pages to remove (see the top of this file). Changes nothing; the pages
 * that stay, and why, go to the console. `pages`: the file's pages in order; `usedPages`:
 * the pages matched to the template's; `nameOf`: their names as planned.
 */
export async function findLeftovers(
  template: TemplateDef,
  pages: readonly PageNode[],
  usedPages: readonly PageNode[],
  nameOf: PageNamer,
): Promise<Leftover[]> {
  const parents = templateParents(template.pages);
  const templateTopLevel = template.pages
    .filter((def, index) => parents[index] === null && !isDividerName(def.name ?? ''))
    .map((def) => def.name ?? '');
  const parentOf = fileGroups(pages, nameOf);
  const leftovers: Leftover[] = [];
  const kept: string[] = [];
  for (const page of pages) {
    if (page.isPageDivider || parentOf.has(page) || !LEFTOVER_NAMES.some((name) => namesMatch(nameOf(page), name))) continue;
    const name = nameOf(page).trim();
    const subpages = pages.filter((p) => parentOf.get(p) === page).map((p) => ({ page: p, name: nameOf(p).trim() }));
    if (templateTopLevel.some((templateName) => namesMatch(templateName, nameOf(page)))) {
      kept.push(`Keeping '${name}': the template has this page`);
      continue;
    }
    if ([page, ...subpages.map((s) => s.page)].some((p) => usedPages.includes(p))) {
      kept.push(`Keeping '${name}': the template uses it`);
      continue;
    }
    let reason: string | null = null;
    for (const p of [{ page, name }, ...subpages]) {
      const who = p.page === page ? 'it' : `'${p.name}'`;
      try {
        const content = await userContentOn(p.page);
        if (content) reason = `${who} has ${content}`;
      } catch (error) {
        reason = `couldn't check ${who}: ${error instanceof Error ? error.message : String(error)}`;
      }
      if (reason) break;
    }
    if (reason) kept.push(`Keeping '${name}': ${reason}`);
    else leftovers.push({ page, name, subpages, line: `Removed empty page '${name}'${withSubpages(subpages.length)}` });
  }
  if (kept.length) debugLog(`Old file leftovers kept:\n${kept.join('\n')}`);
  return leftovers;
}
