// Placeholders in template texts (file name, page and layer names), named after
// the form's fields: [Product], and the name field by its label in that
// template, e.g. [Title], [Project name] or [Feature name].

import { nameContains } from './name-matching';
import type { TemplateDef } from './templates';
import type { NewFileData } from './types';

const PLACEHOLDER = /\[([^\]]+)\]/g;
const key = (label: string) => label.trim().toLowerCase();

/** The placeholders a template can use, e.g. ["[Project name]", "[Product]"]. */
export const placeholdersOf = (template: Pick<TemplateDef, 'thumbnailTitleLabel'>) => [
  `[${template.thumbnailTitleLabel}]`,
  '[Product]',
];

function values(template: TemplateDef, data: NewFileData) {
  const products = data.products ?? [];
  return new Map([
    [key(template.thumbnailTitleLabel), data.name],
    // Only a single product goes into names; with several, it's left out.
    ['product', products.length === 1 ? products[0] : ''],
  ]);
}

/** Replaces the placeholders in `text`; anything else in brackets stays as it is. */
export function interpolate(text: string, template: TemplateDef, data: NewFileData) {
  const known = values(template, data);
  return text.replace(PLACEHOLDER, (match, label: string) => known.get(key(label)) ?? match);
}

/** Whether `text` uses the template's name placeholder, e.g. [Project name]. */
export function usesNamePlaceholder(text: string, template: TemplateDef) {
  return [...text.matchAll(PLACEHOLDER)].some((m) => key(m[1]) === key(template.thumbnailTitleLabel));
}

/** Bracketed parts of `text` that aren't placeholders of the template, e.g. a typo like [Prodcut]. */
export function unknownPlaceholders(text: string, template: Pick<TemplateDef, 'thumbnailTitleLabel'>) {
  const known = placeholdersOf(template).map((p) => key(p.slice(1, -1)));
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[0]).filter((p) => !known.includes(key(p.slice(1, -1))));
}

// Separators left dangling by an empty placeholder, e.g. " - Deposit invoices" without a product.
const SEPARATOR = '[-–—|·/:]';
const EDGES = new RegExp(`^(?:\\s|${SEPARATOR})+|(?:\\s|${SEPARATOR})+$`, 'g');
const REPEATED = new RegExp(`\\s*(${SEPARATOR})(?:\\s*${SEPARATOR})+\\s*`, 'g');

/** Fills the placeholders and removes the separators an empty one leaves behind. */
const fillAndTidy = (text: string, template: TemplateDef, data: NewFileData) =>
  interpolate(text, template, data).replace(REPEATED, ' $1 ').replace(EDGES, '');

/**
 * The suggested file name: the template's fileName with placeholders filled and empty
 * parts removed. A product the name already contains is left out, so "Contractor
 * Portal - Hosts" gives "Contractor Portal - Hosts", not "Contractor Portal -
 * Contractor Portal - Hosts" (see nameContains).
 */
export function fileNameFor(template: TemplateDef, data: NewFileData) {
  const pattern = template.fileName || `[${template.thumbnailTitleLabel}]`;
  const [product] = data.products ?? [];
  const named = data.products?.length === 1 && nameContains(data.name, product) ? { ...data, products: [] } : data;
  return fillAndTidy(pattern, template, named).replace(/\s+/g, ' ') || data.name;
}

const HAS_PLACEHOLDER = /\[[^\]]+\]/;

/**
 * A page or layer name with its placeholders filled, e.g. "🚧  CONCEPT: [Project name]".
 * Names without placeholders stay exactly as they are (so dividers like "---" are
 * kept); with them, an empty placeholder's separator is removed. Spacing, like the
 * double space after an emoji, is kept.
 */
export function nameFor(text: string, template: TemplateDef, data: NewFileData) {
  if (!HAS_PLACEHOLDER.test(text)) return text;
  return fillAndTidy(text, template, data) || interpolate(text, template, data);
}
