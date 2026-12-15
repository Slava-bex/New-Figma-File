// bookingexperts.com's pages (English, from its menu and sitemap, December 2026), with
// the names the old website files use for them, and how an old title becomes the new
// thumbnail's title and description.

/** A page of the site: its path, and the names that mean it (matched loosely, see key). */
interface SitePage {
  path: string;
  names: string[];
}

const SITE = 'bookingexperts.com';

const PAGES: SitePage[] = [
  { path: '', names: ['Homepage', 'Home', 'Startpagina'] },
  { path: '/pricing', names: ['Pricing', 'Prijzen'] },
  { path: '/contact-sales', names: ['Contact sales'] },
  { path: '/request-demo', names: ['Request demo', 'Request a demo', 'Demo aanvragen'] },
  { path: '/contact', names: ['Contact'] },
  { path: '/about-us', names: ['About us', 'Over ons'] },
  { path: '/our-story', names: ['Our story'] },
  { path: '/reviews', names: ['Reviews', 'Ervaringen'] },
  { path: '/blogs', names: ['Blog', 'Blogs'] },
  { path: '/customer-success', names: ['Customer success', 'Customer success team'] },
  { path: '/bex-partnerships', names: ['Partners', 'Partnerships'] },
  { path: '/booking-experts-events', names: ['Events'] },
  { path: '/trust-center', names: ['Trust center'] },
  { path: '/data-security', names: ['Data security'] },
  { path: '/privacy-policy', names: ['Privacy policy'] },
  { path: '/cookie-policy', names: ['Cookie policy'] },
  { path: '/bex-educate-pro', names: ['BEX Educate Pro', 'Educate Pro'] },
  { path: '/bex-educate-nextgen', names: ['BEX Educate NextGen', 'Educate NextGen'] },
  // Platform: PMS
  { path: '/reservation-system', names: ['Platform - PMS', 'PMS', 'BEX PMS', 'Property management', 'Reservation system'] },
  { path: '/channel-management', names: ['Channel management'] },
  { path: '/booking-engine', names: ['Booking engine'] },
  { path: '/app-store', names: ['App Store', 'App Store explanatory', 'BEX App Store'] },
  { path: '/app-store/developers', names: ['App Store - For developers', 'For developers', 'Developers'] },
  { path: '/business-inteligence', names: ['Business intelligence'] },
  { path: '/owner-portal', names: ['Owner management', 'Owner portal'] },
  { path: '/website-integration', names: ['Website integration'] },
  { path: '/kiosk', names: ['Kiosk', 'BEX Kiosk'] },
  // Platform: CMS
  { path: '/bex-cms', names: ['CMS', 'BEX CMS', 'Booking website', 'CMS - Rental'] },
  { path: '/bex-cms/real-estate', names: ['CMS - Real estate', 'Real estate website'] },
  { path: '/linguist', names: ['Linguist', 'BEX Linguist'] },
  { path: '/bex-campaigns', names: ['Campaigns', 'BEX Campaigns'] },
  // Platform: Marketing
  { path: '/marketing', names: ['Marketing', 'Online marketing', 'Marketing - Rental'] },
  { path: '/marketing/real-estate', names: ['Marketing - Real estate', 'Lead generation marketing'] },
  { path: '/bex-bi', names: ['BEX BI'] },
  // Solutions by organization type
  { path: '/holiday-park-reservation-software', names: ['Holiday parks', 'For holiday parks', 'BEX voor vakantieparken', 'Vakantieparken'] },
  { path: '/reservation-system/hotels', names: ['Hotels'] },
  { path: '/resorts-reservation-software', names: ['Resorts'] },
  { path: '/camping-reservation-system', names: ['Campsites', 'Campings', 'Camping'] },
  { path: '/reservation-system/multiparks', names: ['Chains & groups', 'Groups', 'For groups', 'Multiparks', 'Multipark organizations'] },
  { path: '/reservation-system/rental-organisations', names: ['Rental organizations', 'Rental organisations'] },
  { path: '/reservation-system/real-estate-developers', names: ['Project developers', 'Real estate developers'] },
  // Solutions by role
  { path: '/bex-for-park-managers', names: ['Park manager', 'Park managers', 'BEX for park managers'] },
  { path: '/bex-for-marketing-managers', names: ['Marketing manager', 'Marketing managers', 'BEX for marketing managers'] },
  { path: '/bex-for-front-office', names: ['Front office', 'BEX for front office'] },
  { path: '/bex-for-it-managers', names: ['IT manager', 'IT managers', 'BEX for IT managers'] },
  { path: '/bex-for-finance-managers', names: ['Finance manager', 'Finance managers', 'BEX for finance managers'] },
  { path: '/bex-for-ceos', names: ['CEO', 'CEOs', 'BEX for CEOs'] },
  { path: '/bex-for-revenue-managers', names: ['Revenue manager', 'Revenue managers', 'BEX for revenue managers'] },
  { path: '/bex-for-real-estate-developers', names: ['Real estate developer', 'BEX for real estate developers'] },
  // Make the switch
  { path: '/make-the-switch', names: ['Make the switch'] },
  { path: '/make-the-switch/everyoffice', names: ['Make the switch - EveryOffice', 'EveryOffice'] },
  { path: '/make-the-switch/maxxton', names: ['Make the switch - Maxxton', 'Maxxton'] },
  { path: '/make-the-switch/recranet', names: ['Make the switch - Recranet', 'Recranet'] },
  { path: '/make-the-switch/reflex', names: ['Make the switch - Reflex', 'Reflex'] },
  { path: '/make-the-switch/roompot', names: ['Make the switch - Roompot', 'Roompot'] },
  { path: '/make-the-switch/the-alternative-to-stratech', names: ['Make the switch - Stratech', 'Stratech'] },
  { path: '/make-the-switch/tommy', names: ['Make the switch - Tommy', 'Make the switch - Tommy Booking Support', 'Tommy', 'Tommy Booking Support'] },
  { path: '/the-alternative-for-guesty', names: ['The alternative for Guesty', 'Alternative for Guesty'] },
  { path: '/the-alternative-for-lodgify', names: ['The alternative for Lodgify', 'Alternative for Lodgify'] },
  { path: '/the-alternative-for-elite-dynamics-booking-experts', names: ['The alternative for Elite Dynamics', 'Alternative for Elite Dynamics'] },
];

/** The site's languages, for whole-site files ("BEX website — German"): the name, in a few languages, and the path. */
const LANGUAGES: SitePage[] = [
  { path: '', names: ['English', 'Engels'] },
  { path: '/de', names: ['German', 'Deutsch', 'Duits'] },
  { path: '/nl', names: ['Dutch', 'Nederlands'] },
  { path: '/fr', names: ['French', 'Français', 'Frans'] },
  { path: '/da', names: ['Danish', 'Dansk', 'Deens'] },
  { path: '/es', names: ['Spanish', 'Español', 'Spaans'] },
];

/** A name to compare: letters and digits only, lowercase, accents dropped. */
const key = (text: string) => text.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();

const pagesNamed = (list: SitePage[], name: string) => list.filter((page) => page.names.some((n) => key(n) === key(name)));

/**
 * The page's address, as short as it gets ("bookingexperts.com/pricing"), for a title's
 * parts (["Platform", "PMS"]): all parts together, else the last part alone, else (one
 * part) a language. Only a name that means exactly one page counts; otherwise none.
 */
export function urlFor(parts: string[]): string | undefined {
  if (parts.length === 0) return undefined;
  const candidates = [parts.join(' '), parts[parts.length - 1]];
  for (const name of candidates) {
    const found = pagesNamed(PAGES, name);
    if (found.length === 1) return SITE + found[0].path;
  }
  const language = parts.length === 1 ? pagesNamed(LANGUAGES, parts[0]) : [];
  return language.length === 1 ? SITE + language[0].path : undefined;
}

// Separators between a title's levels: dashes, ">", "/", "|" (a hyphen only with spaces
// around it, so "Check-in" stays one word).
const SEPARATORS = /\s*[—–>/|]\s*|\s+-\s+/;

/**
 * An old title ("Platform — PMS", "BEX website — German", "Resources — Blog DEPRECATED")
 * as the new thumbnail's title: one or two levels, "First / Last" (middle levels left
 * out), each starting with a capital. Without "BEX website" in front and without the word
 * DEPRECATED (`deprecated` says whether it was there). `parts`: the levels kept.
 * `bexWebsite`: whether it started with "BEX website" (a whole-site file's title, e.g.
 * "BEX website — Livegang", when it comes from the cover).
 */
export function websiteTitle(oldTitle: string): { title: string; parts: string[]; deprecated: boolean; bexWebsite: boolean } {
  const deprecated = /\bdeprecated\b/i.test(oldTitle);
  const withoutDeprecated = oldTitle.replace(/[[(]\s*deprecated\s*[\])]/gi, ' ').replace(/\bdeprecated\b/gi, ' ');
  const bexWebsite = /^\s*bex\s+website\b/i.test(withoutDeprecated);
  const text = withoutDeprecated
    .replace(/^\s*bex\s+website\b/i, '')
    .replace(/^\s*website\s*(?=[—–>/|-])/i, '')
    .replace(/^[\s—–>/|-]+/, '');
  const levels = text
    .split(SEPARATORS)
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter((part) => /[\p{L}\p{N}]/u.test(part));
  const kept = levels.length > 2 ? [levels[0], levels[levels.length - 1]] : levels;
  const parts = kept.map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return { title: parts.join(' / '), parts, deprecated, bexWebsite };
}
