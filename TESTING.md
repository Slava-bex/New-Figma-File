# Test checklist

Run through this before publishing, and after bigger changes. Use copies of real files, never the originals.

**Setup:** run `npm run build` (it must pass), then reload the plugin in Figma (Plugins › Development).

## 1. New Figma design file

- [ ] Each template creates its pages in order, with dividers and subpages in the right place.
- [ ] The thumbnail shows the title, description (shown only when filled in), contributors, product and data protection from the form.
- [ ] Products: one known product, "Other" with a name, and several products (shows the names together). With no product selected, the pill shows and is set to None. A pill hidden by hand (or by an earlier version) is shown again.
- [ ] A GitHub issue URL fills the cover's GitHub link: "Issue #1234", then "Link", which opens the issue.
- [ ] An issue number alone ("12345" or "#12345"), typed or pasted, becomes "https://github.com/bookingexperts/monorepo/issues/12345" (the placeholder's link) on paste and when leaving the field.
- [ ] The file thumbnail is set (check the file browser).
- [ ] The run ends on the thumbnail page, zoomed to fit everything with space around it, not on a divider.
- [ ] Done page: "File structure created." without a backup line (the file was empty), and the suggested file name with a working Copy button.

## 2. Re-run on the same file

- [ ] Shows "No changes applied.", lists the skipped pages, and offers **Re-create file structure**.
- [ ] No clean-up actions: no divider or "Moved" lines.
- [ ] Delete one page, click **Re-create file structure**: only that page comes back.
- [ ] The thumbnail page isn't wrapped into an "OLD Thumbnail" section again (for a cover placed by 5.1.4 or later).
- [ ] A cover placed by 5.1.4 or later, alone on its thumbnail page (no "OLD Thumbnail" section), reopened: unchanged pre-filled form → "Skipped creating '📷 Thumbnail': already exists". Change any field (e.g. the title) → it's wrapped into "OLD Thumbnail" and a new cover with the form's values is placed; team, links and status are migrated. Change it back before Create → skipped again. Also in FigJam. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] A thumbnail page with only a new cover that Create didn't place (by hand, or by a version before 5.1.4): Create wraps it into an "OLD Thumbnail" section, places a new cover, pre-fills from it and migrates the team and links.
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
- [ ] After Create, Clean up runs by itself (with `CLEAN_UP_AFTER_CREATE`, in files with leftover page names; also with `CLEAN_UP_BOX_ON_DONE` off): what it did (e.g. removed old leftover pages) is listed under the done page's "Clean-up actions", also after a re-run that otherwise changed nothing. The box itself stays empty (just its note) until you press **Check** or **Clean up**. A page it removes (e.g. "Playground") isn't also listed as moved by Create (no "Moved 'Playground'" before "Removed empty page 'Playground'"). Version history has Create's "Before file structure change", then "Before clean-up": restoring that one undoes only the clean-up. Check right after reports nothing. With `CLEAN_UP_AFTER_CREATE` off, nothing runs after Create (the box still shows with `CLEAN_UP_BOX_ON_DONE`); with both off, the file isn't even looked at for leftovers.
- [ ] **Clean up** saves "Before clean-up" to Version history first (with the plugin name and version in the description). Both only list what they do (or would do), nothing that stays. On the form nothing is required: with no title, Project discovery's and Blank's main design page ("[Project name]", "[Title]") is just left as it is. On the done page they use the values just created with.
<!-- TEMPORARY: clean-up-button (end) -->
<!-- TEMPORARY: old-file-leftovers (start) -->
- [ ] The Clean up box only shows in files with a top-level page named like one of the leftover pages (Design Decisions, Changelog, Research & Discovery, Prototypes, Playground, Marketing Visuals, Ready for Dev, Ready of Dev, Specs; loosely: "📐  Specs" counts) that no template has as a top-level page. So not for a Changelog page alone (the Living feature file has "📄 Change log"), nor for such a subpage. Decided on launch.
- [ ] Old plugin leftovers (copy pages from the "EMPTY instances" file): Create's own clean-up leaves them alone; the Clean up that runs right after it (or the box's **Clean up**) removes untouched "Changelog", "Research & Discovery", "Prototypes", "Playground" and "Marketing Visuals" pages (with subpages) for a template that doesn't have them ("Removed empty page 'Playground' (with 2 subpages)"), also when you're on one of them.
- [ ] Leftover pages whose content was deleted (no layers) are removed too.
- [ ] A leftover page or subpage with anything added or changed (text in the Changelog instance, an extra frame, an image) stays, with its subpages. With `DEBUG_TO_CONSOLE`, the console says why ("Keeping 'Playground': 'Brainstorm' has …").
- [ ] Living feature file: the old "📝 Changelog" page is renamed to "📄 Change log" and kept, not removed.
- [ ] "💻 Ready of Dev" (or "Ready for Dev", "Specs") or "🎨 Playground" with untouched placeholders and one subpage with real content, and the file doesn't have the template's main design page yet: the subpage is promoted for any template, also Project discovery and Blank (with a title). A generic name ("↪ Subpage", "Exploration", "Page 1"…) becomes the template's main design page, e.g. "Made 'Subpage' (subpage of 'Ready of Dev') the main design page '🚧 CONCEPT: …'", and keeps its content; Create uses it instead of making a new one (with `CLEAN_UP_AFTER_CREATE`), and the parent is removed.
- [ ] The same with a name of its own (e.g. "📐 Specs" › "Virtual Creditcards"): Create uses it as the main design page under its own name ("Made 'Virtual Creditcards' (subpage of 'Specs') the main design page, keeping its name"): no empty main design page is added, it ends up in the main design page's place, and Specs is removed. Right after, **Check** reports nothing. The box's **Clean up** alone (no Create) only makes it a normal page ("… a normal page").
- [ ] No promotion when the file already has the main design page, when the form has no title and the main design page needs it ("[Project name]", "[Title]"), when the parent has content of its own or 2+ subpages, or when the file has both a Ready for Dev / Specs and a Playground page with subpages (e.g. "📐 Specs" › "Virtual Creditcards" next to "🎨 Playground" › "Exploration"): with `DEBUG_TO_CONSOLE`, the console says why. When the subpage is untouched too, the whole group is removed as a leftover.
- [ ] Two or more such subpages with names of their own and real content (e.g. "📐 Specs" › "Virtual Creditcards" and "🎨 Playground" › "Payments flow"), no main design page yet: Create adds no empty main design page (nor takes over "Page 1"; a main design page with template content would still be added), and the done page's Structure says "Skipped creating '🚧 CONCEPT: …': existing design pages found" (with `DEBUG_TO_CONSOLE`, the console lists them). The file's other pages go where the main design page would be; running Create again moves nothing (no "Moved …" lines). Only with `CLEAN_UP_AFTER_CREATE`. With one of them generic (e.g. "Exploration"), Create adds the main design page as before.
<!-- TEMPORARY: old-file-leftovers (end) -->
- [ ] No "OLD Thumbnail" section, but a new cover (a file made with this plugin, opened again): the form is pre-filled from the new cover's title, description (only while shown, not "Description"; its section opens), contributors (only while shown, not "Name, Name"), product, external access and GitHub link. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] An old cover title typed in lowercase but shown in Title Case (text case set on the layer, e.g. "maintenance page"): the form gets it as shown, "Maintenance Page" (also UPPER and lower case). <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] An old thumbnail with status "Paused" (e.g. AMS - Playground): after Create, the new thumbnail shows its status, set to On-Hold, and the done page's Project info says so. A new thumbnail that already shows a status keeps it; other old statuses change nothing. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Old product notations on an old cover: "Website" ticks bookingexperts.com, "Planbord" ticks PMS, "App Store" ticks BEX App Store. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Product list has BEX App Store and bookingexperts.com (after Butler); ticking one alone sets the thumbnail's product pill to it.
- [ ] File name fallbacks (also without any cover), only for fields the cover leaves empty: a file named "#12345 …" pre-fills the GitHub link "https://github.com/bookingexperts/monorepo/issues/12345"; a file named "PMS - Virtual Credit Cards" (or "Guest Portal: …") ticks that product, but "PMSX …" doesn't. A product from the cover wins. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Old cover with additional links (e.g. "FigJam" + "Link"): after Create, the new cover's Additional Link Container gets them in place of its placeholder, as the fitting variant ("FigJam" → Figma, otherwise None), with the old texts and URL; the done page shows "Additional links: added FigJam" under "Project info". Running "Fill project info" again adds nothing twice. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Old Project Info with two GitHub links in its main Link Container, each with a title (e.g. Guest Portal - #34132 - UI Expansion: "Guest portal UI expansion" #34132, "Unified Portal Branding & Accounts" #37215): after Create, the new GitHub link keeps the old title "Guest portal UI expansion" instead of "Issue #34132" ("GitHub link: kept the old title …"), and the second one is added to the main Link Container (where it was), after the first, as a GitHub link with its title and URL, its "Link" underlined like the old one ("Links: added …"). Links from an old Additional Link Container still go to the new Additional Link Container. A title typed in the new GitHub link isn't replaced. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] No content is lost anywhere.
- [ ] Version history has "Before file structure change", with the plugin name and version in the description. Restoring it brings the file back as it was.
- [ ] The success message ends with "Backup stored in Version history."

## 4. FigJam

- [ ] Fresh board: opens straight on the form, with "Insert thumbnail" and the version link next to the heading.
- [ ] Creates the template's pages; "Page 1" becomes the title page.
- [ ] Product: collapsed by default ("Product", Optional). Left closed or with nothing ticked, the thumbnail's product pill is set to None (not hidden). With products ticked (also after collapsing again), the pill shows them, also when inserting again on a thumbnail whose pill was hidden.
- [ ] Done page shows the "Set as thumbnail" reminder and "Suggested file name", both animated once, at the same time.
- [ ] Board that already has its own pages: no extra title page, and no message about it.
- [ ] Board with an old (or hand-placed) thumbnail on its Thumbnail page: the form opens pre-filled (with the "Reading old thumbnail" overlay while it reads); ticked products open the Product section. Insert thumbnail wraps the old one into an "OLD Thumbnail" section, and the done page lists what "Project info" migrated (team, links, status). <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Board with content: Version history has "Before inserting thumbnail" (not "Before file structure change"), its description saying the plugin inserted the thumbnail.

## 5. Problems and environment

- [ ] Library not enabled for the file (or offline): the form shows "Can't reach the Figma library…" and Create stays disabled.
- [ ] A template with a broken page (e.g. an empty page name) stops `npm run build` with a clear error.
- [ ] A thumbnail component that can't be loaded (e.g. a key that doesn't exist) shows an error and leaves the file exactly as it was.
- [ ] Any other component that can't be loaded (e.g. the Change log) is skipped: everything else is created, with a "Couldn't insert a component on …" warning.
- [ ] When the library changes: a field whose target layer is gone is disabled, with the tooltip, and Create still works.

## 6. Interface

- [ ] A long form keeps the Create button at the bottom, fading the content above it until you scroll to the end.
- [ ] When the scrollbar appears (e.g. opening a long form), nothing shifts sideways; the left and right padding look the same.
- [ ] On launch the window appears once, already at its size (no flash of another size), in Figma and FigJam.
- [ ] The window opens in the middle of the canvas, both ways, centered for its maximum height (600 px).
- [ ] When Create zooms to the thumbnail, the window glides (jumps, with Reduce motion on in the system settings) to 20 px from the right edge of the Figma window (over the right panel), centered vertically in it for its maximum height (600 px), and stays there as it grows. Also with the Figma window resized, with another Interface scale (e.g. 110%), on a Retina and a non-Retina screen, and in the browser.
- [ ] Create's zoom keeps the result (new cover and "OLD Thumbnail" section) clear of the window at its right-center place: centered in the canvas left of it, with some space around, nothing under the window and no wide empty strip on the left. Also with panels hidden (⌘\) and in a small Figma window.
- [ ] Moved by hand before Create: the window stays where you put it, and the zoom centers the result on the whole canvas.
- [ ] Version link: shows its tooltip quickly, turns the brand color on hover, and opens GitHub.
- [ ] The back button on the done page returns to the form with the values kept.
- [ ] Looks right in both light and dark theme.
- [ ] Loading overlay: during a Create that takes a moment, the whole window is covered (form background, see-through, blurred) with a spinner and the phase: "Saving a backup", "Creating new structure" (FigJam: "Inserting the thumbnail"), and in old files "Checking existing pages" and "Cleaning up leftovers". Quick operations don't flash it. Light and dark theme.
- [ ] While reading an old cover (a file with an old thumbnail, on open): never over the File type list; opening the form while it still reads covers it right away with "Reading old thumbnail" (the form slides in underneath, no delay or fade-in), and clicking the overlay hides it so the form can be used. Going back to the File type list hides it. Also when pre-filling from a new cover (no "OLD Thumbnail" section). <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] Clicking the overlay during Create asks "Stop the operation?". Continue: it goes on. Stop: "Stopping…", then the form is back with "Create stopped. Its changes were undone." and the file as it was.
- [ ] A new phase text replaces the old one with a short slide up: the old one fades out, the new one slides into place (not with Reduce motion on).
- [ ] After 30 seconds the question appears by itself (Continue asks again 30 seconds later).
- [ ] A step that doesn't stop within 5 seconds of Stop (e.g. Clean up box, Fill project info): the plugin closes with "Stopped. Changes made so far stay…".

## Before publishing

- [ ] `CAPTURE = false`, `DEBUG = false`, `DEBUG_TO_CONSOLE = false` and `DEBUG_WINDOW_POSITION = false` in `code.ts`.
- [ ] `DEBUG_PREFILL = false` in `code.ts`. <!-- EXPERIMENTAL: prefill-from-old-cover -->
- [ ] `CLEAN_UP_BOX_ON_FORM = false` in `code.ts`: no Clean up box on the form. <!-- TEMPORARY: clean-up-button -->
- [ ] `npm run build` passes.
