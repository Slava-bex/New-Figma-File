// The "Website (TEMP)" template: Blank, with Product, under its own id, first in the
// list. Only added with EXPERIMENTAL_WEBSITE_CLEANUP (code.ts).

import { TEMPLATES } from '../../templates';
import type { FileType } from '../../types';

export const WEBSITE_ID = 'website-cleanup';
const BASED_ON = 'blank';

/** Adds the template (once), if Blank is there to base it on. */
export function addWebsiteTemplate() {
  if (TEMPLATES.some((template) => template.id === WEBSITE_ID)) return;
  const blank = TEMPLATES.find((template) => template.id === BASED_ON);
  if (!blank) {
    console.warn(`Couldn't add the Website (TEMP) template: there's no "${BASED_ON}" template to base it on`);
    return;
  }
  TEMPLATES.unshift({
    ...blank,
    id: WEBSITE_ID,
    templateName: 'Website (TEMP)',
    templateFormHeading: 'Website (TEMP)',
    order: -1,
    fields: [...new Set([...blank.fields, 'products' as const])],
    requiredFields: [],
    // Shown only if websiteFileName isn't used (see code.ts).
    fileName: 'BEX Website - [Title]',
  });
}

/** Whether `fileType` is the Website (TEMP) template (and it was added). */
export const isWebsiteCleanup = (fileType: FileType) =>
  fileType === WEBSITE_ID && TEMPLATES.some((template) => template.id === WEBSITE_ID);

/** The template's id for the UI, or null when it wasn't added. */
export const websiteCleanupId = () => (isWebsiteCleanup(WEBSITE_ID) ? WEBSITE_ID : null);
