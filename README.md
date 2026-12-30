# Waiba SEO Toolbar

**Version 1.2.0** · Desktop Chrome 120+ (Manifest V3)

Show keyword ideas and People also ask on Google. Inspect pages, check links, trace redirects, audit structured data, inspect images, and save search results—all locally with no login, API key, tracking, or build step required.

---

## Install (Load Unpacked)

1. Clone or download this repository to a permanent folder on your computer.
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** and click **Load unpacked**.
4. Select the folder containing `manifest.json`.
5. Pin **Waiba SEO Toolbar** from Chrome's Extensions menu.
6. Reload any regular webpage and click the blue **W** icon (Chrome blocks extension access on the Chrome Web Store and internal `chrome://` pages).

### Updating from 1.0.0 / 1.1.0

Replace the files in your existing extension folder (keeping `manifest.json` in the same location), open `chrome://extensions`, click **Reload** on the Waiba SEO Toolbar card, and refresh open tabs. Removing the extension can clear saved lists—export any URLs first.

---

## Features

- **Page Audit & Metadata** — Inspect titles, descriptions, dates, headings, word counts, and compare raw vs. rendered HTML. Draft snippet previews locally.
- **Schema Explorer** — Expandable sections by schema type for JSON-LD graphs/arrays, Microdata, and RDFa, with search, copy, CSV export, and linked image preview.
- **Images Report & Viewer** — View format, file size, pixel & rendered dimensions, sort largest-first, zoom/pan preview, locate on page, and export CSV.
- **Link Checker & Highlighter** — Filter and highlight headings, links, or images on the page; check HTTP/HTTPS link statuses in batches.
- **HTTP & Redirect Tracer** — Inspect recorded top-level navigation redirect chains, status codes, and response headers.
- **Indexability, robots.txt & Sitemaps** — Evaluate `robots.txt` rules for the current path and inspect sitemap URLs on demand.
- **Google SERP Tools** — Automatic **Keyword ideas** and **People also ask** panels on Google search results with theme matching, copy/CSV export, and region/language/domain controls.
- **Saved URLs** — Organize named URL lists from the active tab, open tabs, Google results, or pasted URLs.
- **User-Agent Override** — Temporarily override the HTTP User-Agent header per tab.
- **Exports** — Export the current view as CSV or download a full page audit as JSON.

### Keyboard Shortcuts

- `Alt + Shift + S` — Inspect the current page
- `Alt + Shift + W` — Open Waiba in the Chrome Side Panel

Customize shortcuts anytime at `chrome://extensions/shortcuts`.

---

## Privacy & Permissions

Waiba SEO Toolbar runs completely locally using bundled code, icons, and fonts. No account, API key, analytics, or external tracking service is used. See [`START-HERE.txt`](START-HERE.txt) for full details on Chrome permissions, storage, and report behavior.

---

## Credits

Waiba SEO Toolbar is an independent Chrome extension. **Inter** (`assets/Inter-OFL.txt`) and **Lucide** (`assets/Lucide-LICENSE.txt`) are bundled under their respective licenses in `assets/`.
