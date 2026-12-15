// Builds a file from its template (templates/<id>.json): pages (created,
// reused or renamed) and their content (library components, sections, frames).
// FigJam templates are built the same way, except that the file thumbnail isn't set.
// Everything it changes is undone if any step fails, so a file is never left
// half-built.

import {
  DEFAULT_PAGE_NAME,
  editorOf,
  fileGroups,
  indentOf,
  isDividerName,
  isComponent,
  isFrame,
  isSection,
  type ContentItem,
  type Direction,
  type FrameItem,
  type PageDef,
  type SectionItem,
  templateParents,
  templateWarnings,
  usableTemplate,
} from '../templates';
import type { NewFileData } from '../types';
import { FILLERS } from './fillers';
import { isInstanceOf, THUMBNAIL, withComponentCache, type LibraryComponent } from '../library';
import { namesMatch } from '../name-matching';
import { isOldThumbnailSection, isPlacedByCreate, isThumbnailPageName, markPlacedByCreate, OLD_THUMBNAIL_SECTION } from '../thumbnail-page';
import { saveBackupVersion } from '../backup';
import { StoppedError } from '../progress';
import { fileNameFor, nameFor } from '../placeholders';
import { CreateContext, placeComponent, setFileThumbnail, solid, type Parent } from './helpers';
import { existingDesignPage, type ContentCheck } from './existing-design-pages';
import { pageBackground } from '../dark-mode';
import {
  applyPageOrder,
  dashNamedPages,
  findExistingPage,
  groupsAfterRun,
  movedLine,
  movedPages,
  orphanSubpages,
  replaceWithDividers,
  stuckLine,
  templatePageOrder,
  type Entry,
} from './page-structure';

const DEFAULT_PAGE_GAP = 200;
const DEFAULT_CONTAINER = { padding: 100, gap: 100, minSize: 100 };

/** Fills placeholders like [Product] in a page or layer name. */
type Names = (text: string) => string;

/** createFile, remembering instances' components meanwhile (see withComponentCache). */
export const createFile: typeof buildFile = (...args) => withComponentCache(() => buildFile(...args));

/**
 * Builds the file and returns the suggested file name (plugins can't rename the
 * file themselves) and any template warnings to show afterwards.
 */
async function buildFile(
  data: NewFileData,
  /**
   * `onZoomed`: called once the run has zoomed to the result (the thumbnail).
   * `keepClearRight`: how much of the canvas's right side (interface pixels) the zoom
   * keeps the result clear of, e.g. where the plugin window goes afterwards.
   * `renameFirst`: a page to rename before the template's pages are matched (e.g. to the
   * main design page, so it's used instead of a new one), with its report line. With
   * `asMainPage`, it's the main design page under its own name, when the file has no
   * page of the main design page's name and the template gives that page no content.
   * `skipMainPage`: when the file lacks the main design page and the template gives it
   * no content, no new one is made (nor is "Page 1" taken over), e.g. because the file
   * has design pages of its own; `reason` is shown under the done page's warnings.
   * Without it, Create still skips it next to the file's own design pages (see
   * existingDesignPage), with `hasUserContent` telling which pages have content (default: any layer).
   * `onProgress`: called with the phase, before the backup and before each template
   * page. It may throw a StoppedError (see src/progress.ts) to stop the run: before the
   * backup, nothing has changed; later, the run's changes are rolled back, as on an error.
   * `thumbnailChanged`: the form differs from the cover it was pre-filled from, so a
   * thumbnail Create placed earlier (alone on the thumbnail page) is wrapped as old and
   * replaced, instead of being skipped (see thumbnailPageState).
   */
  {
    onZoomed,
    keepClearRight = 0,
    onProgress,
    thumbnailChanged = false,
    renameFirst,
    skipMainPage,
    hasUserContent,
  }: {
    onZoomed?: () => void;
    keepClearRight?: number;
    onProgress?: (phase: string) => void;
    thumbnailChanged?: boolean;
    renameFirst?: { page: PageNode; newName: string; line: string; asMainPage?: boolean };
    skipMainPage?: { reason: string };
    hasUserContent?: ContentCheck;
  } = {},
): Promise<{
  fileName: string;
  changed: boolean;
  skipped: boolean;
  warnings: string[];
  cleanup: string[];
  backedUp: boolean;
}> {
  const template = usableTemplate(data.fileType);
  const editor = editorOf(template);

  // Fillers look up layers that library components hide by default (e.g. Contributors).
  figma.skipInvisibleInstanceChildren = false;

  // A version to go back to, saved before anything changes (only for files with content).
  onProgress?.('Saving a backup');
  const backup = await saveBackupVersion(editor === 'figjam' ? 'insertThumbnail' : 'create');
  const buildingPhase = editor === 'figjam' ? 'Inserting the thumbnail' : 'Creating new structure';

  const names: Names = (text) => nameFor(text, template, data);
  const ctx = new CreateContext();
  // What was done to the file's existing pages: dividers made, renames, removed dividers, moves.
  // First, empty pages named like dividers ("––––––––") become Figma dividers (see
  // dashNamedPages), so they count as dividers from here on. Not undone on rollback:
  // they were empty, and look the same.
  const cleanup: string[] = await replaceWithDividers(await dashNamedPages(figma.root.children));
  if (renameFirst && !renameFirst.page.removed) {
    const { page, newName, line } = renameFirst;
    const oldName = page.name;
    page.name = newName;
    ctx.onRollback(() => {
      if (!page.removed) page.name = oldName;
    });
    cleanup.push(line);
  }
  const originalOrder = [...figma.root.children];
  ctx.onRollback(() => restorePageOrder(originalOrder)); // runs last

  const notices: string[] = [];
  // Subpages without a parent become normal pages first (see trimOrphanSubpages).
  for (const page of trimOrphanSubpages(ctx, originalOrder)) {
    cleanup.push(`Removed leading spaces from '${page.name}'`);
  }
  // The file's groups as they were: each subpage's parent page (see fileGroups).
  const fileParent = fileGroups(originalOrder);
  // The template's structure: each template page's parent page (index), or null.
  const parents = templateParents(template.pages);
  // The page each template page ended up as (null: left out), by template index.
  const resolved: (PageNode | null)[] = [];
  // The template's pages as they ended up in the file, in template order, with their
  // parent page for subpages (null for top-level pages).
  const entries: Entry[] = [];
  // The main design page as it ended up in the file (built, or already there).
  let mainPage: PageNode | null = null;
  // When the main design page is left out (Figma design files): how many of the
  // template's top-level pages come before it, so the file's other pages take its place
  // (as the clean-up puts them too, see clean-up.ts).
  let mainMissingAt: number | null = null;
  let reused = false;
  // Whether a page other than a divider was created or taken over (see reuseDividers for those).
  let built = false;
  const startPage = figma.currentPage;
  // Always ends on the thumbnail's page, never a divider, also when Create fails.
  try {
    for (const [index, templateDef] of template.pages.entries()) {
      // The page's background in the chosen mode ("Dark background", see src/dark-mode.ts); dividers have none.
      const background = isDividerName(templateDef.name) ? templateDef.background : pageBackground(templateDef.background, data.darkMode);
      const def: PageDef = { ...templateDef, background };
      try {
        onProgress?.(buildingPhase);
        const isMain = !!template.mainDesignPage && def.name === template.mainDesignPage;
        // A subpage only matches the subpages of its parent's page in the file; a
        // top-level page only matches the file's top-level pages.
        const parentIndex = parents[index];
        const parentPage = parentIndex === null ? null : resolved[parentIndex];
        if (parentIndex !== null && !parentPage) {
          resolved[index] = null; // its parent was left out, so it is too
          continue;
        }
        const pool =
          parentPage
            ? originalOrder.filter((p) => fileParent.get(p) === parentPage)
            : figma.root.children.filter((p) => !fileParent.has(p));
        // FigJam: a board that already has pages of its own (not the template's other
        // pages, not dividers) keeps them as they are, without a new main design page.
        const hasOwnPages = originalOrder.some((p) => !p.removed && !p.isPageDivider && !ctx.claimedPages.has(p));
        const emptyInTemplate = (def.content ?? []).length === 0;
        // The file's own page standing in for the main design page (see renameFirst).
        const ownMain = renameFirst?.asMainPage && !renameFirst.page.removed ? renameFirst.page : null;
        if (isMain && !parentPage && emptyInTemplate && ownMain && !ctx.claimedPages.has(ownMain)) {
          const available = pool.filter((p) => !p.removed && !ctx.claimedPages.has(p) && !p.isPageDivider);
          if (!findExistingPage(names(def.name.trimStart()), available, { subpage: false })) {
            ctx.claimedPages.add(ownMain);
            resolved[index] = ownMain;
            entries.push({ page: ownMain, parent: null });
            mainPage ??= ownMain;
            continue;
          }
        }
        // No empty main design page next to the file's existing design pages (see existingDesignPage).
        let skipMain = skipMainPage;
        if (!skipMain && isMain && !parentPage && emptyInTemplate && editor === 'figma') {
          const mainName = names(def.name.trimStart());
          const existing = await existingDesignPage(mainName, originalOrder.filter((p) => !p.removed), hasUserContent);
          if (existing) skipMain = { reason: `Skipped creating '${mainName}': existing design pages found` };
        }
        const skipped = isMain && !!skipMain && emptyInTemplate;
        const mayCreate = !(isMain && editor === 'figjam' && hasOwnPages) && !skipped;
        const found = await ensurePage(ctx, def, names, { isMain, mayCreate, mayTakeOver: !skipped, pool, subpage: !!parentPage });
        resolved[index] = found?.page ?? null;
        if (!found && skipped && skipMain) notices.push(skipMain.reason);
        if (!found && isMain && !parentPage && editor === 'figma') mainMissingAt = entries.filter((e) => !e.parent).length;
        // The board's own pages stand in for the main design page; nothing to report.
        if (!found) continue;
        const { page, kind, oldName } = found;
        entries.push({ page, parent: parentPage ?? null });
        if (isMain) mainPage ??= page;
        if (oldName !== undefined) cleanup.push(`Renamed '${oldName.trimStart()}' to '${page.name.trimStart()}'`);
        // Existing pages with the template page's name are only renamed and moved, so
        // nothing on them changes. Except:
        // - empty pages get the template's content like a new page (nothing to lose),
        // - an old thumbnail page (the template's thumbnail page, without the current
        //   thumbnail) gets the new content, its old content kept in an "OLD Thumbnail"
        //   section to the right of it. Content already in such a section (from an
        //   earlier run) isn't wrapped again (see thumbnailPageState). If Figma refuses
        //   to move the old content (see wrapOldContent), it stays in place, right of
        //   the new content.
        let origin: { x: number; y: number } | null = null;
        let oldSection: SectionNode | null = null;
        // Old content that couldn't be wrapped and stays in place: the new content goes left of it.
        let keptOldContent: ReturnType<typeof contentBounds> | null = null;
        if (kind === 'exact' || kind === 'similar') {
          await page.loadAsync();
          const hasContent = (def.content ?? []).length > 0;
          const fillsEmptyPage = page.children.length === 0 && hasContent;
          const thumbnailState =
            !fillsEmptyPage && hasContent && isThumbnailPageName(page.name) ? await thumbnailPageState(page, thumbnailChanged) : 'current';
          const updatesThumbnailPage = thumbnailState !== 'current';
          if (!fillsEmptyPage && !updatesThumbnailPage) {
            // Its content stays, but its background follows "Dark background" (see setBackground).
            setBackground(ctx, page, def.background, { existing: true });
            if (kind === 'exact') notices.push(`Skipped creating '${page.name.trimStart()}': already exists`);
            reused = true;
            continue;
          }
          if (thumbnailState === 'only-old') {
            // The new cover goes where the old content was; the section moves aside.
            ({ section: oldSection, origin } = existingOldSection(ctx, page));
          } else if (thumbnailState === 'old') {
            const wrapped = wrapOldContent(ctx, page);
            if (wrapped) {
              ({ section: oldSection, origin } = wrapped);
              cleanup.push(`Moved old content of '${page.name.trimStart()}' to section '${OLD_THUMBNAIL_SECTION}'`);
            } else {
              keptOldContent = contentBounds(page);
              origin = { x: keptOldContent.left, y: keptOldContent.top };
              cleanup.push(`Kept old content of '${page.name.trimStart()}' in place: couldn't move it into a section`);
            }
          }
          setBackground(ctx, page, def.background, { existing: true });
          ctx.firstPage ??= page;
        }
        if (!page.isPageDivider) built = true;
        const gap = def.gap ?? DEFAULT_PAGE_GAP;
        const failedBefore = ctx.failedComponents.length;
        const placed = await placeItems(ctx, page, def.content ?? [], names, {
          gap,
          direction: def.direction ?? 'horizontal',
          // An old thumbnail page: where its old content started (that moves aside below).
          origin: origin ?? startOfFreeSpace(page, gap),
        });
        if (oldSection) placeRightOf(oldSection, placed, gap);
        if (keptOldContent) placeLeftOf(placed, keptOldContent, gap);
        // So a re-run knows what's its own: its cover (see thumbnailPageState), and pages with
        // nothing else on them (their background follows "Dark background", see setBackground).
        for (const node of placed) markPlacedByCreate(node);
        // Put the form data into whatever library components were placed.
        let placedThumbnail = false;
        for (const node of placed) {
          for (const fill of FILLERS) {
            const { thumbnail } = await fill(node, data);
            if (thumbnail) placedThumbnail = true;
            ctx.thumbnail ??= thumbnail ?? null;
          }
        }
        // Components that couldn't be loaded are skipped with a warning, except on the
        // thumbnail page when the thumbnail itself is missing: that stops the run.
        const failed = ctx.failedComponents.slice(failedBefore);
        if (failed.length) {
          if (isThumbnailPageName(page.name) && !placedThumbnail) throw failed[0];
          const what = failed.length === 1 ? 'a component' : `${failed.length} components`;
          notices.push(`Couldn't insert ${what} on '${page.name.trimStart()}': not found in the library, or the library couldn't be reached.`);
        }
      } catch (error) {
        ctx.rollback();
        if (error instanceof StoppedError) throw error;
        const message = error instanceof Error ? error.message : String(error);
        throw new Error(`${message} (page "${def.name}")`);
      }
    }

    // Clean-up, once everything is built (removing pages can't be undone): the file's
    // dividers take the place of the template's (see reuseDividers), then the pages
    // are put in template order (see arrangePages).
    const dividers = reuseDividers(entries, originalOrder);
    if (dividers.removed) {
      cleanup.push(dividers.removed === 1 ? 'Removed 1 extra divider' : `Removed ${dividers.removed} extra dividers`);
    }
    if (dividers.added) built = true;
    cleanup.push(...arrangeInTemplateOrder(entries, originalOrder, fileParent, mainPage, mainMissingAt));

    const backgroundsLine = backgroundsReport(ctx, data.darkMode);
    if (backgroundsLine) cleanup.push(backgroundsLine);

    // FigJam can't set a file thumbnail.
    if (ctx.thumbnail && editor === 'figma') await setFileThumbnail(ctx.thumbnail);
  } finally {
    try {
      await showResult(ctx, entries.map((e) => e.page), mainPage, startPage, onZoomed, keepClearRight);
    } catch (error) {
      console.warn("Couldn't show the result", error);
    }
  }

  return {
    fileName: fileNameFor(template, data),
    // False when every page was already there as it is, so nothing in the file changed.
    changed: built || cleanup.length > 0,
    // True when any page was reused instead of built, because the file already has it.
    skipped: reused,
    warnings: [...notices, ...templateWarnings(template)],
    cleanup,
    // Whether a backup version was saved first (mentioned in the success message).
    backedUp: backup,
  };
}

/**
 * The last clean-up step: puts the pages in template order (see arrangePages) and
 * returns what moved, and what Figma refused to move. Moves are about top-level pages
 * (dividers left out); subpages move along with them.
 */
function arrangeInTemplateOrder(
  entries: Entry[],
  originalOrder: PageNode[],
  fileParent: Map<PageNode, PageNode>,
  mainPage: PageNode | null,
  mainMissingAt: number | null,
): string[] {
  const lines: string[] = [];
  const keptBefore = originalOrder.filter((p) => !p.removed && !p.isPageDivider && !fileParent.has(p));
  const groups = groupsAfterRun(entries, originalOrder, fileParent);
  const mainTop = entries.find((e) => e.page === mainPage)?.parent ?? mainPage;
  const stuck = arrangePages(entries, groups, mainTop, originalOrder, fileParent, mainMissingAt);
  for (const page of stuck) lines.push(stuckLine(page));
  for (const page of movedPages(keptBefore, figma.root.children).filter((p) => !stuck.includes(p))) {
    lines.push(movedLine(page.name, groups.get(page)?.length ?? 0));
  }
  return lines;
}

// ---- Showing the result ----

/**
 * Ends on the thumbnail's page, zoomed to the thumbnail, never on a divider (Figma
 * would show it as an odd "-" page until another page is opened). Without a thumbnail
 * (or after a failed run): the first built page, the page the user was on, or the
 * file's first page that isn't a divider.
 */
async function showResult(
  ctx: CreateContext,
  templatePages: PageNode[],
  mainPage: PageNode | null,
  startPage: PageNode,
  onZoomed?: () => void,
  keepClearRight = 0,
) {
  const usable = (page: PageNode | null | undefined): page is PageNode => !!page && !page.removed && !page.isPageDivider;

  let thumbnail: SceneNode | null = ctx.thumbnail && !ctx.thumbnail.removed ? ctx.thumbnail : null;
  // A thumbnail page that was already there (reused) wasn't filled; look for its thumbnail.
  if (!thumbnail) {
    for (const page of templatePages.filter(usable)) {
      if (page === mainPage) continue; // can be big, and isn't where the thumbnail goes
      await page.loadAsync();
      thumbnail = await firstInstanceOf(page, THUMBNAIL);
      if (thumbnail) break;
    }
  }

  const page =
    [pageOf(thumbnail), ctx.firstPage, startPage].find(usable) ?? figma.root.children.find((p) => !p.isPageDivider);
  if (!page) return;
  if (figma.currentPage !== page) await figma.setCurrentPageAsync(page);
  // Everything on the page, e.g. the new cover and an "OLD Thumbnail" section next to it.
  if (page.children.length) {
    zoomToFit(page.children, keepClearRight);
    onZoomed?.();
  }
}

/** Share of the (free) viewport the content may take, leaving space around it on every side. */
const FIT = 0.9;
/** The free part of the viewport is never narrower than this share of it (e.g. in a small Figma window). */
const MIN_FREE = 0.4;

/**
 * Zooms so `nodes` fit entirely, both ways, centered with space around them, in the
 * part of the viewport left of `keepClearRight` (interface pixels at the right edge).
 */
function zoomToFit(nodes: readonly SceneNode[], keepClearRight = 0) {
  // Fits them exactly (whichever dimension is tighter) and centers them: the fallback,
  // and Figma's own fit when they have no bounds.
  figma.viewport.scrollAndZoomIntoView(nodes);
  const box = boundsOf(nodes);
  if (!box || box.width <= 0 || box.height <= 0) return;
  const { bounds, zoom } = figma.viewport;
  // The viewport in interface pixels (the same at any zoom), and the free part of its width.
  const viewWidth = bounds.width * zoom;
  const viewHeight = bounds.height * zoom;
  const freeWidth = Math.max(viewWidth * MIN_FREE, viewWidth - keepClearRight);
  // Fits them in the free part, with space around them…
  const newZoom = FIT * Math.min(freeWidth / box.width, viewHeight / box.height);
  figma.viewport.zoom = newZoom;
  // …in its middle: the viewport's center sits right of theirs by half the covered strip.
  figma.viewport.center = {
    x: box.x + box.width / 2 + (viewWidth - freeWidth) / 2 / newZoom,
    y: box.y + box.height / 2,
  };
}

/** The canvas area `nodes` take together, or null if none has bounds. */
function boundsOf(nodes: readonly SceneNode[]): Rect | null {
  const boxes = nodes.flatMap((node) => ('absoluteBoundingBox' in node && node.absoluteBoundingBox ? [node.absoluteBoundingBox] : []));
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: right - left, height: bottom - top };
}


/** The first instance of `component` on `page`, stopping at the first match. */
async function firstInstanceOf(page: PageNode, component: LibraryComponent): Promise<InstanceNode | null> {
  for (const node of page.findAllWithCriteria({ types: ['INSTANCE'] })) {
    if (await isInstanceOf(node, component)) return node;
  }
  return null;
}

function pageOf(node: BaseNode | null): PageNode | null {
  let current = node;
  while (current && current.type !== 'PAGE') current = current.parent;
  return current;
}

// ---- Old thumbnail pages ----

// Thumbnail pages and "OLD Thumbnail" sections are recognised as in src/thumbnail-page.ts.

/** Space between the old content and the edges of its section. */
const OLD_SECTION_PADDING = 100;

/**
 * What an existing thumbnail page (with content) needs:
 * - 'current': nothing; it has the cover an earlier run placed (see markPlacedByCreate),
 *   or other content next to an "OLD Thumbnail" section from an earlier run (e.g. on a
 *   re-run). The section check doesn't depend on the library, so it holds even when the
 *   thumbnail isn't recognised.
 * - 'only-old': only "OLD Thumbnail" sections are left (the new cover was deleted):
 *   a new cover goes in, without wrapping again.
 * - 'old': an old cover: its content is wrapped into an "OLD Thumbnail" section. Also a
 *   current thumbnail that Create didn't place (by hand, or by an earlier plugin
 *   version), so its values are pre-filled and its Project Info migrated like an old one's.
 *   And, with `changed` (the form differs from what was pre-filled), a cover Create placed
 *   alone on the page: it's replaced, and kept as old. Not next to an "OLD Thumbnail"
 *   section (that would wrap a section into a section).
 */
async function thumbnailPageState(page: PageNode, changed = false): Promise<'current' | 'only-old' | 'old'> {
  const hasOldSection = page.children.some(isOldThumbnailSection);
  if (hasOldSection && page.children.every(isOldThumbnailSection)) return 'only-old';
  if (hasOldSection) return 'current';
  const thumbnail = await firstInstanceOf(page, THUMBNAIL);
  if (thumbnail && isPlacedByCreate(topLevelOnPage(thumbnail))) return changed ? 'old' : 'current';
  return 'old';
}

/** The layer directly on the page that `node` is in (or `node` itself). */
function topLevelOnPage(node: SceneNode): SceneNode {
  let current: SceneNode = node;
  while (current.parent && current.parent.type !== 'PAGE') current = current.parent as SceneNode;
  return current;
}

/**
 * The page's existing "OLD Thumbnail" section, to move aside for the new content,
 * and where its content starts (for the new content). The move is undone on rollback.
 */
function existingOldSection(ctx: CreateContext, page: PageNode) {
  const section = page.children.filter(isOldThumbnailSection).sort((a, b) => a.x - b.x)[0];
  const { x, y } = section;
  ctx.onRollback(() => {
    if (section.removed) return;
    section.x = x;
    section.y = y;
  });
  return { section, origin: { x: x + OLD_SECTION_PADDING, y: y + OLD_SECTION_PADDING } };
}

/** The area everything on `page` covers. */
function contentBounds(page: PageNode) {
  const nodes = page.children;
  return {
    left: Math.min(...nodes.map((n) => n.x)),
    top: Math.min(...nodes.map((n) => n.y)),
    right: Math.max(...nodes.map((n) => n.x + n.width)),
    bottom: Math.max(...nodes.map((n) => n.y + n.height)),
  };
}

/** Puts `nodes` back onto `page` at their original index and position. */
function putBack(page: PageNode, nodes: { node: SceneNode; index: number; x: number; y: number }[]) {
  for (const { node, index, x, y } of nodes) {
    if (node.removed) continue;
    page.insertChild(index, node);
    node.x = x;
    node.y = y;
  }
}

/**
 * Moves everything on `page` into a new "OLD Thumbnail" section, keeping where it
 * all is. Returns the section and where the old content started (for the new
 * content). Undone on rollback: the content goes back onto the page.
 *
 * Returns null when Figma refuses to move part of it (e.g. text whose font isn't
 * loaded: the old content's fonts are deliberately not loaded, as it isn't edited).
 * Then nothing is moved: the content stays on the page as it was, in one piece.
 */
function wrapOldContent(ctx: CreateContext, page: PageNode) {
  const { left, top, right, bottom } = contentBounds(page);
  const original = page.children.map((node, index) => ({ node, index, x: node.x, y: node.y }));

  const section = ctx.track(figma.createSection());
  page.appendChild(section);
  section.name = OLD_THUMBNAIL_SECTION;
  section.x = left - OLD_SECTION_PADDING;
  section.y = top - OLD_SECTION_PADDING;
  section.resizeWithoutConstraints(right - left + 2 * OLD_SECTION_PADDING, bottom - top + 2 * OLD_SECTION_PADDING);

  const moved: typeof original = [];
  try {
    for (const entry of original) {
      section.appendChild(entry.node);
      moved.push(entry);
      // Inside a section, positions are relative to it.
      entry.node.x = entry.x - section.x;
      entry.node.y = entry.y - section.y;
    }
  } catch (error) {
    console.warn(`Couldn't move the old content of "${page.name}" into a section; it stays in place.`, error);
    putBack(page, moved);
    section.remove();
    return null;
  }
  // Registered after the section's own removal, so it runs before it (rollback runs in reverse).
  ctx.onRollback(() => putBack(page, original));
  return { section, origin: { x: left, y: top } };
}

/** Moves `nodes` (the new content) to the left of `bounds` (old content), top-aligned with it. */
function placeLeftOf(nodes: SceneNode[], bounds: { left: number; top: number }, gap: number) {
  if (nodes.length === 0) return;
  const dx = bounds.left - gap - Math.max(...nodes.map((n) => n.x + n.width));
  const dy = bounds.top - Math.min(...nodes.map((n) => n.y));
  for (const node of nodes) {
    node.x += dx;
    node.y += dy;
  }
}

/** Moves `section` to the right of `nodes`, top-aligned with them. */
function placeRightOf(section: SectionNode, nodes: SceneNode[], gap: number) {
  if (nodes.length === 0) return;
  section.x = Math.max(...nodes.map((n) => n.x + n.width)) + gap;
  section.y = Math.min(...nodes.map((n) => n.y));
}

// ---- Pages ----

/**
 * The page for a definition, and how it was found:
 * - "exact": the file has a page with exactly that name; it's reused as it is,
 * - "similar": the file has a page with a similar name (see namesMatch); it's renamed,
 * - "takeover": for the template's main design page, the file's "Page 1"; renamed, its content stays,
 * - "new": a new page, unless `mayCreate` is false: then null, and no page is made.
 * `mayTakeOver` false: "Page 1" isn't taken over either.
 * Only "takeover" and "new" pages get the template's content; the background, see setBackground.
 * oldName is set when an existing page was renamed. Existing dividers aren't matched
 * here; they take the place of the template's dividers afterwards (see reuseDividers).
 *
 * Only pages from `pool` are matched: the file's top-level pages for a top-level
 * page, the subpages of its parent's page for a subpage (`subpage`). A renamed
 * subpage keeps its own indent (leading spaces), so the file's nesting stays.
 */
async function ensurePage(
  ctx: CreateContext,
  def: PageDef,
  names: Names,
  options: { isMain: boolean; mayCreate: boolean; mayTakeOver?: boolean; pool: PageNode[]; subpage: boolean },
): Promise<{ page: PageNode; kind: 'exact' | 'similar' | 'takeover' | 'new'; oldName?: string } | null> {
  const { isMain, mayCreate, mayTakeOver = true, pool, subpage } = options;
  // Placeholders are filled after the indent, which tidying would otherwise remove.
  const name = indentOf(def.name) + names(def.name.trimStart());
  // Pages already used are excluded, so a template can repeat a page name.
  const available = pool.filter((p) => !p.removed && !ctx.claimedPages.has(p) && !p.isPageDivider);

  const existing = findExistingPage(name, available, { subpage });
  if (existing) {
    const { page, newName } = existing;
    ctx.claimedPages.add(page);
    const oldName = page.name;
    // The same name, or only the indent differed (a subpage keeps it): an exact match.
    if (newName === oldName) return { page, kind: 'exact' };
    ctx.onRollback(() => (page.name = oldName));
    page.name = newName;
    return { page, kind: 'similar', oldName };
  }

  // "Page 1" is a top-level page, so only a top-level main design page takes it over.
  const page1 = isMain && !subpage && mayTakeOver ? available.find((p) => namesMatch(p.name, DEFAULT_PAGE_NAME)) : undefined;
  if (!page1 && !mayCreate) return null;
  let page: PageNode;
  let oldName: string | undefined;
  if (page1) {
    page = page1;
    const { name: previousName, backgrounds: oldBackgrounds } = page1;
    ctx.onRollback(() => {
      page1.name = previousName;
      page1.backgrounds = oldBackgrounds;
    });
    await page1.loadAsync();
    oldName = previousName;
  } else {
    page = ctx.track(figma.createPage());
  }

  page.name = name;
  setBackground(ctx, page, def.background, { existing: !!page1 });
  ctx.claimedPages.add(page);
  ctx.firstPage ??= page;
  return { page, kind: page1 ? 'takeover' : 'new', oldName };
}

/**
 * Gives a template page its background (in the chosen "Dark background" mode), on every
 * run, unless the page has content Create didn't place: anything besides what it marked
 * (see markPlacedByCreate) and "OLD Thumbnail" sections. Undone on rollback. An `existing`
 * page whose background changes, or would have but for its content, is counted in
 * ctx.backgrounds (for the done page's report, see backgroundsLine).
 */
function setBackground(ctx: CreateContext, page: PageNode, background: string | undefined, { existing }: { existing: boolean }) {
  if (!background || page.isPageDivider) return;
  const changes = !hasBackground(page, background);
  if (!page.children.every((node) => isPlacedByCreate(node) || isOldThumbnailSection(node))) {
    if (existing && changes) ctx.backgrounds.skipped++;
    return;
  }
  if (existing && changes) ctx.backgrounds.set++;
  const oldBackgrounds = page.backgrounds;
  ctx.onRollback(() => (page.backgrounds = oldBackgrounds));
  page.backgrounds = [solid(background)];
}

/** Whether the page's background is just `hex` (one visible solid paint of that color). */
function hasBackground(page: PageNode, hex: string): boolean {
  const [paint, ...rest] = page.backgrounds;
  if (!paint || rest.length || paint.type !== 'SOLID' || paint.visible === false || (paint.opacity ?? 1) !== 1) return false;
  const { r, g, b } = solid(hex).color;
  const near = (a: number, z: number) => Math.abs(a - z) < 0.5 / 255;
  return near(paint.color.r, r) && near(paint.color.g, g) && near(paint.color.b, b);
}

/**
 * The done page's line when existing pages' backgrounds changed: "Set Dark background on 3
 * pages (1 skipped)" (skipped: pages with their own content). None without the switch (FigJam).
 */
function backgroundsReport(ctx: CreateContext, darkMode: boolean | undefined): string | null {
  const { set, skipped } = ctx.backgrounds;
  if (darkMode === undefined || set === 0) return null;
  const pages = set === 1 ? '1 page' : `${set} pages`;
  return `Set ${darkMode ? 'Dark' : 'Light'} background on ${pages}${skipped ? ` (${skipped} skipped)` : ''}`;
}

/**
 * Removes the leading spaces of orphan subpages (see orphanSubpages), so they become
 * normal pages. Undone on rollback. Returns the renamed pages.
 */
function trimOrphanSubpages(ctx: CreateContext, order: PageNode[]): PageNode[] {
  const orphans = orphanSubpages(order);
  for (const page of orphans) {
    const oldName = page.name;
    page.name = oldName.trimStart();
    ctx.onRollback(() => {
      if (!page.removed) page.name = oldName;
    });
  }
  return orphans;
}

/**
 * The file's existing dividers take the place of the dividers this run created for
 * the template, in order, so a file that already has them keeps them (and nothing
 * needs reporting). Dividers can't hold content, so nothing is lost either way.
 * Existing dividers left over are removed; template dividers left over stay new.
 * Updates `entries` in place.
 */
function reuseDividers(entries: Entry[], originalOrder: PageNode[]) {
  const existing = new Set(originalOrder);
  const old = originalOrder.filter((p) => !p.removed && p.isPageDivider);
  let next = 0;
  let added = 0;
  for (const entry of entries) {
    const page = entry.page;
    if (!page.isPageDivider || existing.has(page)) continue;
    const reused = old[next];
    if (!reused) {
      added++;
      continue;
    }
    next++;
    if (reused.name !== page.name) reused.name = page.name;
    entry.page = reused;
    page.remove();
  }
  const extra = old.slice(next);
  for (const divider of extra) divider.remove();
  return { removed: extra.length, added };
}

/** Puts the pages in template order (see templatePageOrder). Returns the pages Figma refused to move. */
function arrangePages(
  entries: Entry[],
  groups: Map<PageNode, PageNode[]>,
  mainTop: PageNode | null,
  originalOrder: PageNode[],
  fileParent: Map<PageNode, PageNode>,
  mainMissingAt: number | null,
) {
  const order = templatePageOrder(entries, groups, mainTop, originalOrder, fileParent, mainMissingAt);
  // Anything not placed yet (shouldn't happen) keeps its place at the end.
  for (const page of figma.root.children) if (!order.includes(page)) order.push(page);
  return applyPageOrder(order);
}

function restorePageOrder(order: PageNode[]) {
  applyPageOrder(order);
}

/** Where new content starts on a page: next to anything already there. */
function startOfFreeSpace(page: PageNode, gap: number) {
  if (page.children.length === 0) return { x: 0, y: 0 };
  const right = Math.max(...page.children.map((n) => n.x + n.width));
  const top = Math.min(...page.children.map((n) => n.y));
  return { x: right + gap, y: top };
}

// ---- Content ----

interface Flow {
  gap: number;
  direction: Direction;
  origin: { x: number; y: number };
}

const SIZING = { fixed: 'FIXED', hug: 'HUG', fill: 'FILL' } as const;

/**
 * Builds items one after another (unless they have a fixed x/y). Inside auto
 * layout, the frame positions them instead. Returns the created nodes.
 */
async function placeItems(ctx: CreateContext, parent: Parent, items: ContentItem[], names: Names, flow: Flow | 'auto-layout') {
  const nodes: SceneNode[] = [];
  let { x, y } = flow === 'auto-layout' ? { x: 0, y: 0 } : flow.origin;
  for (const item of items) {
    const node = await buildItem(ctx, parent, item, names);
    if (!node) continue; // a component that couldn't be loaded
    nodes.push(node);
    if (item.sizing && 'layoutSizingHorizontal' in node) {
      if (item.sizing.width) node.layoutSizingHorizontal = SIZING[item.sizing.width];
      if (item.sizing.height) node.layoutSizingVertical = SIZING[item.sizing.height];
    }
    if (flow === 'auto-layout') {
      if (item.absolute && 'layoutPositioning' in node) {
        node.layoutPositioning = 'ABSOLUTE';
        node.x = item.x ?? 0;
        node.y = item.y ?? 0;
      }
      continue;
    }
    if (item.x !== undefined || item.y !== undefined) {
      node.x = item.x ?? 0;
      node.y = item.y ?? 0;
      continue;
    }
    node.x = x;
    node.y = y;
    if (flow.direction === 'horizontal') x += node.width + flow.gap;
    else y += node.height + flow.gap;
  }
  return nodes;
}

async function buildItem(ctx: CreateContext, parent: Parent, item: ContentItem, names: Names): Promise<SceneNode | null> {
  if (isComponent(item)) {
    // A component that can't be loaded is left out; the page loop decides whether
    // that stops the run (see failedComponents there).
    let instance: InstanceNode;
    try {
      instance = await placeComponent(ctx, item.component, parent);
    } catch (error) {
      ctx.failedComponents.push(error instanceof Error ? error : new Error(String(error)));
      return null;
    }
    // Nested library instances (thumbnail cover, link items, …) stay linked when detaching.
    const node = item.detach ? ctx.track(instance.detachInstance()) : instance;
    if (item.name) node.name = names(item.name);
    return node;
  }

  if (isSection(item)) {
    if (parent.type === 'FRAME') throw new Error(`Section "${item.section}" can't go inside a frame`);
    const section = ctx.track(figma.createSection());
    parent.appendChild(section);
    section.name = names(item.name ?? item.section);
    await fillContainer(ctx, section, item, names);
    return section;
  }

  if (isFrame(item)) {
    const frame = ctx.track(figma.createFrame());
    parent.appendChild(frame);
    frame.name = names(item.name ?? item.frame);
    await fillContainer(ctx, frame, item, names);
    return frame;
  }

  throw new Error(`Unknown item ${JSON.stringify(item)}`);
}

const ALIGN = { start: 'MIN', center: 'CENTER', end: 'MAX', 'space-between': 'SPACE_BETWEEN', baseline: 'BASELINE' } as const;

/** Adds a section's or frame's children, then sizes it (fixed, or fitting its children). */
async function fillContainer(ctx: CreateContext, container: SectionNode | FrameNode, item: SectionItem | FrameItem, names: Names) {
  if (item.fill) container.fills = item.fill === 'none' ? [] : [solid(item.fill)];

  if (container.type === 'FRAME' && 'autoLayout' in item && item.autoLayout) {
    const layout = item.autoLayout;
    container.layoutMode = layout.direction === 'vertical' ? 'VERTICAL' : 'HORIZONTAL';
    if (layout.wrap) container.layoutWrap = 'WRAP';
    container.itemSpacing = layout.gap ?? 0;
    if (layout.wrap && layout.wrapGap !== undefined) container.counterAxisSpacing = layout.wrapGap;
    const [top, right, bottom, left] =
      typeof layout.padding === 'number' ? [layout.padding, layout.padding, layout.padding, layout.padding] : (layout.padding ?? [0, 0, 0, 0]);
    Object.assign(container, { paddingTop: top, paddingRight: right, paddingBottom: bottom, paddingLeft: left });
    container.primaryAxisAlignItems = ALIGN[layout.align ?? 'start'] as FrameNode['primaryAxisAlignItems'];
    container.counterAxisAlignItems = ALIGN[layout.crossAlign ?? 'start'] as FrameNode['counterAxisAlignItems'];

    await placeItems(ctx, container, item.children ?? [], names, 'auto-layout');
    container.resize(item.width ?? container.width, item.height ?? container.height);
    // Without a size, the frame hugs its children (placeItems applies item.sizing afterwards).
    if (item.width === undefined) container.layoutSizingHorizontal = 'HUG';
    if (item.height === undefined) container.layoutSizingVertical = 'HUG';
    return;
  }

  const padding = item.padding ?? DEFAULT_CONTAINER.padding;
  const children = item.children ?? [];
  await placeItems(ctx, container, children, names, {
    gap: item.gap ?? DEFAULT_CONTAINER.gap,
    direction: item.direction ?? 'horizontal',
    origin: { x: padding, y: padding },
  });

  const kids = container.children;
  const fitWidth = kids.length ? Math.max(...kids.map((n) => n.x + n.width)) + padding : DEFAULT_CONTAINER.minSize;
  const fitHeight = kids.length ? Math.max(...kids.map((n) => n.y + n.height)) + padding : DEFAULT_CONTAINER.minSize;
  const width = item.width ?? Math.max(fitWidth, DEFAULT_CONTAINER.minSize);
  const height = item.height ?? Math.max(fitHeight, DEFAULT_CONTAINER.minSize);
  if (container.type === 'SECTION') container.resizeWithoutConstraints(width, height);
  else container.resize(width, height);
}
