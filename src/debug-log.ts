// Debug info for the developer console (what was done, and why something was skipped):
// only logged with DEBUG_TO_CONSOLE in code.ts. Problems still go to the console as
// warnings and errors, always.

let enabled = false;

/** Turns the console's debug info on or off (DEBUG_TO_CONSOLE in code.ts). */
export function enableDebugLog(on: boolean) {
  enabled = on;
}

/** Logs debug info to the console, only when enabled. */
export function debugLog(...args: unknown[]) {
  if (enabled) console.log(...args);
}
