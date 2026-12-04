# Test checklist

Run through this before publishing, and after bigger changes. Use copies of real files, never the originals.

**Setup:** run `npm run build` (it must pass), then reload the plugin in Figma (Plugins › Development).

## 1. New Figma design file

- [ ] Each template creates its pages in order, with dividers and subpages in the right place.
- [ ] The thumbnail shows the title, description (shown only when filled in), contributors, product and data protection from the form.
- [ ] Products: one known product, "Other" with a name, and several products (shows the names together). With no product selected, the pill is hidden.
- [ ] A GitHub issue URL fills the cover's GitHub link: "Issue #1234", then "Link", which opens the issue.
- [ ] The file thumbnail is set (check the file browser).
- [ ] The run ends on the thumbnail page, zoomed to fit everything with space around it, not on a divider.
- [ ] Done page: "File structure created." without a backup line (the file was empty), and the suggested file name with a working Copy button.

## 2. Re-run on the same file

- [ ] Shows "No changes applied.", lists the skipped pages, and offers **Re-create file structure**.
- [ ] No clean-up actions: no divider or "Moved" lines.
- [ ] Delete one page, click **Re-create file structure**: only that page comes back.
- [ ] The thumbnail page isn't wrapped into an "OLD Thumbnail" section again.
- [ ] Delete the new cover, keeping only the "OLD Thumbnail" section, and re-run: a new cover is placed to the left of the section, without a second wrap.

## 3. Old file clean-up

- [ ] Pages with similar names (different capitals, emojis or spacing) are renamed, not duplicated.
- [ ] Existing dividers are reused; extra ones are removed ("Removed N extra dividers").
- [ ] An empty page named only with dashes (e.g. "––––––––", from before Figma had dividers; shown as a normal page) becomes a real divider in its place ("Replaced page '––––––––' with a divider"), also with **Clean up** (and **Check** lists it). A page like that with content stays a page.
- [ ] Pages the template doesn't use end up before the first divider after the main design page.
- [ ] Subpages (names starting with 2+ spaces) stay under their parent, in order, with their own spacing ("Moved 'Archive' (with N subpages)").
- [ ] Orphan subpages (right after a divider) lose their leading spaces and become normal pages ("Removed leading spaces from 'X'").
- [ ] An empty reused page gets the template's content and background.
- [ ] An old "Thumbnail" or "Cover" page: its old content moves into an "OLD Thumbnail" section to the right of the new cover.
- [ ] Old pages with fonts the plugin doesn't load (e.g. Caecilia LT Pro in Guest Portal): the run completes and the pages end up in template order. Anything Figma refuses to move is listed in clean-up ("Couldn't move…", "Kept old content…").
<!-- TEMPORARY: clean-up-button (start) -->
- [ ] Clean up box (on the done page with `CLEAN_UP_BOX_ON_DONE`, above Create with `CLEAN_UP_BOX_ON_FORM` for testing; each also without the other): **Clean up** does only the clean-up above (leading spaces, renames, extra dividers, page order), with the same report lines as Create. It creates no pages or dividers, doesn't take over "Page 1", and doesn't touch the cover, content or backgrounds. It stays on the current page.
- [ ] A template page missing from the file (or a removed leftover page) between two dividers: one of them is removed, never two dividers in a row (nor one first or last). Running Clean up again removes nothing more.
- [ ] No main design page in the file (e.g. "🚧 CONCEPT: …" deleted): the pages the template doesn't use stay where it would be, between its dividers. Right after Create or Clean up, **Check** reports nothing.
- [ ] **Check** changes nothing and lists the same lines **Clean up** then shows (except what Figma refuses).
- [ ] After Create, Clean up runs by itself (with `CLEAN_UP_AFTER_CREATE`, in files with leftover page names; also with `CLEAN_UP_BOX_ON_DONE` off): what it did (e.g. removed old leftover pages) is listed under the done page's "Clean-up actions", also after a re-run that otherwise changed nothing. The box itself stays empty (just its note) until you press **Check** or **Clean up**. Version history has Create's "Before file structure change", then "Before clean-up": restoring that one undoes only the clean-up. Check right after reports nothing. With `CLEAN_UP_AFTER_CREATE` off, nothing runs after Create (the box still shows with `CLEAN_UP_BOX_ON_DONE`); with both off, the file isn't even looked at for leftovers.
- [ ] **Clean up** saves "Before clean-up" to Version history first (with the plugin name and version in the description). Both only list what they do (or would do), nothing that stays. On the form nothing is required: with no title, Project discovery's and Blank's main design page ("[Project name]", "[Title]") is just left as it is. On the done page they use the values just created with.
<!-- TEMPORARY: clean-up-button (end) -->
<!-- TEMPORARY: old-file-leftovers (start) -->
- [ ] The Clean up box only shows in files with a top-level page named like one of the leftover pages (Design Decisions, Changelog, Research & Discovery, Prototypes, Playground, Marketing Visuals, Ready for Dev, Ready of Dev, Specs; loosely: "📐  Specs" counts) that no template has as a top-level page. So not for a Changelog page alone (the Living feature file has "📄 Change log"), nor for such a subpage. Decided on launch.
- [ ] Old plugin leftovers (copy pages from the "EMPTY instances" file): Create's own clean-up leaves them alone; the Clean up that runs right after it (or the box's **Clean up**) removes untouched "Changelog", "Research & Discovery", "Prototypes", "Playground" and "Marketing Visuals" pages (with subpages) for a template that doesn't have them ("Removed empty page 'Playground' (with 2 subpages)"), also when you're on one of them.
- [ ] Leftover pages whose content was deleted (no layers) are removed too.
- [ ] A leftover page or subpage with anything added or changed (text in the Changelog instance, an extra frame, an image) stays, with its subpages. The console says why ("Keeping 'Playground': 'Brainstorm' has …").
- [ ] Living feature file: the old "📝 Changelog" page is renamed to "📄 Change log" and kept, not removed.
- [ ] "💻 Ready of Dev" (or "Ready for Dev") with untouched placeholders and one subpage "↪ Subpage" with real content, Living feature file or Project hand-off, no "💻 Design" page yet: the subpage becomes "💻 Design" ("Made 'Subpage' (subpage of 'Ready of Dev') the main design page '💻 Design'"), ends up in Design's place, and "Ready of Dev" is removed.
- [ ] The same with a subpage of another name: it only loses its indent ("… a normal page"), and the parent is removed.
- [ ] No Ready for Dev promotion when the file already has "💻 Design", for Project discovery or Blank, when the parent has content of its own, or when it has 2+ subpages. When the subpage is untouched too, the whole group is removed as a leftover.
- [ ] "🎨 Playground" with untouched placeholders and one subpage of any name (e.g. "Exploration") with real content, no main design page yet (e.g. Project discovery with a title, no "🚧 CONCEPT: …"): Create renames the subpage to the main design page ("Made 'Exploration' (subpage of 'Playground') the main design page '🚧 CONCEPT: …'") instead of making a new one, keeps its content, and the Clean up after Create removes Playground. Only with `CLEAN_UP_AFTER_CREATE`; without it, Create makes a new main design page as before (the box's **Clean up** can still promote when there's none).
- [ ] No Playground promotion when the file already has the main design page, when Playground has 2+ subpages or content of its own, or when the file also has a Ready for Dev / Specs page with subpages (for any template, e.g. "📐 Specs" › "Virtual Creditcards" next to "🎨 Playground" › "Exploration" with Project discovery: Create makes a new main design page, and neither subpage is promoted): the console says why.
<!-- TEMPORARY: old-file-leftovers (end) -->
- [ ] No "OLD Thumbnail" section, but a new cover (a file made with this plugin, opened again): the form is pre-filled from the new cover's title, description (only while shown, not "Description"; its section opens), contributors (only while shown, not "Name, Name"), product, external access and GitHub link. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Old cover with additional links (e.g. "FigJam" + "Link"): after Create, the new cover's Additional Link Container gets them in place of its placeholder, as the fitting variant ("FigJam" → Figma, otherwise None), with the old texts and URL; the done page shows "Additional links: added FigJam" under "Project info". Running "Fill project info" again adds nothing twice. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] No content is lost anywhere.
- [ ] Version history has "Before file structure change", with the plugin name and version in the description. Restoring it brings the file back as it was.
- [ ] The success message ends with "Backup stored in Version history."

## 4. FigJam

- [ ] Fresh board: opens straight on the form, with "Insert thumbnail" and the version link next to the heading.
- [ ] Creates the template's pages; "Page 1" becomes the title page.
- [ ] Product: collapsed by default ("Product", Optional). Left closed or with nothing ticked, the thumbnail has no product pill. With products ticked (also after collapsing again), the pill shows them, also when inserting again on a thumbnail whose pill was hidden.
- [ ] Done page shows the "Set as thumbnail" reminder, animated once, and "Suggested file name".
- [ ] Board that already has its own pages: no extra title page, and no message about it.

## 5. Problems and environment

- [ ] Library not enabled for the file (or offline): the form shows "Can't reach the Figma library…" and Create stays disabled.
- [ ] A template with a broken page (e.g. an empty page name) stops `npm run build` with a clear error.
- [ ] A thumbnail component that can't be loaded (e.g. a key that doesn't exist) shows an error and leaves the file exactly as it was.
- [ ] Any other component that can't be loaded (e.g. the Change log) is skipped: everything else is created, with a "Couldn't insert a component on …" warning.
- [ ] When the library changes: a field whose target layer is gone is disabled, with the tooltip, and Create still works.

## 6. Interface

- [ ] A long form keeps the Create button at the bottom, fading the content above it until you scroll to the end.
- [ ] The window opens in the middle of the canvas, both ways, centered for its maximum height (600 px).
- [ ] When Create zooms to the thumbnail, the window glides (jumps, with Reduce motion on in the system settings) to 20 px from the right edge of the Figma window (over the right panel), centered vertically in it for its maximum height (600 px), and stays there as it grows. Also with the Figma window resized, with another Interface scale (e.g. 110%), on a Retina and a non-Retina screen, and in the browser.
- [ ] Moved by hand before Create: the window stays where you put it.
- [ ] Version link: shows its tooltip quickly, turns the brand color on hover, and opens GitHub.
- [ ] The back button on the done page returns to the form with the values kept.
- [ ] Looks right in both light and dark theme.

## Before publishing

- [ ] `CAPTURE = false`, `DEBUG = false` and `DEBUG_WINDOW_POSITION = false` in `code.ts`.
- [ ] `DEBUG_PREFILL = false` in `code.ts`. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] `CLEAN_UP_BOX_ON_FORM = false` in `code.ts`: no Clean up box on the form. <!-- TEMPORARY: clean-up-button -->
- [ ] `npm run build` passes.
