// Create adds no empty main design page when the file already has design pages of its own:
// a top-level page with content (or with a subpage with content) that isn't one of the
// templates' pages (the thumbnail page, Local components, Archive…) or another known
// non-design page (Design decisions, Guides, Guidelines, Change log). Not when the
// file has the main design page already, or a "Page 1" for Create to take over.

import { DEFAULT_PAGE_NAME, fileGroups, isDividerName, templateParents, TEMPLATES } from '../templates';
import { namesMatch } from '../name-matching';
import { isThumbnailPageName } from '../thumbnail-page';

/** Whether a page has content worth keeping. */
export type ContentCheck = (page: PageNode) => Promise<boolean>;

/** The default content check: any layer at all. */
export const hasLayers: ContentCheck = async (page) => {
  await page.loadAsync();
  return page.children.length > 0;
};

/** Pages that aren't design pages, whatever the templates have (matched loosely: "📄  Design decisions" counts). */
export const NOT_DESIGN_PAGES = ['Design decisions', 'Guides', 'Guidelines', 'Change log', 'Changelog'];

/** The templates' top-level pages other than their main design page (no dividers or names with placeholders), and NOT_DESIGN_PAGES. */
function templateSidePages(): string[] {
  const names = new Set<string>(NOT_DESIGN_PAGES);
  for (const template of TEMPLATES) {
    const parents = templateParents(template.pages);
    template.pages.forEach((page, index) => {
      if (parents[index] !== null || isDividerName(page.name) || page.name.includes('[') || page.name === template.mainDesignPage) return;
      names.add(page.name);
    });
  }
  return [...names];
}

/**
 * The file's first existing design page (see the top of this file), or null. `mainPage`:
 * the main design page's name in this file; `pages`: the file's pages in order.
 */
export async function existingDesignPage(mainPage: string, pages: readonly PageNode[], hasContent: ContentCheck = hasLayers): Promise<PageNode | null> {
  const parentOf = fileGroups(pages);
  const topLevel = pages.filter((page) => !page.isPageDivider && !parentOf.has(page));
  if (topLevel.some((page) => namesMatch(page.name, mainPage) || namesMatch(page.name, DEFAULT_PAGE_NAME))) return null;
  const sidePages = templateSidePages();
  for (const page of topLevel) {
    if (isThumbnailPageName(page.name) || sidePages.some((name) => namesMatch(page.name, name))) continue;
    for (const p of [page, ...pages.filter((s) => parentOf.get(s) === page)]) {
      if (await hasContent(p)) return page;
    }
  }
  return null;
}
