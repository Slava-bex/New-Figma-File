// Whether a page only has what an old plugin version put there, untouched (see
// old-placeholders.ts for what that is).

import { FRAME_PLACEHOLDER_KEYS, HINT_TEXTS, IGNORED_CHANGES, PAGE_PLACEHOLDER_KEYS } from './old-placeholders';

/**
 * What's on `page` besides the old plugin's untouched placeholder content, to report
 * after "has" (e.g. "'Frame 12'", "changes in 'Changelog': characters"), or null when
 * there's nothing else: no layers, or only
 * - the old plugin's library instances (PAGE_PLACEHOLDER_KEYS), changed in size only,
 * - placeholder frames: frames with one of the hint texts in them, and otherwise only
 *   hint texts, frames without an image or video fill, and the old plugin's instances
 *   (FRAME_PLACEHOLDER_KEYS), changed in size only. Names and sizes don't matter.
 * Hidden layers count like visible ones. Anything it can't check counts as content.
 */
export async function userContentOn(page: PageNode): Promise<string | null> {
  await page.loadAsync();
  for (const node of page.children) {
    const content =
      node.type === 'INSTANCE'
        ? await instanceContent(node, PAGE_PLACEHOLDER_KEYS)
        : node.type === 'FRAME'
          ? await frameContent(node, { onPage: true })
          : `'${node.name}'`;
    if (content) return content;
  }
  return null;
}

/** Content in `instance`: another component than `keys`, or changes other than its size. */
async function instanceContent(instance: InstanceNode, keys: ReadonlySet<string>): Promise<string | null> {
  try {
    const main = await instance.getMainComponentAsync();
    if (!main || !keys.has(main.key)) return `'${instance.name}'`;
    // Everything changed in the instance, also deep inside its nested instances.
    const changes = new Set(instance.overrides.flatMap((override) => override.overriddenFields));
    const counted = [...changes].filter((field) => !IGNORED_CHANGES.has(field));
    return counted.length ? `changes in '${instance.name}': ${counted.join(', ')}` : null;
  } catch {
    return `'${instance.name}', which couldn't be checked`;
  }
}

/** Content in `frame` (see userContentOn). `onPage`: a frame directly on the page needs a hint text in it. */
async function frameContent(frame: FrameNode, { onPage }: { onPage: boolean }): Promise<string | null> {
  if (frame.fills !== figma.mixed && frame.fills.some((fill) => fill.type === 'IMAGE' || fill.type === 'VIDEO')) {
    return `an image in '${frame.name}'`;
  }
  if (onPage && !frame.children.some(isHintText)) return `'${frame.name}'`;
  for (const child of frame.children) {
    const content = isHintText(child)
      ? null
      : child.type === 'INSTANCE'
        ? await instanceContent(child, FRAME_PLACEHOLDER_KEYS)
        : child.type === 'FRAME'
          ? await frameContent(child, { onPage: false })
          : `'${child.name}'`;
    if (content) return content;
  }
  return null;
}

const isHintText = (node: SceneNode) => node.type === 'TEXT' && HINT_TEXTS.has(node.characters.trim());
