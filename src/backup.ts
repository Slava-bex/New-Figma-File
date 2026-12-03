// A backup in the file's version history, saved before the plugin changes the file's pages.

import { DISPLAY_VERSION, PLUGIN_NAME } from './version';

/** The backup's title in the version history, by what's about to change the pages. */
export const BACKUP_TITLES = {
  create: 'Before file structure change',
  cleanUp: 'Before clean-up',
};

/**
 * Saves a named version to the file's version history, so the user can go back
 * to the file as it was. Skipped for an empty file (a single empty page): there's
 * nothing to lose. Returns whether a version was saved. If saving fails, it throws,
 * so the caller can stop before changing anything.
 */
export async function saveBackupVersion(title: string = BACKUP_TITLES.create): Promise<boolean> {
  const pages = figma.root.children;
  if (pages.length === 1) {
    await pages[0].loadAsync();
    if (pages[0].children.length === 0) return false;
  }
  try {
    await figma.saveVersionHistoryAsync(
      title,
      `Backup snapshot before '${PLUGIN_NAME} ${DISPLAY_VERSION}' plug-in has applied any changes to the pages`,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Couldn't save a backup to the version history. No changes applied: ${reason}`);
  }
  return true;
}
