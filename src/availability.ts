// Which form fields a template can actually fill, checked on the published library
// components when the plugin opens. Fields it can't fill are disabled in the form
// (with the reason as a tooltip) and left out on Create, instead of failing it:
// - description, contributors, data protection: the thumbnail's properties,
// - products: the product pill inside the thumbnail,
// - GitHub issue URL: a GitHub link in the template's own components (e.g. its cover).

import { hasGithubLink, missingThumbnailFields, withComponentCache, withLibraryTimeout } from './library';
import { fieldsOf, isComponent, templatesFor, type ContentItem, type TemplateEditor } from './templates';
import type { FileType, FormField } from './types';

/** unavailableFields, remembering instances' components meanwhile (see withComponentCache). */
export const unavailableFields: typeof findUnavailableFields = (...args) => withComponentCache(() => findUnavailableFields(...args));

/**
 * For each template of the editor, the fields it shows but can't fill. null when
 * the library's thumbnail can't be loaded at all (no access, offline): then nothing
 * can be created, and the form says so. All library components load at the same time,
 * each once (templates share components, e.g. covers).
 */
async function findUnavailableFields(editor: TemplateEditor): Promise<Record<FileType, FormField[]> | null> {
  const githubLinkIn = memoized(placesGithubLink);
  const templates = templatesFor(editor).map((template) => {
    const fields = fieldsOf(template);
    const keys = fields.includes('githubIssueUrl') ? componentKeys(template.pages.flatMap((p) => p.content ?? [])) : [];
    // Started now, alongside the thumbnail's check.
    const githubLink = Promise.all(keys.map(githubLinkIn)).then((found) => found.some(Boolean));
    return { template, fields, githubLink };
  });
  const thumbnailMissing = await missingThumbnailFields();
  if (thumbnailMissing === null) return null;
  const result: Record<FileType, FormField[]> = {};
  for (const { template, fields, githubLink } of templates) {
    const missing: FormField[] = fields.filter((field) => (thumbnailMissing as FormField[]).includes(field));
    if (fields.includes('githubIssueUrl') && !(await githubLink)) missing.push('githubIssueUrl');
    if (missing.length) result[template.id] = missing;
  }
  return result;
}

/** The keys of the library components in `items` (also nested in sections and frames), each once. */
function componentKeys(items: ContentItem[]): string[] {
  const keys = items.flatMap((item) => (isComponent(item) ? [item.component] : componentKeys(item.children ?? [])));
  return [...new Set(keys)];
}

/** `lookUp`, asked once per key: later calls get the same answer. */
function memoized<T>(lookUp: (key: string) => Promise<T>): (key: string) => Promise<T> {
  const answers = new Map<string, Promise<T>>();
  return (key) => {
    if (!answers.has(key)) answers.set(key, lookUp(key));
    return answers.get(key) as Promise<T>;
  };
}

/**
 * Whether the library component contains a GitHub link. One that can't be loaded counts
 * as having one: then nothing is disabled, and Create reports the problem. Never rejects.
 */
async function placesGithubLink(key: string): Promise<boolean> {
  try {
    const component = await withLibraryTimeout(figma.importComponentByKeyAsync(key));
    return await hasGithubLink(component);
  } catch {
    return true;
  }
}
