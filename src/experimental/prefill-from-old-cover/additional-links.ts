// The old cover's links, into the new cover's Project Info (see index.ts): the links in
// an old Project Info's "Additional Link Container" slot, e.g. "FigJam" + "Link" (linked
// to a board), and in its main "Link Container" (e.g. a second GitHub issue; older
// versions have only that one). Each goes into the same container of the new Project
// Info (after its links; the main one if the new cover lacks the other), as the
// Project Link variant of the old link's own Source (e.g. GitHub), or else the one its
// label fits (e.g. "FigJam" → Source=Figma, "FigJam board"; see variantFor), or else
// Source=None, in its latest version, with the old link's texts and URL. If the library
// can't be loaded, the old link is copied instead.
//
// A link whose label was never filled in (still the component's own text) is a
// placeholder: an old one isn't moved, and the new cover's one makes room for the first
// link. A link whose URL the new cover already has is skipped; but when that's the new
// main Link Container's link (the GitHub issue Create filled in, "Issue #1234"), it
// gets the old link's title instead, e.g. "Guest portal UI expansion".

import { setLink, setText } from '../../create/helpers';
import { forgetComponentOf, GITHUB_LINK as PROJECT_LINK, variantValue, withLibraryTimeout } from '../../library';
import { nameContains } from '../../name-matching';
import { ADDITIONAL_LINKS_SLOT, LINKS_SLOT, PROJECT_INFO } from './components';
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
  /** Its Source variant, e.g. "GitHub", if it has one. */
  source?: string;
  /** The old Project Info's container it was in: the main Link Container or the Additional one. */
  container: 'main' | 'additional';
  /** The linked text's decoration, e.g. UNDERLINE (its first character's, if mixed). */
  decoration?: TextDecoration;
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
  const slots = { main: slotOf(projectInfo, LINKS_SLOT), additional: slotOf(projectInfo, ADDITIONAL_LINKS_SLOT) };
  if (!slots.main && !slots.additional) return auto ? [] : ["Couldn't add the links: the new Project Info has no Link Container"];
  const links = await oldLinks(old, projectInfo);
  if (links.length === 0) return auto ? [] : ['Found no links in the old cover'];

  const report: string[] = [];
  // The new main Link Container's links (e.g. the GitHub issue Create filled in), by URL.
  const mainLinks = new Map<string, InstanceNode>();
  for (const node of slots.main?.children ?? []) {
    const url = node.type === 'INSTANCE' ? linkTexts(node)?.url : null;
    if (node.type === 'INSTANCE' && url) mainLinks.set(url, node);
  }
  for (const link of links) {
    const main = mainLinks.get(link.url);
    if (main) report.push(...(await keepTitle(main, link)));
  }

  const variants = await linkVariants();
  const urls = new Set(
    [slots.main, slots.additional].flatMap((slot) =>
      (slot?.children ?? []).flatMap((node) => (node.type === 'INSTANCE' ? [linkTexts(node)?.url ?? ''] : [])),
    ),
  );
  // Each slot's placeholder (a link never filled in), which makes room for its first new link.
  const placeholders = new Map<SlotNode, InstanceNode | null>();
  const added = { main: [] as string[], additional: [] as string[] };
  const problems: string[] = [];
  for (const link of links) {
    if (urls.has(link.url)) continue;
    // Into the same container it was in; the main one if the new cover lacks the other.
    const into = link.container === 'main' || !slots.additional ? 'main' : 'additional';
    const slot = slots[into];
    if (!slot) {
      problems.push(`Couldn't add the link '${link.label}': the new Project Info has no Link Container for it`);
      continue;
    }
    if (!placeholders.has(slot)) {
      placeholders.set(slot, slot.children.find((node): node is InstanceNode => node.type === 'INSTANCE' && isPlaceholder(node)) ?? null);
    }
    const placeholder = placeholders.get(slot) ?? null;
    try {
      const component = variants ? variantFor(link, variants) : null;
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
          const at = slot.children.findIndex((n) => n.id === placeholder.id);
          slot.insertChild(at, node);
          placeholder.remove();
        } else {
          slot.appendChild(node);
        }
      }
      placeholders.set(slot, null);
      const texts = linkTexts(node);
      if (texts) {
        await setText(texts.label, link.label);
        await setText(texts.link, link.text);
        setLink(texts.link, link.url);
        // Styled like the old link (usually underlined), so it looks like a link too.
        try {
          if (link.decoration) texts.link.textDecoration = link.decoration;
        } catch (error) {
          console.warn(`Couldn't style the link '${link.label}' like the old one`, error);
        }
      }
      urls.add(link.url);
      added[into].push(link.label);
    } catch (error) {
      problems.push(`Couldn't add the link '${link.label}': ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const addedLines = [
    ...(added.main.length ? [`Links: added ${added.main.join(', ')}`] : []),
    ...(added.additional.length ? [`Additional links: added ${added.additional.join(', ')}`] : []),
  ];
  if (addedLines.length === 0 && problems.length === 0 && report.length === 0) return auto ? [] : ["Links: everything's already there"];
  return [...report, ...addedLines, ...problems];
}

/**
 * Gives the new main link (`main`, same URL as `old`) the old link's title, while its
 * label is still what Create put there ("Issue #1234", "GitHub issue"), so a title typed
 * in the new cover stays. Returns what it did, one line, or nothing.
 */
async function keepTitle(main: InstanceNode, old: OldLink): Promise<string[]> {
  const label = linkTexts(main)?.label;
  if (!label || !old.label || label.characters.trim() === old.label) return [];
  if (!/^(issue #\d+|github issue)$/i.test(label.characters.trim())) return [];
  try {
    await loadFontsOf(main);
    await setText(label, old.label);
    return [`GitHub link: kept the old title '${old.label}'`];
  } catch (error) {
    return [`Couldn't keep the GitHub link's old title '${old.label}': ${error instanceof Error ? error.message : String(error)}`];
  }
}

/** The old cover's (visible) links (see the top of this file), placeholders left out, each URL once. */
async function oldLinks(old: readonly SceneNode[], projectInfo: InstanceNode): Promise<OldLink[]> {
  const links: OldLink[] = [];
  for (const root of old) {
    for (const info of await findByKeyOrName(root, PROJECT_INFO)) {
      if (info.id === projectInfo.id || !isVisibleWithin(info, root)) continue;
      const nodes = [
        ...(slotOf(info, LINKS_SLOT)?.children ?? []).map((node) => ({ node, container: 'main' as const })),
        ...(slotOf(info, ADDITIONAL_LINKS_SLOT)?.children ?? []).map((node) => ({ node, container: 'additional' as const })),
      ];
      for (const { node, container } of nodes) {
        if (node.type !== 'INSTANCE' || !node.visible || isPlaceholder(node)) continue;
        const texts = linkTexts(node);
        if (!texts?.url || links.some((link) => link.url === texts.url)) continue;
        const source = await variantValue(node, PROJECT_LINK.properties.source);
        const decoration = decorationOf(texts.link);
        links.push({ instance: node, label: texts.label.characters.trim(), text: texts.link.characters, url: texts.url, source, container, decoration });
      }
    }
  }
  return links;
}

/** A Project Info's slot by its layer id (ADDITIONAL_LINKS_SLOT, LINKS_SLOT), or null. */
function slotOf(info: InstanceNode, layerId: string): SlotNode | null {
  return (info.findOne((node) => node.type === 'SLOT' && node.id.split(';').pop() === layerId) as SlotNode | null) ?? null;
}

/** A link's label (its first text) and linked text (its last), and where that links to. */
function linkTexts(link: InstanceNode): { label: TextNode; link: TextNode; url: string | null } | null {
  const texts = link.findAllWithCriteria({ types: ['TEXT'] });
  if (texts.length < 2) return null;
  const linked = texts[texts.length - 1];
  return { label: texts[0], link: linked, url: urlOf(linked) };
}

/** A text's decoration (its first character's, if mixed), or undefined if it can't be read. */
function decorationOf(text: TextNode): TextDecoration | undefined {
  try {
    if (text.textDecoration !== figma.mixed) return text.textDecoration;
    return text.characters.length ? (text.getRangeTextDecoration(0, 1) as TextDecoration) : undefined;
  } catch {
    return undefined;
  }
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
 * The variant for an old link: the one of its own Source (e.g. GitHub), or else the first
 * whose Source or own label its label fits (loosely, as whole words: "FigJam" fits
 * "FigJam board", "Slack" fits Source=Slack), or else Source=None.
 */
function variantFor({ label, source }: OldLink, variants: readonly LinkVariant[]): ComponentNode | null {
  const own = source && source !== 'None' ? variants.find((variant) => variant.source === source) : undefined;
  if (own) return own.component;
  const fitting = variants.find(
    (variant) => variant.source !== 'None' && (nameContains(label, variant.source) || nameContains(variant.label, label)),
  );
  return (fitting ?? variants.find((variant) => variant.source === 'None'))?.component ?? null;
}
