// Temporary, throw-away: the "Website (TEMP)" template, to restructure and standardise the
// old bookingexperts.com website design files (EXPERIMENTAL_WEBSITE_CLEANUP in code.ts).
// Turned off (the flag is false, so the template isn't listed and none of this runs); kept
// for now as a reference for other features, ready to be removed as described below.
// Blank, plus:
// - Pre-fill (websiteValues): the old title as "First / Last" (one or two levels; a
//   whole-site file's "BEX website — Livegang" as "BEX Website - Livegang"), the
//   page's address on bookingexperts.com as description (only for pages the site has, see
//   site-pages.ts; bookingexperts.com for a whole-site file), always the product bookingexperts.com, and as contributors the old
//   cover's people, or else #team-product-marketing.
// - Suggested file name: "BEX Website - Last" (websiteFileName).
// - Page rules on top of the clean-up (pages.ts), which always runs after Create for this
//   template, and the Clean up box's Check above its Create button (run right after
//   pre-fill). The Design decisions page goes with the thumbnail page (before the first
//   divider); the Local components page, then the Archive page, go last, each behind a divider.
// - After Create (websiteAfterCreate): DEPRECATED in the old title sets the thumbnail's
//   status to Deprecated ("Paused" → On-Hold comes from the pre-fill's old status), and the
//   done page says which page of the site the description points to (⚠️ for none).
//
// It builds on pre-fill (src/prefill, permanent) and the
// clean-up (TEMPORARY: clean-up-button, TEMPORARY: old-file-leftovers): remove this first,
// or together with them.
//
// To remove this: delete this folder, and in code.ts, ui.html, src/create/clean-up.ts and
// TESTING.md (search for "TEMPORARY: website-cleanup") delete each block from its "(start)"
// to its "(end)" marker line, and each other marked line. Then run `npm run build`.

import { findInstances, THUMBNAIL } from '../../library';
import { hasProperty, setProperties, variantOptions } from '../../create/helpers';
import { namesMatch } from '../../name-matching';
import { isOldThumbnailSection, thumbnailPages } from '../../thumbnail-page';
import type { NewFileData } from '../../types';
import { SHOW_STATUS, STATUS_BADGE } from '../../prefill/components';
import { splitNames } from '../../prefill/match-people';
import { thumbnailPageWithOldCover } from '../../prefill/old-cover-detection';
import { readOldCoverValues, type OldCoverValues } from '../../prefill/old-cover-values';
import { urlFor, websiteTitle } from './site-pages';

export { addWebsiteTemplate, isWebsiteCleanup, websiteCleanupId } from './template';
export { sidePagesLast, websitePageCleanup, websitePromotion, websiteSkipMainPage } from './pages';

const PRODUCT = 'bookingexperts.com';
const TEAM = '#team-product-marketing';
/** Contributors that aren't people: no one in particular. */
const NOT_PEOPLE = ['everyone', 'everybody', 'iedereen', 'all', 'alle', 'allemaal', 'team', 'none', 'nobody', 'tbd'];
/** Older covers' unfilled default contributors. */
const DEFAULT_CONTRIBUTORS = 'tommustafa';

const key = (text: string) => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

/**
 * The old cover's people ("Tom, Mustafa" typed in on purpose), or else #team-product-marketing:
 * for channels ("#team-product-design"), "Everyone", nothing, or the unfilled default.
 */
function websiteContributors(old: string | undefined): string {
  if (!old || key(old) === DEFAULT_CONTRIBUTORS) return TEAM;
  const people = splitNames(old).filter((name) => !name.startsWith('#') && !NOT_PEOPLE.includes(key(name)));
  return people.length ? people.join(', ') : TEAM;
}

/**
 * The values the Website (TEMP) form is pre-filled with, from the old cover's (or, without
 * a title there, the file's name). Every field is set, so none of the regular pre-fill's
 * values is used for it: no title or description when there's none to give.
 */
export function websiteValues(values: OldCoverValues) {
  const old = websiteTitle(values.name ?? values.fileName ?? '');
  const { parts } = old;
  // A whole-site file ("BEX website — Livegang" on the cover): "BEX Website - Livegang".
  // Not from the file's name, which starts with "BEX Website" for every website file.
  const wholeSite = !!values.name && old.bexWebsite && parts.length === 1;
  const title = wholeSite ? `${WHOLE_SITE} ${parts[0]}` : old.title;
  return {
    name: title.length >= 3 && title.length <= 80 ? title : undefined,
    // A whole-site file: its language's address (bookingexperts.com/de), or else the site's.
    description: urlFor(parts) ?? (wholeSite ? PRODUCT : undefined),
    contributors: websiteContributors(values.contributors),
    products: [PRODUCT],
  };
}

const WHOLE_SITE = 'BEX Website -';

/**
 * The suggested file name: "BEX Website - " and the title's last level ("BEX Website - Blog"
 * for "Resources / Blog"); a whole-site file's title ("BEX Website - Livegang") as it is.
 */
export function websiteFileName(title: string): string {
  if (title.startsWith(`${WHOLE_SITE} `)) return title;
  const last = title.split(' / ').pop()?.trim();
  return last ? `BEX Website - ${last}` : 'BEX Website';
}

/**
 * After Create: the done page's line about the description (the site's page, or ⚠️ when
 * there's none), and the Deprecated status when the old title says DEPRECATED.
 */
export async function websiteAfterCreate(data: NewFileData): Promise<string[]> {
  const description = data.description?.trim() ?? '';
  const lines = [
    /^bookingexperts\.com\b/i.test(description)
      ? `Website: ${description}`
      : `Website: no page found on bookingexperts.com for '${data.name}' ⚠️`,
  ];
  const old = await readOldCoverValues().catch((): OldCoverValues => ({}));
  if (websiteTitle(old.name ?? old.fileName ?? '').deprecated) lines.push(...(await setStatus('Deprecated', 'DEPRECATED in the old title')));
  return lines;
}

/** Shows the new thumbnail's status, set to `status`. Returns what it did, one line. */
async function setStatus(status: string, why: string): Promise<string[]> {
  const page = (await thumbnailPageWithOldCover()) ?? thumbnailPages()[0];
  if (!page) return [];
  await page.loadAsync();
  const thumbnails: InstanceNode[] = [];
  for (const node of page.children) if (!isOldThumbnailSection(node)) thumbnails.push(...(await findInstances(node, THUMBNAIL)));
  const [thumbnail] = thumbnails;
  const [badge] = thumbnail && hasProperty(thumbnail, SHOW_STATUS) ? await findInstances(thumbnail, STATUS_BADGE) : [];
  if (!badge) return [`Couldn't set the thumbnail's status to ${status}: it has no status`];
  const { fileStatus } = STATUS_BADGE.properties;
  const option = (await variantOptions(badge, fileStatus)).find((o) => namesMatch(o, status));
  if (!option) return [`Couldn't set the thumbnail's status to ${status}: the status badge has no such option`];
  await setProperties(thumbnail, { [SHOW_STATUS]: true });
  await setProperties(badge, { [fileStatus]: option });
  return [`Set the thumbnail's status to ${option} (${why})`];
}
