# File templates

Each JSON file in this folder is one template in the plugin's **File type** list. The file name is the template's id. Templates are generated from Figma files by the plugin's capture tool, so you don't write them by hand.

## Adding or updating a template

1. Build the template file in Figma (see the requirements below).
2. Set `CAPTURE = true` in [`code.ts`](../code.ts) and rebuild.
3. Open the template file in Figma, run the plugin and click **Capture** at the bottom of the File type step.
4. Copy the JSON into this folder under the suggested file name, or over the template it replaces.
5. Set the form details at the top of the file:
   - `editor`: `"figma"` (default) or `"figjam"`. FigJam opens straight on the first FigJam template's form and builds its pages like any template, except that it can't set the file thumbnail.
   - `templateName`: name in the File type list
   - `order`: position in the list
   - `thumbnailTitleLabel`: label of the name field, e.g. "Project name"
   - `fields`: which other form fields to show: `description`, `contributors`, `githubIssueUrl`, `projectTeam` (the "Add me to the project team" switch, for covers with a Project Team), `products`, `externalAccess`
   - `requiredFields`: which of those must be filled in, e.g. `["products"]` for at least one product
   - `collapsedFields`: which optional ones start collapsed, e.g. `["description", "products"]`; the others start expanded. Optional `description` and `products` can always be collapsed and expanded by clicking their label (pre-fill filling them in expands them); required ones are always open, without the toggle.
   - `fileName`: the file name suggested after creating, e.g. `[Product] - [Project name]`. Placeholders: the `thumbnailTitleLabel` in brackets, and `[Product]` (only filled when exactly one product is selected). Empty ones are left out together with their separator.
   - Page backgrounds: every template page gets #ECECEC, or #1E1E1E with **Dark background** on, whatever its `background`, on every run (not pages with content the plugin didn't place). The main design page's `background` only sets how the switch starts (dark: on) until the user's choice is remembered. FigJam templates keep their own.
   - `mainDesignPage`: the page that takes over the file's existing "Page 1", keeping its content. Leave it empty if the template has no main design page.
6. Rebuild (`npm run build`, or let `npm run watch` pick it up) and reload the plugin.

Turn `CAPTURE` off again before publishing the plugin.

To remove a template, delete its file.

## Requirements for the Figma template file

- **Build it from sections, frames and published library components only.** Auto layout is captured. Text, shapes, groups and changes made to instances aren't captured due to the decision to keep the plugin simple. The capture shows unsupported layers as warnings.
- **Thumbnail instnance must be wrapped in a regular frame.** The plugin eventually uses wrapper frame as the file thumbnail, since Figma can't use instances as thumbnails.

## File name placeholders

Capturing templates as JSON uses source file's file name and supports placeholders, for example: `[Product] - [Feature name]`. The values are collected from user input in the plug-in UI.

Available placeholders:

| Placeholder | Filled with | Available in |
|---|---|---|
| `[Product]` | The selected product, only when exactly one is selected | All templates |
| `[Title]` | The Title field | Blank |
| `[Project name]` | The Project name field | Project discovery, Project hand-off |
| `[Feature name]` | The Feature name field | Living feature file |

Empty placeholders are left out together with the separator next to them (`-`, `|`, `/`, `:`, …).
