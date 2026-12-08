// A backup in the file's version history, saved before the plugin changes the file.

import { DISPLAY_VERSION, PLUGIN_NAME } from './version';

/** What's about to change the file: decides the backup's title and description. */
export type BackupReason = 'create' | 'insertThumbnail' | 'cleanUp';

/** The backup's title and description in the version history, by what's about to change the file. */
const BACKUPS: Record<BackupReason, { title: string; description: string }> = {
  create: {
    title: 'Before file structure change',
    description: `Backup snapshot before '${PLUGIN_NAME} ${DISPLAY_VERSION}' plug-in has applied any changes to the pages`,
  },
  // FigJam: the plugin only inserts the thumbnail, the board's structure stays as it is.
  insertThumbnail: {
    title: 'Before inserting thumbnail',
    description: `Backup snapshot before '${PLUGIN_NAME} ${DISPLAY_VERSION}' plug-in has inserted the thumbnail`,
  },
  cleanUp: {
    title: 'Before clean-up',
    description: `Backup snapshot before '${PLUGIN_NAME} ${DISPLAY_VERSION}' plug-in has applied any changes to the pages`,
  },
};

/**
 * Saves a named version to the file's version history, so the user can go back
 * to the file as it was. Skipped for an empty file (a single empty page): there's
 * nothing to lose. Returns whether a version was saved. If saving fails, it throws,
 * so the caller can stop before changing anything.
 */
export async function saveBackupVersion(reason: BackupReason): Promise<boolean> {
  const pages = figma.root.children;
  if (pages.length === 1) {
    await pages[0].loadAsync();
    if (pages[0].children.length === 0) return false;
  }
  try {
    const { title, description } = BACKUPS[reason];
    await figma.saveVersionHistoryAsync(title, description);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Couldn't save a backup to the version history. No changes applied: ${reason}`);
  }
  return true;
}
