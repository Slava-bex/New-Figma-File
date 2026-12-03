// What an old plugin version put on the pages it created: placeholder content, indexed
// from a file it generated and nobody touched (the "EMPTY instances" reference file).
// Only what's listed here counts as untouched; anything else on a page keeps it.
// Library components by key (several have the same name, e.g. the two
// "Table — Info Box / Description / Playground"), never by name.

/** The file's top-level pages an old plugin version created, and that are removed when untouched (see index.ts). */
export const LEFTOVER_PAGE_NAMES = ['Design Decisions', 'Changelog', 'Research & Discovery', 'Prototypes', 'Playground', 'Marketing Visuals'];

/** The old plugin's "Ready for Dev" page, also with the old plugin's typo. A leftover page too (see main-design-page.ts). */
export const READY_FOR_DEV_NAMES = ['Ready for Dev', 'Ready of Dev', 'Specs'];

/** Library components the old plugin placed directly on its pages. */
export const PAGE_PLACEHOLDER_KEYS: ReadonlySet<string> = new Set([
  '1519d35cd9545a81c61fee33bc456922414b6d03', // Changelog (📝 Changelog)
  '415caa5c3ce93ba75eda2e32a325ed6e99783a16', // Design Decisions (📝 Changelog)
  'bf4b0eceabe4315d3fe382cb9939f201a35af45e', // Placeholder Playground (✏️ Playground)
  'ebf62b8f7b3e5ab6bbab677a34a8304d3cd52732', // Table — Info Box / Description / Playground (↪ Brainstorm)
  '544a6fc0961347bdac02427014267c3b712db760', // Table — Info Box / Description / Playground (🧩 Local Components)
  'db91c3fc9522cc3295ea4651027883a704be30cb', // Placeholder Ready for Dev (💻 Ready of Dev)
  '575b2e8b6623408e0264754551d185a3082ac7c7', // Table — Info Box / Checklist (↪ Subpage)
  '2041abfbdc1fd9f2ee1e291347312bb1e911380f', // Table — Info Box / Description / Research & Discovery (💡 Research & Discovery, 🎨 Prototypes)
  '1f4f9b504f880354ef0df422394bdfce7f1ad68b', // Table — Info Box / Description / Marketing Visual (📢 Marketing Visuals)
]);

/** Library components the old plugin placed inside its placeholder frames (see HINT_TEXTS). */
export const FRAME_PLACEHOLDER_KEYS: ReadonlySet<string> = new Set([
  '367b8bba4dc1b487f18f52e6126e1dbb9538cdb3', // Browser: Platform=Safari, Size=Desktop, dark mode=off
  '028c77165adbc8c25cd8847686394a36d70845cb', // PMS Navigation Main: Organization level=False
  '1842c02774a2e30ce4bfae9e494ecb2349863812', // Application Header
  '5ecc1b916e395e4fef82eccefb64d6e00d23ed87', // PMS Navigation Sub
  '02e92f1c3da6ed8a1b2b3e48b9507ba47259b777', // Application Footer
  'ff9bc5520466b3e2ed38a4e64dc71ec906761f3b', // Support Beacon: Platform=Default
  '9097f83ffa7949873e2f5ff64e6cdb344043c6ed', // iPhone 17 Pro / Glass UI: Type=Default, Mode=Light
]);

/**
 * The hint texts in the old plugin's placeholder frames (e.g. "UI Template — Desktop"
 * on Brainstorm). A frame on a page only counts as a placeholder with one of these in it.
 */
export const HINT_TEXTS: ReadonlySet<string> = new Set([
  'Place screens here ➔',
  'Use these screens ➔',
  'Place components here ➔',
  'Use these templates ➔',
]);

/**
 * The instance changes that don't count: the old plugin resized some of its instances
 * itself, and a size change adds nothing.
 */
export const IGNORED_CHANGES: ReadonlySet<string> = new Set(['width', 'height']);
