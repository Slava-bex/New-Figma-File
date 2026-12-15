// Plugin entry point: opens the UI and handles its messages.
// What "Create file structure" builds is defined per template in templates/ (see templates/README.md).

import { captureFile } from './src/capture';
import {
  clearContributorName,
  contributorMemoryDebugInfo,
  loadContributorName,
  saveContributorName,
} from './src/contributor-memory';
import { createFile } from './src/create';
import { checkCleanUp, cleanUpFile, worthCleaningUp } from './src/create/clean-up'; // TEMPORARY: clean-up-button
import { movedLinePage } from './src/create/page-structure'; // TEMPORARY: clean-up-button
import { ownMainPagesBeforeCreate, promotionBeforeCreate, userContentBeforeCreate } from './src/create/clean-up'; // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
import { unavailableFields } from './src/availability';
import { fillProjectInfo, fillStatusFromOldCover, isNewFile, readOldCoverValues, watchOldCover } from './src/prefill';
import { sanitize } from './src/sanitize';
import { fileNameFor } from './src/placeholders';
import { checkTemplates, findTemplate, templateSummaries } from './src/templates';
import type { FileType, FormField, NewFileData } from './src/types';
import { DISPLAY_VERSION, PLUGIN_NAME } from './src/version';
import { loadDarkMode, saveDarkMode } from './src/dark-mode';
import {
  debugWindowPosition,
  type FigmaWindow,
  type PointerFrame,
  INITIAL_HEIGHT,
  MIN_HEIGHT,
  moveToRightCenter,
  rememberFigmaWindow,
  rememberLaunchPosition,
  windowResized,
  figmaWindowResized,
  figmaWindowChanging,
  maxWindowHeight,
  windowDebugInfo,
  calibrateTopFollow,
  setAnimateRepositionAfterYResize,
  setRepositionAfterResize,
  rightCenterCover,
  centerPosition,
  WIDTH,
  WINDOW_SHOW_FALLBACK,
} from './src/window-position';
import { debugLog, enableDebugLog } from './src/debug-log';
import { letUiUpdate, progress, progressDone, requestStop, startOperation, StoppedError } from './src/progress';
import { addWebsiteTemplate, isWebsiteCleanup, websiteAfterCreate, websiteCleanupId, websiteFileName, websiteValues } from './src/temporary/website-cleanup'; // TEMPORARY: website-cleanup

type UIMessage =
  | { type: 'ready'; figmaWindow?: FigmaWindow }
  | { type: 'create-file'; data: NewFileData; thumbnailChanged?: boolean }
  | { type: 'open-url'; url: string }
  | { type: 'resize'; height: number }
  | { type: 'figma-window'; figmaWindow: FigmaWindow }
  | { type: 'figma-window-changing' }
  | { type: 'window-debug-tick'; figmaWindow: FigmaWindow; contentHeight: number; frame?: PointerFrame }
  | { type: 'window-debug-reposition'; on: boolean }
  | { type: 'window-debug-animate-y'; on: boolean }
  | { type: 'window-debug-top-follow'; value: number }
  | { type: 'ui-height'; innerHeight: number; asked: number | null; [key: string]: unknown }
  | { type: 'debug-clear-contributor' }
  | { type: 'debug-file-name'; data: NewFileData }
  | { type: 'fill-project-info' }
  | { type: 'clean-up'; data: NewFileData; check: boolean } // TEMPORARY: clean-up-button
  | { type: 'capture-file' }
  | { type: 'stop' } // the overlay's Stop: the main operation stops at its next step
  | { type: 'close' }; // the overlay's Stop didn't stop it in time: the plugin closes

// Shows a "Capture this file as JSON template" tool on the File type step: turns the
// open file into a template file for templates/ (see templates/README.md).
// For building templates only; turn off before publishing.
const CAPTURE = false;

// Shows a debug panel under the form: a preview of the suggested file name, and
// (for templates with a Contributors field) the remembered contributor name:
// what's stored, what was pre-filled, and what happened on Create.
// Turn off before publishing.
const DEBUG = false;

// Logs debug info to the console: what Create, Clean up and pre-fill did, and why
// something was skipped (see src/debug-log.ts). Problems are logged anyway.
const DEBUG_TO_CONSOLE = false;

// Logs where the plugin window is placed (see src/window-position.ts) to the console.
// Turn off before publishing.
const DEBUG_WINDOW_POSITION = false;

// Pre-fill (src/prefill): for files with an old cover (Figma and FigJam), the form is pre-filled
// from it, and after Create the new cover's Project Info is filled from it (its Project Team and
// additional links, reported on the done page), and with "Add me to the project team" ticked, you go
// in the team that offers you.
// DEBUG_PREFILL shows a "Pre-fill debug" box on the form (what was read
// from the old cover, and what the form did with it), and a "Fill project info" box to
// run the team filling by hand, with its report in that box. Turn off before publishing.
const DEBUG_PREFILL = false;

// TEMPORARY: clean-up-button (start)
// Clean up: only the clean-up of the existing pages for the selected template, without
// building anything (see src/create/clean-up.ts); that includes removing old plugin
// leftovers (src/temporary/old-file-leftovers, which Create itself doesn't do). Each
// flag works on its own; all: Figma only, and only in files with old plugin leftovers
// (by page name, decided on launch; see worthCleaningUp in src/create/clean-up.ts).
// - CLEAN_UP_BOX_ON_DONE: shows a "Clean up" box on the done page. Its Clean up button
//   runs Clean up; its Check button lists everything Clean up would do, without
//   changing anything.
// - CLEAN_UP_BOX_ON_FORM: the same box above Create on the form, to run the clean-up
//   without building. For testing: turn off before publishing.
// - CLEAN_UP_AFTER_CREATE: runs Clean up by itself right after Create; what it did is
//   listed with Create's clean-up actions on the done page, not in the box.
const CLEAN_UP_BOX_ON_DONE = false;
const CLEAN_UP_BOX_ON_FORM = false;
const CLEAN_UP_AFTER_CREATE = true;
// TEMPORARY: clean-up-button (end)

// TEMPORARY: website-cleanup (start)
// Adds the "Website (TEMP)" template, to standardise the old bookingexperts.com website
// design files: Blank, plus a website title and address, the old pages tidied or removed,
// and a Check of that above Create (see src/temporary/website-cleanup). Figma only.
// Off: the campaign is done. Kept for reference, ready to be removed (see the folder's index.ts).
const EXPERIMENTAL_WEBSITE_CLEANUP = false;
if (EXPERIMENTAL_WEBSITE_CLEANUP) addWebsiteTemplate();
// TEMPORARY: website-cleanup (end)
// TEMPORARY: clean-up-button (start)

/**
 * The Clean up box's Check (changes nothing) or Clean up, as report lines. Never throws:
 * a problem (also `data` being a sanitize error) is a line too.
 */
async function cleanUpReport(check: boolean, data: NewFileData | string): Promise<string[]> {
  let lines: string[];
  try {
    if (typeof data === 'string') throw new Error(data);
    lines = check ? await checkCleanUp(data) : (await cleanUpFile(data)).lines;
    if (lines.length === 0) lines = ['Nothing to clean up'];
  } catch (error) {
    console.error(error);
    lines = [`Couldn't ${check ? 'check' : 'clean up'}: ${error instanceof Error ? error.message : String(error)}`];
  }
  debugLog(`${check ? 'Check' : 'Clean up'}:\n${lines.join('\n')}`);
  return lines;
}

/** Clean up right after Create: what it did (nothing: no lines), and the pages it removed. Never throws: a problem is a line. */
async function runCleanUpAfterCreate(data: NewFileData): Promise<{ lines: string[]; removedPages: string[] }> {
  try {
    progress('Cleaning up leftovers');
    return await cleanUpFile(data);
  } catch (error) {
    if (error instanceof StoppedError) return { lines: ['Stopped before cleaning up leftovers'], removedPages: [] };
    console.error(error);
    return { lines: [`Couldn't clean up: ${error instanceof Error ? error.message : String(error)}`], removedPages: [] };
  }
}
// TEMPORARY: clean-up-button (end)

async function sendDebug(extra: Record<string, unknown> = {}) {
  if (!DEBUG) return;
  figma.ui.postMessage({ type: 'debug', info: { ...(await contributorMemoryDebugInfo()), ...extra } });
}

// Figma design files get the full plugin; FigJam gets only its own template
// ("editor": "figjam"), opened straight on the form, and no capture tool (pre-fill
// from an old cover works in both).
if (figma.editorType === 'figma' || figma.editorType === 'figjam') {
  const editor = figma.editorType;
  const capture = CAPTURE && editor === 'figma';
  // TEMPORARY: clean-up-button (start)
  // Decided on launch; the file is only looked at when any flag is on.
  const worthCleaningUpHere = (CLEAN_UP_BOX_ON_DONE || CLEAN_UP_BOX_ON_FORM || CLEAN_UP_AFTER_CREATE) && editor === 'figma' && worthCleaningUp();
  const cleanUpBoxOnDone = CLEAN_UP_BOX_ON_DONE && worthCleaningUpHere;
  const cleanUpBoxOnForm = CLEAN_UP_BOX_ON_FORM && worthCleaningUpHere;
  const cleanUpAfterCreate = CLEAN_UP_AFTER_CREATE && worthCleaningUpHere;
  // TEMPORARY: clean-up-button (end)

  // Only problems with the template set as a whole show on open. A single
  // template's problems show when Create is clicked for it (see createFile).
  const templateErrors = checkTemplates(editor);
  if (templateErrors.length) {
    console.error(templateErrors.join('\n'));
    figma.notify(templateErrors[0], { error: true, timeout: 10000 });
  }

  figma.showUI(__html__, {
    themeColors: true,
    title: editor === 'figjam' ? 'Insert thumbnail' : PLUGIN_NAME,
    width: WIDTH,
    height: INITIAL_HEIGHT,
    position: centerPosition(), // later right-center (see src/window-position.ts)
    // Hidden until the UI has drawn its first content and sent its height, so the
    // window appears once, at its size, instead of changing size right after opening.
    visible: false,
  });
  debugWindowPosition(DEBUG_WINDOW_POSITION);
  enableDebugLog(DEBUG_TO_CONSOLE);
  let windowShown = false;
  const showWindow = () => {
    if (windowShown) return;
    windowShown = true;
    figma.ui.show();
    rememberLaunchPosition();
  };
  // In case the UI never sends a height: the window shows anyway.
  setTimeout(showWindow, WINDOW_SHOW_FALLBACK);

  // Per template, the form fields it can't fill (see src/availability.ts).
  let unavailable: Record<FileType, FormField[]> = {};
  let watchingOldCover = false; // the UI is told about old covers already
  let createdOnce = false; // no pre-filling from the old cover after Create

  figma.ui.onmessage = async (msg: UIMessage) => {
    // The UI asks for its initial values once its script has loaded.
    if (msg.type === 'ready') {
      rememberFigmaWindow(msg.figmaWindow);
      const contributors = await loadContributorName();
      figma.ui.postMessage({
        type: 'init',
        contributors,
        darkMode: await loadDarkMode(), // the remembered "Dark background", or null (then the template suggests it)
        // The File type list and each template's form heading, thumbnail title label and fields.
        templates: templateSummaries(editor),
        editor, // "figjam": the UI skips the File type list and opens the form
        version: DISPLAY_VERSION, // shown next to the File type heading
        features: {
          capture,
          debug: DEBUG,
          projectInfoBox: DEBUG_PREFILL,
          debugPrefill: DEBUG_PREFILL,
          debugWindow: DEBUG_WINDOW_POSITION,
          cleanUpBoxOnDone, // TEMPORARY: clean-up-button
          cleanUpBoxOnForm, // TEMPORARY: clean-up-button
          websiteCleanup: websiteCleanupId(), // TEMPORARY: website-cleanup
        },
        // The UI animates the window height within these bounds.
        window: { min: MIN_HEIGHT, max: maxWindowHeight() },
      });
      // On open, and whenever that changes: whether the file has an "OLD Thumbnail"
      // section on its thumbnail page (the File type step then shows "Fill project
      // info"), and, until the first Create, the old cover's values to pre-fill the form
      // with (also from an old file Create hasn't cleaned up yet, and again when the
      // thumbnail page's layers change; the UI only fills fields the user hasn't edited).
      if (!watchingOldCover) {
        watchingOldCover = true;
        watchOldCover(async ({ found, foundChanged }) => {
          if (foundChanged) figma.ui.postMessage({ type: 'old-cover', found });
          if (createdOnce) return;
          progress('Reading old thumbnail', 'prefill'); // ends when the UI gets the values
          await letUiUpdate();
          const started = Date.now();
          const values = await readOldCoverValues(DEBUG_PREFILL).catch(() => ({}));
          debugLog(`Pre-fill: read the old cover in ${Date.now() - started} ms`);
          if (websiteCleanupId()) Object.assign(values, { website: websiteValues(values) }); // TEMPORARY: website-cleanup (the Website (TEMP) form's values)
          // A new file (no layers anywhere): "Add me to the project team" starts ticked.
          const newFile = await isNewFile().catch(() => false);
          figma.ui.postMessage({ type: 'old-cover-values', values, newFile });
        });
      }
      await sendDebug({ prefill: contributors });
      // Afterwards, so loading the library components doesn't delay the form: which
      // fields each template can't fill (the form disables them).
      const fields = await unavailableFields(editor);
      if (fields === null) {
        // The library can't be reached: the form says so and disables Create.
        figma.ui.postMessage({ type: 'library-unavailable' });
        return;
      }
      unavailable = fields;
      if (Object.keys(unavailable).length) figma.ui.postMessage({ type: 'unavailable-fields', byTemplate: unavailable });
      return;
    }

    // The loading overlay's Stop (see src/progress.ts). Handled while the operation still
    // runs: it's waiting for Figma, so this message gets through.
    if (msg.type === 'stop') {
      requestStop();
      return;
    }
    if (msg.type === 'close') {
      figma.closePlugin('Stopped. Changes made so far stay: undo them, or restore the backup from Version history.');
      return;
    }

    if (msg.type === 'capture-file' && capture) {
      startOperation();
      progress('Capturing the file');
      try {
        const result = await captureFile();
        console.log(`Captured file as JSON. Warnings (${result.warnings.length}):\n${result.warnings.join('\n')}`);
        figma.ui.postMessage({ type: 'capture-result', result });
      } catch (error) {
        console.error(error);
        figma.ui.postMessage({ type: 'capture-result', error: error instanceof Error ? error.message : String(error) });
      } finally {
        progressDone();
      }
      return;
    }

    // Never stops the plugin; everything goes into the box's report.
    if (msg.type === 'fill-project-info') {
      let lines: string[];
      startOperation();
      progress('Filling project info');
      try {
        lines = await fillProjectInfo();
      } catch (error) {
        console.error(error);
        lines = [`Couldn't fill the project info: ${error instanceof Error ? error.message : String(error)}`];
      } finally {
        progressDone();
      }
      debugLog(`Fill project info:\n${lines.join('\n')}`);
      figma.ui.postMessage({ type: 'project-info-result', lines });
      return;
    }

    // TEMPORARY: website-cleanup (start)
    // The Website (TEMP) form's Check box: what Create's clean-up would do, also in files
    // without old plugin leftovers. Changes nothing.
    if (msg.type === 'clean-up' && msg.check && isWebsiteCleanup(msg.data.fileType)) {
      const data = sanitize(msg.data, unavailable[msg.data.fileType] ?? [], { complete: false });
      startOperation();
      progress('Checking existing pages');
      const lines = await cleanUpReport(true, data).finally(() => progressDone());
      figma.ui.postMessage({ type: 'clean-up-result', check: true, lines });
      return;
    }
    // TEMPORARY: website-cleanup (end)

    // TEMPORARY: clean-up-button (start)
    // The Clean up box: Check (changes nothing) or Clean up. The report gets everything;
    // never stops the plugin. The form's values only fill page names like "[Title]", so
    // nothing is required.
    if (msg.type === 'clean-up' && (cleanUpBoxOnDone || cleanUpBoxOnForm)) {
      const data = sanitize(msg.data, unavailable[msg.data.fileType] ?? [], { complete: false });
      startOperation();
      progress(msg.check ? 'Checking leftovers' : 'Cleaning up leftovers');
      const lines = await cleanUpReport(msg.check, data).finally(() => progressDone());
      figma.ui.postMessage({ type: 'clean-up-result', check: msg.check, lines });
      return;
    }
    // TEMPORARY: clean-up-button (end)

    if (msg.type === 'debug-clear-contributor') {
      await clearContributorName();
      await sendDebug({ prefill: '', lastSave: 'Cleared' });
      return;
    }

    // TEMPORARY: website-cleanup (start)
    if (msg.type === 'debug-file-name' && DEBUG && isWebsiteCleanup(msg.data.fileType)) {
      figma.ui.postMessage({ type: 'debug-file-name', fileName: websiteFileName(msg.data.name) });
      return;
    }
    // TEMPORARY: website-cleanup (end)
    // The file name the form would get right now, from the same code Create uses.
    if (msg.type === 'debug-file-name' && DEBUG) {
      const template = findTemplate(msg.data.fileType);
      const fileName = template ? fileNameFor(template, msg.data) : '';
      figma.ui.postMessage({ type: 'debug-file-name', fileName });
      return;
    }

    // The Figma window changed size: the plugin window goes back to its placement in it.
    if (msg.type === 'figma-window') {
      figmaWindowResized(msg.figmaWindow);
      return;
    }
    if (msg.type === 'window-debug-tick') {
      if (DEBUG_WINDOW_POSITION)
        figma.ui.postMessage({ type: 'window-debug', rows: windowDebugInfo(msg.figmaWindow, msg.contentHeight, msg.frame) });
      return;
    }
    if (msg.type === 'window-debug-top-follow') {
      if (DEBUG_WINDOW_POSITION) calibrateTopFollow(msg.value);
      return;
    }
    if (msg.type === 'window-debug-animate-y') {
      if (DEBUG_WINDOW_POSITION) setAnimateRepositionAfterYResize(msg.on);
      return;
    }
    if (msg.type === 'window-debug-reposition') {
      if (DEBUG_WINDOW_POSITION) setRepositionAfterResize(msg.on);
      return;
    }
    if (msg.type === 'ui-height') {
      if (DEBUG_WINDOW_POSITION) console.log('[window position] UI height changed', JSON.stringify(msg));
      return;
    }
    if (msg.type === 'figma-window-changing') {
      figmaWindowChanging();
      return;
    }

    if (msg.type === 'resize') {
      const height = Math.min(maxWindowHeight(), Math.max(MIN_HEIGHT, Math.ceil(msg.height)));
      figma.ui.resize(WIDTH, height);
      // Back to its placement for the new height (Figma keeps the top left): the first height
      // right away, before the window appears; later ones once the height settles.
      windowResized(height, { now: !windowShown });
      showWindow(); // the first height: the window appears
      return;
    }

    if (msg.type === 'open-url') {
      figma.openExternal(msg.url);
      return;
    }

    if (msg.type === 'create-file') {
      createdOnce = true;
      const fail = (message: string) => {
        figma.notify(message, { error: true });
        figma.ui.postMessage({ type: 'create-failed' });
      };

      const data = sanitize(msg.data, unavailable[msg.data.fileType] ?? []);
      if (typeof data === 'string') return fail(data);

      // Saved on Create even if building the file fails afterwards.
      const saveResult = await saveContributorName(data.contributors);
      if (data.darkMode !== undefined) await saveDarkMode(data.darkMode);
      await sendDebug({ lastSave: saveResult });

      startOperation();
      try {
        const cleanUpRun = { afterCreate: cleanUpAfterCreate }; // TEMPORARY: clean-up-button
        if (isWebsiteCleanup(data.fileType)) cleanUpRun.afterCreate = true; // TEMPORARY: website-cleanup (also in files without leftovers)
        if (cleanUpRun.afterCreate) progress('Checking existing pages'); // TEMPORARY: clean-up-button
        const result = await createFile(data, {
          onZoomed: () => void moveToRightCenter(),
          // The zoom keeps the result clear of where the window then goes (nothing if it stays put).
          keepClearRight: rightCenterCover(),
          onProgress: (phase) => progress(phase),
          // The form differs from what pre-fill read: a thumbnail Create placed is replaced (and kept as old).
          thumbnailChanged: !!msg.thumbnailChanged,
          // An old Ready for Dev or Playground subpage becomes the main design page first, so // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
          // Create doesn't make a new one (its parent is then removed by the Clean up after Create). // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
          renameFirst: (cleanUpRun.afterCreate && (await promotionBeforeCreate(data))) || undefined, // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
          // With such a subpage named by the user that isn't promoted, no empty main design page is added. // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
          skipMainPage: (cleanUpRun.afterCreate && (await ownMainPagesBeforeCreate(data))) || undefined, // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
          // The old plugin's untouched placeholders don't make a page one of the file's own design pages. // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
          hasUserContent: (cleanUpRun.afterCreate && userContentBeforeCreate) || undefined, // TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers
        });
        // TEMPORARY: clean-up-button (start)
        // Then Clean up, as if its button was clicked (also removing old plugin leftovers).
        // What it did joins Create's own clean-up actions on the done page (the Clean up
        // box only shows its own runs). It saves its own backup first ("Before clean-up"),
        // so it can be undone apart from Create. A page it removes isn't reported as moved by Create too.
        if (cleanUpRun.afterCreate) {
          const { lines, removedPages } = await runCleanUpAfterCreate(data);
          const movedThenRemoved = (line: string) => removedPages.includes(movedLinePage(line)?.trim() ?? '');
          result.cleanup = [...result.cleanup.filter((line) => !movedThenRemoved(line)), ...lines];
          if (lines.length) result.changed = true;
        }
        // TEMPORARY: clean-up-button (end)
        if (isWebsiteCleanup(data.fileType)) result.fileName = websiteFileName(data.name); // TEMPORARY: website-cleanup
        const { fileName, changed, skipped, warnings, cleanup, backedUp } = result;
        if (cleanup.length) debugLog(`Clean-up actions:\n${cleanup.join('\n')}`);
        if (warnings.length) console.warn(`Template warnings:\n${warnings.join('\n')}`);
        // The plugin stays open on the "created" screen, which lists the warnings (e.g.
        // skipped pages) and suggests the file name unless the file already has it
        // (Figma and FigJam alike).
        const named = figma.root.name.trim() === fileName;
        figma.ui.postMessage({ type: 'created', fileName: named ? null : fileName, changed, skipped, warnings, cleanup, backedUp });
        // Then fills the new cover's Project Info (team, additional links) from the old cover (and with "Add me to
        // the project team" ticked, you, in the team that offers you), without holding up the done page, and sets an old status on the new
        // thumbnail ("Paused" → On-Hold); what they did is added to the done page (nothing if there was nothing to do).
        {
          const status = fillStatusFromOldCover().catch((error) => {
            console.warn("Couldn't set the thumbnail's status", error);
            return [];
          });
          const projectInfo = fillProjectInfo({ auto: true, addMe: data.addMeToTeam }).catch((error) => {
            console.warn("Couldn't fill the project info", error);
            return [];
          });
          const steps: Promise<string[]>[] = [status, projectInfo];
          // TEMPORARY: website-cleanup (start)
          // After the old status (its Deprecated wins over "Paused" → On-Hold).
          if (isWebsiteCleanup(data.fileType)) {
            steps.push(status.then(() => websiteAfterCreate(data)).catch((error) => {
              console.warn("Couldn't finish the website file", error);
              return [];
            }));
          }
          // TEMPORARY: website-cleanup (end)
          void Promise.all(steps).then((results) => {
            const lines = results.flat();
            if (lines.length) figma.ui.postMessage({ type: 'project-info-auto', lines });
          });
        }
      } catch (error) {
        // Stopped from the overlay: Create rolled back its changes (see onProgress in src/create).
        if (error instanceof StoppedError) {
          figma.notify('Create stopped. Its changes were undone.');
          figma.ui.postMessage({ type: 'create-failed' });
          return;
        }
        console.error(error);
        return fail(error instanceof Error ? error.message : String(error));
      } finally {
        progressDone();
      }
    }
  };
}
