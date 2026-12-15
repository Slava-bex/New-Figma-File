// "Dark background" (the switch at the bottom of the form, Figma templates only): the background
// of every template page, on every Create (not dividers, nor pages with content Create didn't
// place, see setBackground in src/create/index.ts), whatever the template's own color, also
// for pages the template gives none. Remembered per user
// on Create. Until then, it starts as the template suggests: on when its main design page's
// background is closer to black than white.

import type { TemplateDef } from './templates';

export const LIGHT_BACKGROUND = '#ECECEC';
export const DARK_BACKGROUND = '#1E1E1E';

const DARK_MODE_KEY = 'darkMode';

/** Whether the form shows the switch for the template: Figma templates (FigJam pages have no background). */
export const hasDarkMode = (template: TemplateDef) => (template.editor ?? 'figma') === 'figma';

/** A page's background: the chosen mode's, or (without the switch, e.g. FigJam) the template's own. */
export const pageBackground = (templateBackground: string | undefined, dark: boolean | undefined) =>
  dark === undefined ? templateBackground : dark ? DARK_BACKGROUND : LIGHT_BACKGROUND;

/** The remembered choice, or null before the first Create with the switch. */
export async function loadDarkMode(): Promise<boolean | null> {
  try {
    const stored = await figma.clientStorage.getAsync(DARK_MODE_KEY);
    return typeof stored === 'boolean' ? stored : null;
  } catch {
    return null;
  }
}

export async function saveDarkMode(on: boolean): Promise<void> {
  try {
    await figma.clientStorage.setAsync(DARK_MODE_KEY, on);
  } catch (error) {
    console.warn("Couldn't remember dark mode", error);
  }
}

/**
 * The template's suggestion: whether its main design page's background (in its JSON) is
 * closer to black than white. False without a main design page or a background there.
 */
export function darkByDefault(template: TemplateDef): boolean {
  const background = template.pages.find((page) => page.name === template.mainDesignPage)?.background;
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(background ?? '');
  if (!hex) return false;
  const [r, g, b] = hex.slice(1).map((part) => parseInt(part, 16));
  return (r + g + b) / 3 < 128;
}
