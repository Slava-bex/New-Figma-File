// Fonts for placing library components (Project Team people, additional links).

/** Loads the fonts of a component or instance's texts, so it can be placed (fonts that can't load are skipped). */
export async function loadFontsOf(node: ComponentNode | InstanceNode) {
  const fonts = new Map<string, FontName>();
  for (const text of node.findAllWithCriteria({ types: ['TEXT'] })) {
    const names = typeof text.fontName === 'symbol' ? text.getRangeAllFontNames(0, text.characters.length) : [text.fontName];
    for (const font of names) fonts.set(`${font.family}\n${font.style}`, font);
  }
  await Promise.allSettled([...fonts.values()].map((font) => figma.loadFontAsync(font)));
}
