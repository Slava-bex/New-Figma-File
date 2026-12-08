// The old cover's additional links, into the new cover's Project Info (see index.ts):
// the links in an old Project Info's "Additional Link Container" slot, e.g. "FigJam" +
// "Link" (linked to a board). Each is added as the Project Link variant its label fits
// (e.g. "FigJam" → Source=Figma, "FigJam board"; see variantFor), or else Source=None,
// in its latest version, with the old link's texts and URL. If the library can't be
// loaded, the old link is copied instead.
//
// A link whose label was never filled in (still the component's own text) is a
// placeholder: an old one isn't moved, and the new cover's one makes room for the first
// link. A link whose URL the new cover already has is skipped.

import { setLink, setText } from '../../create/helpers';
import { forgetComponentOf, GITHUB_LINK as PROJECT_LINK, withLibraryTimeout } from '../../library';
import { nameContains } from '../../name-matching';
import { ADDITIONAL_LINKS_SLOT, PROJECT_INFO } from './components';
import { loadFontsOf } from './fonts';
import { findByKeyOrName, isVisibleWithin } from './sources';

/** A link of the old cover. */
interface OldLink {
  instance: InstanceNode;
  /** E.g. "FigJam". */
  label: string;
  /** The linked text, e.g. "Link". */
  text: string;
  url: string;
}

/** A variant of the library's Project Link set. */
interface LinkVariant {
  /** Its Source, e.g. "Figma". */
  source: string;
  /** Its own label, e.g. "FigJam board". */
  label: string;
  component: ComponentNode;
}

/**
 * Adds the old cover's additional links to `projectInfo` (see the top of this file).
 * `old`: the old cover's layers. Returns what happened, one line each; with `auto`,
 * nothing when there was nothing to do.
 */
export async function fillAdditionalLinks(projectInfo: InstanceNode, old: readonly SceneNode[], auto: boolean): Promise<string[]> {
  const slot = additionalLinksSlot(projectInfo);
  if (!slot) return auto ? [] : ["Couldn't add the additional links: the new Project Info has no Additional Link Container"];
  const links = await oldLinks(old, projectInfo);
  if (links.length === 0) return auto ? [] : ['Found no additional links in the old cover'];

  const variants = await linkVariants();
  const urls = new Set(slot.children.flatMap((node) => (node.type === 'INSTANCE' ? [linkTexts(node)?.url ?? ''] : [])));
  let placeholder = slot.children.find((node): node is InstanceNode => node.type === 'INSTANCE' && isPlaceholder(node)) ?? null;
  const added: string[] = [];
  const problems: string[] = [];
  for (const link of links) {
    if (urls.has(link.url)) continue;
    try {
      const component = variants ? variantFor(link.label, variants) : null;
      let node: InstanceNode;
      if (component) {
        await loadFontsOf(component);
        if (placeholder) {
          placeholder.swapComponent(component);
          forgetComponentOf(placeholder);
          node = placeholder;
        } else {
          node = component.createInstance();
          slot.appendChild(node);
        }
      } else {
        await loadFontsOf(link.instance);
        node = link.instance.clone();
        if (placeholder) {
          const at = slot.children.findIndex((n) => n.id === placeholder?.id);
          slot.insertChild(at, node);
          placeholder.remove();
        } else {
          slot.appendChild(node);
        }
      }
      placeholder = null;
      const texts = linkTexts(node);
      if (texts) {
        await setText(texts.label, link.label);
        await setText(texts.link, link.text);
        setLink(texts.link, link.url);
      }
      urls.add(link.url);
      added.push(link.label);
    } catch (error) {
      problems.push(`Couldn't add the link '${link.label}': ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (added.length === 0 && problems.length === 0) return auto ? [] : ["Additional links: everything's already there"];
  return [...(added.length ? [`Additional links: added ${added.join(', ')}`] : []), ...problems];
}

/** The old cover's (visible) additional links, placeholders left out, each URL once. */
async function oldLinks(old: readonly SceneNode[], projectInfo: InstanceNode): Promise<OldLink[]> {
  const links: OldLink[] = [];
  for (const root of old) {
    for (const info of await findByKeyOrName(root, PROJECT_INFO)) {
      if (info.id === projectInfo.id || !isVisibleWithin(info, root)) continue;
      for (const node of additionalLinksSlot(info)?.children ?? []) {
        if (node.type !== 'INSTANCE' || !node.visible || isPlaceholder(node)) continue;
        const texts = linkTexts(node);
        if (!texts?.url || links.some((link) => link.url === texts.url)) continue;
        links.push({ instance: node, label: texts.label.characters.trim(), text: texts.link.characters, url: texts.url });
      }
    }
  }
  return links;
}

/** A Project Info's Additional Link Container slot. */
function additionalLinksSlot(info: InstanceNode): SlotNode | null {
  return (info.findOne((node) => node.type === 'SLOT' && node.id.split(';').pop() === ADDITIONAL_LINKS_SLOT) as SlotNode | null) ?? null;
}

/** A link's label (its first text) and linked text (its last), and where that links to. */
function linkTexts(link: InstanceNode): { label: TextNode; link: TextNode; url: string | null } | null {
  const texts = link.findAllWithCriteria({ types: ['TEXT'] });
  if (texts.length < 2) return null;
  const linked = texts[texts.length - 1];
  return { label: texts[0], link: linked, url: urlOf(linked) };
}

/** The URL a text links to (the first one, if it has several), or null. */
function urlOf(text: TextNode): string | null {
  try {
    const link = text.hyperlink === figma.mixed ? text.getStyledTextSegments(['hyperlink']).find((s) => s.hyperlink)?.hyperlink : text.hyperlink;
    return link?.type === 'URL' ? link.value : null;
  } catch {
    return null;
  }
}

/** Whether the link's label was never filled in (it's still the component's own text). */
function isPlaceholder(link: InstanceNode): boolean {
  const label = linkTexts(link)?.label;
  if (!label) return false;
  try {
    return !link.overrides.some((override) => override.id === label.id && override.overriddenFields.includes('characters'));
  } catch {
    return false;
  }
}

/** The library's Project Link variants (latest versions), or null if it can't be loaded. */
async function linkVariants(): Promise<LinkVariant[] | null> {
  try {
    const set = await withLibraryTimeout(figma.importComponentSetByKeyAsync(PROJECT_LINK.key));
    return set.children.flatMap((node) => {
      if (node.type !== 'COMPONENT') return [];
      const source = node.name.match(/Source=([^,]+)/)?.[1]?.trim() ?? '';
      const label = node.findAllWithCriteria({ types: ['TEXT'] })[0]?.characters ?? '';
      return [{ source, label, component: node }];
    });
  } catch {
    return null;
  }
}

/**
 * The variant for a link labelled `label`: the first whose Source or own label it fits
 * (loosely, as whole words: "FigJam" fits "FigJam board", "Slack" fits Source=Slack),
 * or else Source=None.
 */
function variantFor(label: string, variants: readonly LinkVariant[]): ComponentNode | null {
  const fitting = variants.find(
    (variant) => variant.source !== 'None' && (nameContains(label, variant.source) || nameContains(variant.label, label)),
  );
  return (fitting ?? variants.find((variant) => variant.source === 'None'))?.component ?? null;
}
