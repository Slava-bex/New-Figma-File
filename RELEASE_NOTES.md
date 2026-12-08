# Release notes

What's new for designers, as shown on the plugin's Figma page. Newest first. The full change summary is on each GitHub release.

## 5.2.0

- FigJam: the form is pre-filled from the board's existing thumbnail, and its team, links and status move to the new one.
- Change anything in a pre-filled form and Create replaces the thumbnail, keeping the previous one in an "OLD Thumbnail" section. Unchanged, it's left as it is.
- A thumbnail placed by hand or by an earlier version is now treated as old: it's kept in an "OLD Thumbnail" section and its details are carried over.
- All links from an old thumbnail are carried over, each to the section it was in, with working links and the GitHub issue title kept.
- With no product selected, the product pill shows "None" instead of disappearing.
- The loading screen now also shows while reading a newer thumbnail.

## 5.1.0

- After Create, the new and old thumbnail are both in view, next to the plugin window instead of under it.
- The plugin window opens without flickering, and the form no longer shifts when a scrollbar appears.
- Smoother loading screen: it stays off the file type list and covers the form straight away.
- FigJam: the backup in Version history is named "Before inserting thumbnail".
- Team members that couldn't be matched are marked with ⚠️.

## 5.0.0

- A loading screen shows what the plugin is doing, and lets you stop it if it takes too long.
- Faster to open, read old thumbnails and create files.
- New products: BEX App Store and bookingexperts.com.
- Old thumbnails are read better: old product names, title capitalisation, and the "Paused" status (now "On-Hold").
