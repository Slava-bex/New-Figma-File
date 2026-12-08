// The old cover's status on the new thumbnail (experimental, see index.ts): runs after
// Create. An old thumbnail's status badge whose state has a match in OLD_STATUSES sets
// the new thumbnail's status badge to it and shows it ("Show Status"). Only from the
// "OLD Thumbnail" sections; a new thumbnail that already shows a status keeps it.

import { findInstances, THUMBNAIL, variantValue, withComponentCache } from '../../library';
import { namesMatch } from '../../name-matching';
import { isOldThumbnailSection } from '../../thumbnail-page';
import { hasProperty, setProperties, variantOptions } from '../../create/helpers';
import { OLD_STATUS_BADGE, SHOW_STATUS, STATUS_BADGE } from './components';
import { thumbnailPageWithOldCover } from './old-cover-detection';
import { findByKeyOrName, isVisibleWithin } from './sources';

/** Old thumbnail states (matched loosely, see namesMatch) and the new thumbnail's status they become. */
const OLD_STATUSES: Record<string, string> = { Paused: 'On-Hold' };

/** fillStatusFromOldCover, remembering instances' components meanwhile (see withComponentCache). */
export const fillStatusFromOldCover: typeof fillStatus = (...args) => withComponentCache(() => fillStatus(...args));

/**
 * Sets the new thumbnail's status from the old cover's (see above). Returns what it
 * did, one line; nothing when there's nothing to do.
 */
async function fillStatus(): Promise<string[]> {
  const page = await thumbnailPageWithOldCover();
  if (!page) return [];
  await page.loadAsync();
  const oldSections = page.children.filter(isOldThumbnailSection);

  let oldState: string | undefined;
  let newStatus: string | undefined;
  for (const section of oldSections) {
    for (const badge of await findByKeyOrName(section, OLD_STATUS_BADGE)) {
      if (!isVisibleWithin(badge, section)) continue;
      const state = await variantValue(badge, 'State');
      const match = state && Object.keys(OLD_STATUSES).find((old) => namesMatch(old, state));
      if (match) {
        oldState = state;
        newStatus = OLD_STATUSES[match];
        break;
      }
    }
    if (newStatus) break;
  }
  if (!newStatus) return [];

  const thumbnails: InstanceNode[] = [];
  for (const node of page.children) if (!isOldThumbnailSection(node)) thumbnails.push(...(await findInstances(node, THUMBNAIL)));
  const [thumbnail] = thumbnails;
  if (!thumbnail || !hasProperty(thumbnail, SHOW_STATUS)) return [];
  const showKey = Object.keys(thumbnail.componentProperties).find((key) => key.endsWith(`#${SHOW_STATUS}`));
  if (showKey && thumbnail.componentProperties[showKey].value === true) return [];

  const [badge] = await findInstances(thumbnail, STATUS_BADGE);
  if (!badge) return [];
  const { fileStatus } = STATUS_BADGE.properties;
  const option = (await variantOptions(badge, fileStatus)).find((o) => namesMatch(o, newStatus));
  if (!option) return [`Couldn't set the thumbnail's status to ${newStatus}: the status badge has no such option`];

  await setProperties(thumbnail, { [SHOW_STATUS]: true });
  await setProperties(badge, { [fileStatus]: option });
  return [`Set the thumbnail's status to ${option} (was "${oldState}" on the old cover)`];
}
