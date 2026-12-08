// What the plugin is busy with, for the UI's loading overlay, and stopping it.
// - "main": an operation the user started (Create, Clean up, Fill project info, Capture).
//   The overlay can ask to stop it: requestStop, after which the next progress() call
//   throws a StoppedError. A step that hangs never gets there; the UI then closes the
//   plugin (see 'close' in code.ts).
// - "prefill": reading the old cover to pre-fill the form; the user can dismiss its
//   overlay, it can't be stopped.

export type ProgressOperation = 'main' | 'prefill';

/** Thrown by progress() once the user asked to stop the main operation. */
export class StoppedError extends Error {
  constructor() {
    super('Stopped');
    this.name = 'StoppedError';
  }
}

let stopRequested = false;

/** A new main operation starts: an earlier stop request no longer counts. */
export function startOperation() {
  stopRequested = false;
}

/** The user asked to stop the main operation (it stops at its next progress() call). */
export function requestStop() {
  stopRequested = true;
}

/**
 * Shows `phase` in the UI's overlay, e.g. "Creating new structure" (also again with the
 * same phase, as a point where the main operation may stop). Throws a StoppedError when
 * the user asked to stop the main operation.
 */
export function progress(phase: string, operation: ProgressOperation = 'main') {
  if (operation === 'main' && stopRequested) throw new StoppedError();
  figma.ui.postMessage({ type: 'progress', operation, phase });
}

/** The operation is done: the overlay hides (unless the other operation still runs). */
export function progressDone(operation: ProgressOperation = 'main') {
  figma.ui.postMessage({ type: 'progress', operation, phase: null });
}
