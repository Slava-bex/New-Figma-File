// The plugin window's size and where it goes. Two placements:
// - center, on launch: centered on the visible canvas, both ways, never above the
//   canvas's top edge.
// - right-center, once Create zooms to the thumbnail (moveToRightCenter), unless the
//   user moved the window since launch: RIGHT_OFFSET from the right edge of the Figma
//   window, centered vertically in it, never above its top. The window glides there (see
//   glideTo). Create's zoom keeps the result clear of it (rightCenterCover).
// Figma can't anchor a window to its center: a resize keeps its top left. So with every
// step of a height change, the window is moved in the same step to stay at its placement
// (windowResized): one movement, growing from its center; and after the Figma window changes size
// (figmaWindowResized), it glides to its placement in the new Figma window. Once the user
// moves it, it stays put.
//
// Figma only places plugin windows in canvas coordinates, and only tells a plugin where
// the canvas is, not the Figma window. So the UI reports the Figma window's size
// (rememberFigmaWindow), and getPosition converts window space to canvas coordinates.

// Matches the CSS `zoom` on :root in ui.html, so the window grows with the UI.
const UI_SCALE = 1.15;
export const WIDTH = Math.round(360 * UI_SCALE);
// The window follows the content height, within these bounds (content scrolls beyond the max).
export const MIN_HEIGHT = 120;
export const MAX_HEIGHT = 600;
export const INITIAL_HEIGHT = 260;
/** The window opens hidden and shows with the UI's first height; at the latest after this many ms (then at INITIAL_HEIGHT). */
export const WINDOW_SHOW_FALLBACK = 1000;

/**
 * Figma keeps a plugin window, title bar included, between the top of the canvas and above its
 * toolbar at the bottom; it squeezes a window that doesn't fit, and moves it to its default place
 * once it can't fit at all. So the window is never taller than that room, less ROOM_MARGIN below.
 * Measured (UI3): window space positions are the title bar's top, and the content gets 88 px less
 * than the room (title bar and toolbar together).
 */
const TITLE_BAR = 40;
const TOOLBAR = 48;
const ROOM_MARGIN = 8;

/** The canvas in window space: its top, and its bottom less the toolbar, title bar and ROOM_MARGIN (the lowest top for a window of no height). */
function room(): { top: number; lowestTop: number } {
  const { windowSpace, canvasSpace } = figma.ui.getPosition();
  const { bounds, zoom } = figma.viewport;
  const top = windowSpace.y - (canvasSpace.y - bounds.y) * zoom;
  return { top, lowestTop: top + bounds.height * zoom - TOOLBAR - TITLE_BAR - ROOM_MARGIN };
}

/** Right-center: the window's distance from the right edge of the Figma window, in Figma's interface pixels. */
const RIGHT_OFFSET = 20;

/** The Figma window as the UI measures it: screen pixels, and the pixel ratio for the Interface scale. */
export interface FigmaWindow {
  width: number;
  height: number;
  pixelRatio?: number;
  /** The system's "reduce motion" setting: then the window jumps instead of gliding. */
  reduceMotion?: boolean;
}

let figmaWindow: FigmaWindow | undefined;
/** Where the plugin keeps the window (see the top of this file); null once the user moved it. */
let placement: 'center' | 'right' | null = 'center';
/** The window's height, as last resized. */
let windowHeight = INITIAL_HEIGHT;
/** The latest move: a newer one stops an older glide (see glideTo); 0 while none is under way. */
let lastMove = 0;
let moving = 0;
let resizeTimer: ReturnType<typeof setTimeout> | undefined;
/** Where the plugin put the window last (window space), to tell whether the user moved it since. */
let placedAt: Vector | undefined;
let debug = false;

/** Logs each placement to the console (DEBUG_WINDOW_POSITION in code.ts). */
export function debugWindowPosition(on: boolean) {
  debug = on;
}

function log(step: string, extra: Record<string, unknown> = {}) {
  if (!debug) return;
  let position: unknown;
  try {
    position = figma.ui.getPosition();
  } catch (error) {
    position = String(error);
  }
  console.log(`[window position] ${step}`, JSON.stringify({ ...extra, position, zoom: figma.viewport.zoom, viewport: figma.viewport.bounds }));
}

/** Center (see the top of this file), for figma.showUI: its top-left corner in canvas coordinates (screen pixels are divided by the zoom). */
export function centerPosition(): Vector {
  const { center, bounds, zoom } = figma.viewport;
  return {
    x: Math.round(center.x - WIDTH / 2 / zoom),
    y: Math.round(Math.max(bounds.y, center.y - INITIAL_HEIGHT / 2 / zoom)),
  };
}

/**
 * A pause between height changes longer than this starts a new resize (the UI animates the
 * height every frame): only then is it checked whether the user moved the window, as
 * mid-resize Figma may report the window's position a frame late.
 */
const RESIZE_GAP = 250;
let lastResize = 0;

/**
 * Right after figma.ui.resize, in the same step: moves the window so it stays at its
 * placement for the new height (see the top of this file). Called for every frame of the
 * UI's height animation, so resizing and staying centered are one movement. Not while a
 * glide is under way (it lands for the current height), nor once the user moved it.
 * `now`: the first height, before the window shows. Never throws.
 */
export function windowResized(height: number, { now = false } = {}) {
  if (debug && (now || Date.now() - lastResize > RESIZE_GAP))
    log('height change starts', { height, max: maxWindowHeight(), placement, figmaMoving });
  windowHeight = height;
  const startsResize = Date.now() - lastResize > RESIZE_GAP;
  lastResize = Date.now();
  if (resizeTimer !== undefined) clearTimeout(resizeTimer);
  try {
    // While the Figma window changes and until the window is back at its placement, Figma's
    // moves aren't the user's, and backToPlacement follows the new height.
    if (!placement || moving || figmaMoving) return;
    if (!now && startsResize && movedByUser()) {
      placement = null;
      return log('stays put: moved by the user', { placedAt });
    }
    const target = placementTarget();
    if (target) moveInWindowSpace(target);
    if (now) placedAt = figma.ui.getPosition().windowSpace;
    // Where it landed, once the resize is over (to notice the user moving it later).
    else resizeTimer = setTimeout(() => (placedAt = figma.ui.getPosition().windowSpace), RESIZE_GAP);
  } catch (error) {
    console.warn("Couldn't place the plugin window", error);
  }
}

/**
 * The Figma window changed size or place (the UI watches it, and reports it once it stopped
 * changing). After a size change, once the canvas settles too (see canvasSettled), the window
 * glides to its placement in it, once; a changed position is Figma's doing, not the user's.
 * Meanwhile Figma keeps showing the plugin window at the same distance from the Figma
 * window's center, but keeps reporting it at the same distance from its top left (until the
 * window is moved): so it shows half the Figma window's growth further. The glide starts
 * from where it shows (shownAt), so it doesn't first jump to the reported position.
 */
export function figmaWindowResized(size: FigmaWindow) {
  const before = figmaWindow;
  figmaWindow = { ...figmaWindow, ...size };
  log('Figma window changed (reported by the UI)', { before, figmaWindow, placement, placedAt, windowHeight, max: maxWindowHeight() });
  if (before && before.width === size.width && before.height === size.height) return void (figmaMoving = false);
  if (!placement) return void (figmaMoving = false);
  if (resizeTimer !== undefined) clearTimeout(resizeTimer);
  const id = ++figmaResize;
  void canvasSettled().then(() => {
    log(id === figmaResize ? 'canvas settled' : 'canvas settled (superseded)', { target: placementTarget() });
    if (id !== figmaResize) return;
    fitInRoom();
    void backToPlacement({ movedByFigma: true }).finally(() => {
      if (id === figmaResize) figmaMoving = false;
    });
  });
}

/**
 * The Figma window started changing size (the UI reports it right away, before the size settles):
 * no moves until it settles. A move meanwhile (e.g. after a pause halfway through maximizing)
 * would record the wrong size in sizeWhenMoved, and the next glide would start far off.
 */
export function figmaWindowChanging() {
  figmaMoving = true;
  ++figmaResize; // a resize still waiting for the canvas doesn't move the window
  if (moving) ++lastMove; // stops a glide under way
  log('Figma window changing: holding still');
}

/** From the Figma window starting to change until the window is back at its placement (see windowResized). */
let figmaMoving = false;

/** The latest Figma window resize: an earlier one still waiting for the canvas doesn't move the window. */
let figmaResize = 0;
/**
 * The Figma window's size when the plugin last moved its window, in Figma's interface pixels
 * (so moving to a screen with another pixel ratio isn't taken as a resize): Figma then shows it
 * where it reports it. After the Figma window changed size since, it shows elsewhere (see
 * figmaWindowResized).
 */
let sizeWhenMoved: { width: number; height: number } | undefined;

/** The Figma window's size in Figma's interface pixels. */
function figmaWindowSize(size: FigmaWindow) {
  const scale = interfaceScale(size.pixelRatio);
  return { width: size.width / scale, height: size.height / scale };
}

/** After a Figma window resize, a window this close to its placement (interface pixels) jumps there: a glide that short only looks like a wobble. */
const STAY_WITHIN = 16;

/** Where the window shows, in window space: where Figma reports it, plus half the Figma window's growth since the plugin last moved it. */
function shownAt(size: FigmaWindow | undefined = figmaWindow): Vector {
  const reported = figma.ui.getPosition().windowSpace;
  if (!size || !sizeWhenMoved) return reported;
  const now = figmaWindowSize(size);
  return {
    x: reported.x + (now.width - sizeWhenMoved.width) / 2,
    y: reported.y + (now.height - sizeWhenMoved.height) / 2,
  };
}

/**
 * Waits until Figma's canvas stops changing (its size and place, e.g. while maximizing or
 * going full screen, panels and canvas settle after the window): unchanged for
 * CANVAS_SETTLE, checked every CANVAS_CHECK, at most CANVAS_WAIT_MAX.
 */
async function canvasSettled() {
  const CANVAS_CHECK = 50;
  const CANVAS_SETTLE = 200;
  const CANVAS_WAIT_MAX = 2000;
  const canvas = () => {
    try {
      const { bounds, zoom } = figma.viewport;
      const { windowSpace, canvasSpace } = figma.ui.getPosition();
      // Where the canvas is in the Figma window, and how big.
      return JSON.stringify([windowSpace.x - (canvasSpace.x - bounds.x) * zoom, windowSpace.y - (canvasSpace.y - bounds.y) * zoom, bounds.width * zoom, bounds.height * zoom].map(Math.round));
    } catch {
      return '';
    }
  };
  const start = Date.now();
  let last = canvas();
  let since = start;
  while (Date.now() - start < CANVAS_WAIT_MAX) {
    await sleep(CANVAS_CHECK);
    const now = canvas();
    if (now !== last) {
      log('canvas still changing', { canvas: now });
      last = now;
      since = Date.now();
    } else if (Date.now() - since >= CANVAS_SETTLE) return;
  }
}

/**
 * Glides the window back to its placement for its current height.
 * - After the Figma window changed size (movedByFigma): from where it shows (see
 *   figmaWindowResized). Stops any glide under way.
 * - Otherwise unless the user moved it. Not used for height changes, which move the window in
 *   the same step (windowResized); kept for other moves.
 */
async function backToPlacement({ movedByFigma = false } = {}) {
  try {
    if (!placement) return;
    if (!movedByFigma && movedByUser()) {
      placement = null;
      return log('stays put: moved by the user', { placedAt });
    }
    const target = placementTarget();
    if (!target) return;
    const from = movedByFigma ? shownAt() : undefined;
    if (movedByFigma) log('glide start (where it shows)', { from, sizeWhenMoved, target });
    if (from && Math.abs(target.x - from.x) <= STAY_WITHIN && Math.abs(target.y - from.y) <= STAY_WITHIN) {
      // Close enough to only jump there (unnoticeable), not glide. Still moved: where it shows is
      // an estimate, and Figma may have moved or squeezed it meanwhile (then this fixes it).
      ++lastMove;
      moveInWindowSpace(target);
      placedAt = figma.ui.getPosition().windowSpace;
      return log('jumped: close enough to its placement', { from, target });
    }
    // Followed every frame: the height may change meanwhile (the UI fitting into the new room).
    if (!(await glideTo(() => placementTarget() ?? target, { from }))) return;
    placedAt = figma.ui.getPosition().windowSpace;
    log(`back to ${placement}${movedByFigma ? ' (Figma window resized)' : ''}`, { target });
  } catch (error) {
    console.warn("Couldn't move the plugin window", error);
  }
}

/** The tallest the window may be (see ROOM_MARGIN), between MIN_HEIGHT and MAX_HEIGHT. */
export function maxWindowHeight(): number {
  try {
    const { top, lowestTop } = room();
    return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, Math.floor(lowestTop - top)));
  } catch {
    return MAX_HEIGHT;
  }
}

/**
 * After the Figma window changed size: tells the UI how tall the window may now be (it then
 * fits its content within that, growing again in a bigger Figma window), and shrinks a window
 * that no longer fits right away, so it's placed at a height Figma accepts.
 */
function fitInRoom() {
  const max = maxWindowHeight();
  if (windowHeight > max) {
    figma.ui.resize(WIDTH, max);
    windowHeight = max;
    log('shrunk to fit', { max });
  }
  figma.ui.postMessage({ type: 'window-max', max, height: windowHeight });
}

/** The window's top left at its placement for its current height, in window space; null when unknown. */
function placementTarget(): Vector | null {
  if (placement === 'right') {
    const scale = interfaceScale(figmaWindow?.pixelRatio);
    const width = (figmaWindow?.width ?? 0) / scale;
    const height = (figmaWindow?.height ?? 0) / scale;
    if (width <= WIDTH || height <= 0) return null;
    const { top, lowestTop } = room();
    return { x: width - WIDTH - RIGHT_OFFSET, y: Math.max(top, Math.min((height - windowHeight) / 2, lowestTop - windowHeight)) };
  }
  if (placement === 'center') {
    // The canvas in window space, from where the window is in both spaces.
    const { windowSpace, canvasSpace } = figma.ui.getPosition();
    const { bounds, zoom } = figma.viewport;
    const canvasLeft = windowSpace.x - (canvasSpace.x - bounds.x) * zoom;
    const canvasTop = windowSpace.y - (canvasSpace.y - bounds.y) * zoom;
    // Centered, title bar included, between the canvas's top and the toolbar; when there's no
    // room for margins, at the canvas's top, keeping ROOM_MARGIN above the toolbar.
    const { lowestTop } = room();
    const centered = canvasTop + (bounds.height * zoom - TOOLBAR - TITLE_BAR - windowHeight) / 2;
    return {
      x: canvasLeft + (bounds.width * zoom - WIDTH) / 2,
      y: Math.max(canvasTop, Math.min(centered, lowestTop - windowHeight)),
    };
  }
  return null;
}

/** Right after figma.showUI: remembers where the window opened, to notice when the user moves it. */
export function rememberLaunchPosition() {
  try {
    placedAt = figma.ui.getPosition().windowSpace;
    log('opened center');
  } catch (error) {
    console.warn("Couldn't read the plugin window's position", error);
  }
}


/** The Figma window's size, as the UI reports it once loaded. */
export function rememberFigmaWindow(size: FigmaWindow | undefined) {
  figmaWindow = size;
  if (size) sizeWhenMoved = figmaWindowSize(size);
}

/** How long the window glides to its placement, in ms, and how often it's moved meanwhile (about every screen frame). */
const GLIDE_DURATION = 220; // the same as the UI's --motion-page
const FRAME = 16;

/** Waits before (and between) moves, and how often the move is checked and corrected (see moveToRightCenter). */
const SETTLE_TIME = 50;
const MOVE_TRIES = 3;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Whether the user moved the window since the plugin last placed it (then it stays where it is). */
function movedByUser(): boolean {
  const now = figma.ui.getPosition().windowSpace;
  return !placedAt || Math.abs(now.x - placedAt.x) > 1 || Math.abs(now.y - placedAt.y) > 1;
}

/**
 * How much of the canvas's right side the window will cover once at right-center, in
 * Figma's interface pixels, so Create's zoom can keep the result clear of it. 0 when it
 * won't move there (moved by the user, Figma window size unknown). The window partly sits
 * over the right panel; the plugin only knows the panels' total width (the Figma window
 * minus the canvas), so the right panel is taken as half of it, as in Figma's default layout.
 */
export function rightCenterCover(): number {
  try {
    if (movedByUser()) return 0;
    const width = (figmaWindow?.width ?? 0) / interfaceScale(figmaWindow?.pixelRatio);
    const { bounds, zoom } = figma.viewport;
    const canvas = bounds.width * zoom;
    if (width <= WIDTH || canvas <= 0) return 0;
    const rightPanel = Math.max(0, width - canvas) / 2;
    return Math.max(0, WIDTH + RIGHT_OFFSET - rightPanel);
  } catch {
    return 0;
  }
}

/**
 * Moves the window to right-center (see the top of this file), unless the user moved it
 * since the plugin last placed it, or the Figma window's size isn't known. Never throws.
 * Right after the viewport changes (Create's zoom), Figma's positions aren't all up to
 * date yet, so it waits a moment, glides there, and checks where the window landed,
 * correcting it with the then current positions (up to MOVE_TRIES times).
 */
export async function moveToRightCenter() {
  try {
    if (!placement || (!moving && movedByUser())) {
      placement = null;
      return log('right-center skipped: moved by the user', { placedAt });
    }
    placement = 'right';
    if (!placementTarget()) return log('right-center skipped: Figma window size unknown', { figmaWindow });
    fitInRoom(); // the room there is the Figma window's height, not the canvas's
    await sleep(SETTLE_TIME);
    const target = placementTarget();
    if (!target || !(await glideTo(target))) return;
    log('glided right-center', { figmaWindow, target });
    for (let tries = 1; tries <= MOVE_TRIES; tries++) {
      await sleep(SETTLE_TIME);
      const now = placementTarget();
      if (!now || moving) return; // a newer move took over
      const { windowSpace } = figma.ui.getPosition();
      if (Math.abs(windowSpace.x - now.x) <= 1 && Math.abs(windowSpace.y - now.y) <= 1) break;
      moveInWindowSpace(now);
      log(`corrected right-center (try ${tries})`, { target: now });
    }
    placedAt = figma.ui.getPosition().windowSpace;
  } catch (error) {
    console.warn("Couldn't move the plugin window", error);
  }
}

/**
 * Glides the window from where it is to `target` (window space), on the UI's motion curve
 * (--motion-ease in ui.html): Figma can't animate a plugin window, so it's moved a little
 * every FRAME. With "reduce motion" on, it jumps there. Stops when a newer move starts;
 * then false. `from`: where the window shows, if not where Figma reports it.
 */
async function glideTo(to: Vector | (() => Vector), { from: startAt }: { from?: Vector } = {}): Promise<boolean> {
  const id = ++lastMove;
  moving = id;
  const targetNow = typeof to === 'function' ? to : () => to;
  try {
    let target = targetNow();
    const from = startAt ?? figma.ui.getPosition().windowSpace;
    if (figmaWindow?.reduceMotion || (Math.abs(target.x - from.x) < 2 && Math.abs(target.y - from.y) < 2)) {
      moveInWindowSpace(target);
      return true;
    }
    const start = Date.now();
    for (;;) {
      if (lastMove !== id) return false;
      const progress = Math.min(1, (Date.now() - start) / GLIDE_DURATION);
      target = targetNow();
      const eased = ease(progress);
      const step = { x: from.x + (target.x - from.x) * eased, y: from.y + (target.y - from.y) * eased };
      moveInWindowSpace(step);
      log(`glide frame ${Math.round(progress * 100)}%`, { step });
      if (progress === 1) return true;
      await sleep(FRAME);
    }
  } finally {
    if (moving === id) moving = 0;
  }
}

/** The UI's --motion-ease, cubic-bezier(0.2, 0, 0, 1), like ui.html's cubicBezier: time progress → eased progress. */
function ease(x: number): number {
  const [x1, y1, x2, y2] = [0.2, 0, 0, 1];
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  let lo = 0;
  let hi = 1;
  let t = x;
  for (let i = 0; i < 24; i++) {
    const current = at(x1, x2, t);
    if (Math.abs(current - x) < 1e-4) break;
    if (current < x) lo = t;
    else hi = t;
    t = (lo + hi) / 2;
  }
  return at(y1, y2, t);
}

/** Moves the window to `target`, in window space (Figma's interface pixels from the Figma window's top left). */
function moveInWindowSpace(target: Vector) {
  // getPosition gives where it is now in both window and canvas space, so the move
  // in window space converts to canvas coordinates.
  const { zoom } = figma.viewport;
  const { windowSpace, canvasSpace } = figma.ui.getPosition();
  figma.ui.reposition(
    Math.round(canvasSpace.x + (target.x - windowSpace.x) / zoom),
    Math.round(canvasSpace.y + (target.y - windowSpace.y) / zoom),
  );
  if (figmaWindow) sizeWhenMoved = figmaWindowSize(figmaWindow);
}

// Figma's Interface scale (e.g. 110%): window space is in its scaled pixels, while the UI
// measures the Figma window in screen pixels. The plugin can't read the scale, only the
// pixel ratio, which is the screen's own (1 or 2 on a Mac, also 1.25, 1.5… on Windows)
// times the scale: 2.2 is a Retina screen at 110%. Of the ways to split it into a common
// screen ratio and a scale Figma offers, the scale closest to 100% wins (2 is taken as a
// Retina screen at 100%, not a plain one at 200%). A ratio that splits no way: 100%.
const SCREEN_RATIOS = [1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 3];
const INTERFACE_SCALES = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];

/** Figma's Interface scale from the pixel ratio (see above), e.g. 1.1. */
function interfaceScale(pixelRatio: number | undefined): number {
  if (!pixelRatio || !Number.isFinite(pixelRatio)) return 1;
  const scales = SCREEN_RATIOS.flatMap((ratio) =>
    INTERFACE_SCALES.filter((scale) => Math.abs(ratio * scale - pixelRatio) < 0.01),
  );
  return scales.sort((a, b) => Math.abs(Math.log(a)) - Math.abs(Math.log(b)))[0] ?? 1;
}

/**
 * DEBUG_WINDOW_POSITION: the measurements for the form's window debug box, in Figma's interface
 * pixels, with the Figma window's live size (also while it's still changing) and the content's
 * real height. Where the window shows is an estimate (see shownAt). Never throws.
 */
export function windowDebugInfo(live: FigmaWindow, contentHeight: number): [string, string][] {
  try {
    const r = (n: number) => String(Math.round(n));
    const size = figmaWindowSize(live);
    const { bounds, zoom } = figma.viewport;
    const { top } = room();
    const canvasHeight = bounds.height * zoom;
    const reported = figma.ui.getPosition().windowSpace;
    const shown = shownAt(live);
    const toolbarTop = top + canvasHeight - TOOLBAR;
    const target = placementTarget();
    const state = [placement ?? 'user-moved', figmaMoving && 'Figma resizing', moving && 'gliding'];
    return [
      ['Figma Window', `${r(size.width)}×${r(size.height)}`],
      ['Canvas', `y ${r(top)} · h ${r(canvasHeight)} · toolbarY ${r(toolbarTop)}`],
      ['Plugin Height', `${r(contentHeight)} · asked ${r(windowHeight)} · max ${r(maxWindowHeight())}`],
      ['Plugin Top', `${r(shown.y)} · reported ${r(reported.y)}`],
      ['Plugin Left', `${r(shown.x)} · reported ${r(reported.x)}`],
      ['Plugin Margin', `top ${r(shown.y - top)} · bottom ${r(toolbarTop - (shown.y + TITLE_BAR + contentHeight))}`],
      ['Target Position', target ? `${r(target.x)}, ${r(target.y)}` : '—'],
      ['State', state.filter(Boolean).join(' · ')],
    ];
  } catch (error) {
    return [['Error', String(error)]];
  }
}
