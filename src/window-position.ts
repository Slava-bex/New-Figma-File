// The plugin window's size and where it goes. Two placements:
// - center, on launch: centered on the visible canvas, both ways, as if it were
//   MAX_HEIGHT tall (so it stays put as it grows), never above the canvas's top edge.
// - right-center, once Create zooms to the thumbnail (moveToRightCenter), unless the
//   user moved the window since launch: RIGHT_OFFSET from the right edge of the Figma
//   window, centered vertically in it as if it were MAX_HEIGHT tall (so it stays put as
//   it grows), never above its top. The window glides there (see animateTo). Create's
//   zoom keeps the result clear of it (rightCenterCover).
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
    y: Math.round(Math.max(bounds.y, center.y - MAX_HEIGHT / 2 / zoom)),
  };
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
}

/** How long the window glides to right-center, in ms, and how often it's moved meanwhile (about every screen frame). */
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
    if (movedByUser()) return log('right-center skipped: moved by the user', { placedAt });
    const scale = interfaceScale(figmaWindow?.pixelRatio);
    const width = (figmaWindow?.width ?? 0) / scale;
    const height = (figmaWindow?.height ?? 0) / scale;
    if (width <= WIDTH || height <= 0) return log('right-center skipped: Figma window size unknown', { figmaWindow });
    const target = { x: width - WIDTH - RIGHT_OFFSET, y: Math.max(0, (height - MAX_HEIGHT) / 2) };
    await sleep(SETTLE_TIME);
    await animateTo(target);
    log('glided right-center', { figmaWindow, scale, target });
    for (let tries = 1; tries <= MOVE_TRIES; tries++) {
      await sleep(SETTLE_TIME);
      const { windowSpace } = figma.ui.getPosition();
      if (Math.abs(windowSpace.x - target.x) <= 1 && Math.abs(windowSpace.y - target.y) <= 1) break;
      moveInWindowSpace(target);
      log(`corrected right-center (try ${tries})`, { target });
    }
    placedAt = figma.ui.getPosition().windowSpace;
  } catch (error) {
    console.warn("Couldn't move the plugin window", error);
  }
}

/**
 * Glides the window from where it is to `target` (window space), on the UI's motion curve
 * (--motion-ease in ui.html): Figma can't animate a plugin window, so it's moved a little
 * every FRAME. With "reduce motion" on, it jumps there.
 */
async function animateTo(target: Vector) {
  const from = figma.ui.getPosition().windowSpace;
  if (figmaWindow?.reduceMotion || (Math.abs(target.x - from.x) < 2 && Math.abs(target.y - from.y) < 2)) {
    return moveInWindowSpace(target);
  }
  const start = Date.now();
  for (;;) {
    const progress = Math.min(1, (Date.now() - start) / GLIDE_DURATION);
    const eased = ease(progress);
    moveInWindowSpace({ x: from.x + (target.x - from.x) * eased, y: from.y + (target.y - from.y) * eased });
    if (progress === 1) return;
    await sleep(FRAME);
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
