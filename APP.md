# APP.md — Memories Gallery

Architecture reference. Factual, no opinion. See [AGENTS.md](AGENTS.md) for operating instructions.

---

## Architecture at a glance

```
Browser (admin)                      Cloudflare Worker "memories"                  Visitors
 photo upload widget ──cleaned JPEGs──→ EmDash (Astro) ──→ D1 "memories" (content)     │
   │  strips GPS, adds watermark        pages, feed, /data/*.json  ──→ R2 "memories-media" (public copies)
   └─raw original (signed in only)──→ /api/originals ──→ R2 "photos" (private) ◀───────┘ HTML, JSON, images
```

- **EmDash** is the CMS: admin UI at `/_emdash/admin`, content API, passkey sign-in, media library.
- **Astro** renders the public pages server-side on the Worker. The pages emit the same markup, scripts and styles as the earlier Eleventy site.
- **D1** holds the photos, series, tags and users. **R2** holds the files.
- Nothing is rebuilt when content changes: publishing a photo makes it live (within the 60-second page cache).
- A deploy is only needed for code changes. The monthly deploy also refreshes the OG image.

---

## Key paths (under `emdash/`)

| Path | Responsibility |
|---|---|
| `astro.config.mjs` | Cloudflare adapter, EmDash integration (D1, R2), plugin, admin options (English only, hidden nav items) |
| `wrangler.jsonc` | Worker config: bindings `DB`, `MEDIA`, `ORIGINALS`, `IMAGES`, `SESSION`; hourly cron; Smart Placement (runs the Worker near the D1 primary, which is in North America) |
| `seed/seed.json` | Schema applied on first request: `photos` and `series` collections, `tag` taxonomy, site settings (title, tagline, URL) |
| `src/layouts/Base.astro` | HTML shell: `<head>`, meta/OG/Twitter tags, feed autodiscovery, fonts, styles. Takes a `meta` prop built by `photoPageMeta` / `seriesPageMeta` in `src/lib/shape.ts` |
| `src/pages/index.astro` | Gallery index: grid, stack view, infinite scroll |
| `src/components/Lightbox.astro` | The photo viewer markup shared by the gallery and series pages |
| `src/pages/photos/[slug].astro` | Per-photo page; also redirects the old `/photos/<id>@800.webp`, `@2400.avif`, `@2400-wm.avif` image URLs to the media files |
| `src/pages/series/[slug].astro` | Per-series page |
| `src/pages/data/[chunk].json.ts` | Paginated photo JSON for infinite scroll |
| `src/pages/feed.xml.ts` | Atom feed (latest 50, each series as one entry) |
| `src/pages/api/originals.ts` | Signed-in-only upload of the raw original into the private bucket |
| `src/lib/gallery.ts` | Loads photos, series and tags from EmDash into the shape the front-end scripts read; 30-second per-Worker cache |
| `src/lib/shape.ts` | Pure shaping helpers (no EmDash imports), unit tested |
| `src/middleware.ts` | Turns off sitemaps; caching headers for media and public pages; security headers on every response (`src/lib/headers.ts`) |
| `plugins/memories/` | Admin plugin: photo upload widget, upload review page, photo grid, series panels, camera-details line, EXIF auto-fill on save, deploy on publish (`src/deploy.ts`) |
| `public/styles`, `public/scripts`, `public/images` | The front end: CSS, gallery scripts, wood-grain texture, favicons |
| `scripts/gen-og-image.mjs`, `scripts/og-image.cjs` | Monthly OG image (runs in CI before the build; needs `@napi-rs/canvas`) |
| `tests/*.spec.mjs` | `node --test` unit tests: EXIF formatting, gallery shaping |

---

## Data model

**`photos`** — `image`, `title`, `caption` (rich text), `date_taken`, `camera`, `lens`, `focal_length`, `focal_length_35`, `aperture`, `shutter_speed`, `iso`, plus the `tag` taxonomy.
**`series`** — `title`, `description` (rich text), `cover` (reference to a photo), `photos` (ordered references).

The slug of a photo is its URL: `/photos/<slug>/`, in the form `YYYY-MM-DD-title`. It is generated from the date and title while you type, and stops following them once you edit the slug yourself. Changing a published photo's slug changes its URL, and there is no redirect from the old one.

### Photo object (what the scripts read)

`gallery.ts` returns, per photo: `id` (the slug), `title`, `description` (plain text of the caption), `altText`, `dateTaken`, `dateAdded` (the publish date; the capture date only when there is none), `sidecarUpdatedAt` (the entry's last update, used for the feed), `url.display`, `url.download`, `url.thumb`, `exif` (`camera`, `lens`, `focalLength`, `focalLength35`, `aperture`, `shutterSpeed`, `iso`), `tags`, and for series members `series`, `seriesOrder`, `seriesTitle`, `seriesCount` (published photos only). The series map (`window.GallerySeriesMeta`) is `slug → { title, description, coverPhoto, photos: [{ id, order }], updatedAt }`; `photos` lists every member, drafts and deleted ones included.

### The three files per photo

| File | Content | Used for |
|---|---|---|
| display | Clean JPEG, up to 2400px wide | Lightbox, photo page, OG image |
| download | Same, with the watermark burned in | Download button, feed image |
| thumb | 800px WebP | Grid |

All three have location and camera metadata removed. The raw original (with its GPS) is kept only in the private `photos` bucket at `originals/<media-id>/<file name>`.

---

## Adding a photo (the upload widget)

`plugins/memories` provides the `memories:photo-upload` field widget. When you choose a photo it:

1. reads the EXIF in the browser (never the location),
2. redraws it through a canvas at up to 2400px, which drops every metadata block,
3. burns in the watermark (18% of the width, bottom-right, 1.8% margin),
4. uploads the display file, then the two copies and the raw original (`/api/originals`) together. If any upload fails, the others are deleted again.

The three public files are filed in media-library folders: "Photos", "Photos: download copies" and "Photos: thumbnails", so the library lists one file per photo. The pipeline is `plugins/memories/src/upload.ts`; the widget and the bulk page both use it. After an upload the widget fills the form's blank title and camera fields at once (the save hook still fills the same blanks on save).

### Bulk upload and series

- **Upload photos** (sidebar, `/_emdash/admin/plugins/memories/upload`): choose or drop photos. Each is cleaned and uploaded in the background (two at a time) while you review it: title (a camera file name such as `DSCF4412` is left blank, and saved as "Untitled"), caption, order (arrows) and cover (★). Series (existing, or "New series…") and tags apply to all. **Nothing becomes a photo until Publish or Save as drafts**; removing a photo, or leaving the page, deletes its uploaded files. Slugs are `YYYY-MM-DD-title` (`-2`, `-3` if taken). The page remembers the last series in this browser and warns before the tab closes.
- **Photo grid** (sidebar, `/_emdash/admin/plugins/memories/photos`): every photo as a thumbnail with its series and Draft badge; filters (All, Drafts, Not in a series, one per series), title search, and actions on the selected photos: add to a series (or a new one), add tags, publish.
- **Photos** strip on a series' edit page: thumbnails with drag/arrows to reorder, ★ to set the cover, ✕ to remove, and "Add photos" (photos not in any series). Saved straight away. It replaces the form's own Cover Photo and Photos (ordered) fields, which the panel hides so there is one control for each job. Removing the cover hands it to the next photo; adding to an empty series sets the cover.
- **Latest uploads** dashboard widget: the eight newest photos, each opening its edit page, and a link to the upload page.
- **Series panel** on a photo's edit page (and, before the first save, a Series row under the photo): shows the series the photo is in, adds or removes it. On an unsaved photo the choice is kept in the browser session and applied on the first save. Draft photos can be in a series.
- **Camera details** line: the eight EXIF fields on a photo are folded into one summary line with Edit; they are still saved with the form.
- **One reading of membership**: `plugins/memories/src/membership.ts` is the only place that works out which photos are in which series (from the series' `photos` list). The upload page, photo grid, photo panel, series strip and dashboard widget all use it, so they always agree. Admin screens carry their own styles (`ui.tsx`): the admin's stylesheet is fixed, so layout classes the plugin invents are not in it.
- Menu: Media and Calendar are hidden (`hiddenNavItems`); raw files in the media library skip the location removal. Per-user editor sidebar choices (hide Ownership, Bylines, SEO) are set in Settings → Sidebars.

On save, the `content:beforeSave` hook fills blank `date_taken`, `camera`, `lens`, `focal_length`, `focal_length_35`, `aperture`, `shutter_speed` and `iso` from the photo's EXIF. A blank field means "use the photo's value"; `0` counts as a value. HEIC decodes only in Safari. Elsewhere, export a JPEG first.

---

## Infinite scroll

Photos are split into 60-photo chunks at `/data/photos-N.json`. The first chunk is inlined in the page as `#gallery-data` for an instant first paint. `gallery.js` fetches chunks 2 and up through an `IntersectionObserver` on `#scroll-sentinel`. `window.GalleryPhotos` is the live array. The lightbox and stack view hold a reference to it, so they cover newly loaded photos automatically.

---

## Series / folders

A series gathers photos in order. In the grid, a series collapses into one **folder card** (manila folder with peeking prints), built by `GalleryCore.makeSeriesCard()`. Clicking it opens the **series overlay** (`public/scripts/series-overlay.js`): a full-screen viewer with a thumbnail strip, prev/next and an `N / Total` counter. Clicking a photo inside opens the lightbox. Each series also has a page at `/series/<slug>/`. Folder colours use the `--folder-*` tokens.

---

## Atom feed

`/feed.xml` is generated on request and holds the 50 most recently published entries: loose photos, and each series as one entry (its other photos are not listed separately). Built by `feedEntries` in `src/lib/shape.ts`.

- Entries are ordered by publish date, newest first, not by date taken: a photo taken last year and posted today leads the feed. The grid and stack still sort by date taken.
- The feed's own `<updated>` is the first element: the newest entry change, or the time of the request when there are no photos.
- `<published>` is when the photo was added to the site (`published_at`), not when it was taken. The capture date is shown in the entry as "Captured [date]". Imported photos have the two equal.
- `<updated>` is the later of that and the entry's last edit, so editing a caption resurfaces it in feed readers.
- Photo content: the watermarked image, the caption, "Captured [date]", the EXIF line and tags.
- A series stays in the feed for as long as any of its photos is published; a draft or deleted photo, the first one included, doesn't take it out. Its entry shows the series title and description, the cover photo (else the first published one by series order) and "View all N photos in this series", counting published photos. Its `<published>` is the earliest publish date among its published photos, so adding photos later doesn't move it up the feed; its `<updated>` is the newest change to the series entry or any of its published photos.
- Entry ids are the page URLs. Feed autodiscovery is in the `<head>` of every page.

---

## CSS design system

All design values live in `public/styles/base.css` as `:root` custom properties. Never hardcode a value that has a token.

| Category | Tokens |
|---|---|
| Colours | `--bg`, `--paper`, `--paper-aged`, `--accent`, `--ink-paper`, `--stamp`, `--overlay`, `--on-dark` |
| RGB components | `--accent-rgb`, `--ink-paper-rgb`, `--sepia-rgb`, `--stamp-rgb` — for `rgba(var(--x-rgb), 0.3)` composition |
| Accent opacity | `--accent-faint` (0.12) → `--accent-body` (0.9) |
| On-dark opacity | `--paper-faint` (0.5) → `--paper-strong` (0.92) — lightbox/overlay context only |
| Type scale | `--text-2xs` (0.6rem) → `--text-2xl` (1.9rem) |
| Fonts | `--font-serif` (Schoolbell), `--font-ibm-sans` (IBM Plex Sans), `--font-mono` (VT323), `--font-mono-read` (IBM Plex Mono) |
| Durations | `--dur-fast` (0.15s), `--dur-med` (0.22s), `--dur-slow` (0.35s), `--dur-fade` (0.5s, grid fade-in), `--dur-flip` (0.55s, postcard flip) |
| Easing | `--ease-out` (UI), `--ease-flip` (postcard flip) |
| Folder/series colours | `--folder-icon-light/dark`, `--folder-tab-light/dark`, `--folder-back-light/dark`, `--folder-face-light/dark` |

**Intentional raw values** (not tokens): the `#111` page colour in `Base.astro`'s pre-load styles (must match `--bg`), the 0.08 s and 0.05 s stagger delays, black and white shadow/glass layers in `photo-card.css`, `lightbox.css` and `stack.css` (distinct visual weights).

### Breakpoints

| px | What switches |
|---|---|
| 560 | Mobile layout: single-column grid, mobile header padding, stack card sizing |
| 680 | Lightbox layout: two-column → stacked, FLIP animation on/off, meta panel default open/closed |

### Hover rules

All `:hover` rules sit inside `@media (hover: hover)`, which prevents sticky hover on iOS Safari. When combining `:hover` and `:focus-visible`, split them so `:focus-visible` stays outside.

### Safe-area zones

`html { background-color: var(--bg) }` fills the iOS safe-area zones. `viewport-fit=cover` is deliberately absent so the system chrome stays in sync with the page background.

---

## View toggle and stack view

`#view-toggle` is a fixed button group (bottom-right) with grid, stack and shuffle. `gallery-view` and `gallery-shuffle` persist in localStorage through `window.ViewState`. Toggling shuffle reloads the page, so ordering stays consistent across chunks. Stack view keeps one `.photo-card` in the DOM at a time and rebuilds it on navigation.

Script load order on the index: `gallery-core.js` (shared card, EXIF, series-card and chunk-loading helpers on `window.GalleryCore`) `→ view-toggle.js → gallery.js → stack.js → lightbox.js → series-overlay.js`. A signed-in editor also loads `editor-links.js`, which shows an Edit button.

---

## Lightbox animation

- **Desktop (> 680px):** FLIP open/close, directional slide on prev/next, zoom from the thumbnail when its card is visible.
- **Mobile (≤ 680px):** backdrop fade in, 180ms fade out.
- `flipClose` falls back to `zoomClose` (scale and fade) when the origin card is off-screen.

---

## Page meta tags

Built in `src/lib/shape.ts` (`photoPageMeta`, `seriesPageMeta`) so they are unit-tested, and rendered by `Base.astro`. Home and 404 use the site title, description and the monthly `/og-image.jpg` (1200×630).

| Page | Title | Description | Image |
|---|---|---|---|
| Photo | Title, else the date; shown as `<title> \| Memories \| TheDataAreClean` | SEO panel, else caption, else date + series + camera line | Clean display file at its real size, alt from the title; `og:type` is `article` with `article:*` tags |
| Series | Series title | SEO panel, else description, else "A series of N photos." | Cover photo (else first) |

Only the safe EXIF subset shown on the page (camera, lens, exposure) can appear in a tag. Never add location or GPS. The site is `noindex`, so none of this is for search. It is for link previews. 
### Link cards

Each photo and series has a generated 1200×630 card used as its `og:image`, in the monthly card's style (7px print edge in the site's aged-paper tone `#ddd6cc`, vignette, IBM Plex Sans, Schoolbell, VT323). `scripts/gen-photo-cards.mjs` draws them in the deploy workflow into `public/og/photos/<slug>.jpg` and `public/og/series/<slug>.jpg` (git-ignored, like `og-image.jpg`), because the Worker cannot render images. A photo card reads series name, title, description (the caption, at most three lines), then the date, with one print beside the text; layout and tilt come from `src/lib/card-layout.ts`: landscape photos print right with text left, portrait photos either side, square photos left, tilt from a hash of the slug. A photo outside a series has no series line. A series card is the gallery's folder, centred: three prints peek out of the top, and the description (Schoolbell), title, photo count and the *series* badge sit on its face, with the kraft grain, tab and fold lines of `.series-card` in `series.css`. The monthly home card has no description line.

**Fonts.** The cards draw with the woff2 files in `public/fonts/` (`ensureFonts` in `scripts/og-image.cjs` registers them), never with a download. The canvas keeps one face per family name, so Regular is registered as `IBM Plex Sans Regular` and Medium as `IBM Plex Sans`; two weights under one name would both draw as the last one. If a font is missing, `gen-photo-cards.mjs` makes no cards (pages then share the photo itself) rather than draw in a system font. Never register a second weight under an existing family name.

The script also rewrites `src/lib/og-cards.json` (committed empty): a signature per card built from its title, description, date or series name, camera line, shape and thumbnail URL (a series: its title, description, size and first three photos). A page uses its card only when the signature still matches, with `?v=<signature>` on the URL so previews refresh. A photo added or edited after the last deploy shares the photo itself until the next deploy. Don't commit changes to `og-cards.json`.

**Deploy on publish.** `plugins/memories` has a `content:afterPublish` hook (`src/deploy.ts`): publishing a photo or series starts the deploy workflow through the GitHub API (`workflow_dispatch`), so the card is ready a few minutes later. It needs a fine-grained GitHub token, this repository only with *Actions: Read and write*, saved in the admin under the Memories plugin settings (stored encrypted). With no token it does nothing, and a failure never blocks publishing. The plugin may reach only `api.github.com`. Deploys queue (`cancel-in-progress: false`), so a second publish waits for the first instead of cancelling a running `wrangler deploy`. Edits to an already published photo don't start a deploy; its card falls back to the photo until the next deploy.

## Monthly OG image

`scripts/og-image.cjs` draws `og-image.jpg` (1200×630) from the live photos. The seed is `year * 12 + month`, so the same month always gives the same image. It has six layout templates, and photos are shuffled with a seeded PRNG. CI generates it into `public/` before each build, and the deploy workflow runs monthly. Fonts download into `emdash/.cache/`. The favicon is fixed (stacked prints) and lives in `public/`.

---

## Caching

| What | Cache |
|---|---|
| Media files (`/_emdash/api/media/file/…`) | Browser one year, immutable, plus Cloudflare's edge cache. File names are unique ids |
| Home, photo and series pages, `/data/*.json`, `/feed.xml` | Browser 60 seconds, for visitors only |
| Signed-in editors | No caching, so edits show at once |
| Gallery query | 30 seconds per Worker instance, skipped for signed-in editors |
| Public pages, `/data/photos-N.json`, `/feed.xml` | Cloudflare's Workers cache (`"cache"` in `wrangler.jsonc`, `cacheCloudflare()` in `astro.config.mjs`) keeps them an hour for signed-out visitors, then serves them stale for up to a day while a fresh copy renders. Publishing or editing in the admin purges them by tag. Signed-in editors are never served or stored (`Vary: Cookie`, and `cacheForVisitors` turns caching off for them). `src/lib/visitor-cache.ts`. Not active in `npm run dev` |

Optional `PUBLIC_MEDIA_BASE` (a build-time env var) serves media from a public R2 domain instead of the Worker, which takes images off the Worker's request quota.

**Resized copies.** With `PUBLIC_IMAGE_RESIZING=on` (the deploy workflow sets it from the `IMAGE_RESIZING` repository variable), each photo carries `url.thumbSet` (400 and 600px, then the 800px thumbnail) and `url.displaySet` (800, 1200 and 1600px, then the stored file) as `srcset`s of `/cdn-cgi/image/width=…,format=auto,quality=85,onerror=redirect/<file>` URLs (`resizedUrl` in `src/lib/shape.ts`). The browser picks the smallest copy that is sharp at its screen size and pixel density, so large and retina screens still get the stored files. Front-end scripts set them through `GalleryCore.setImage`. It needs Images → Transformations enabled on the zone (otherwise every resized URL 404s). The Free plan includes 5,000 unique transformations a month (format and quality don't count), about 650 for the current library; past the quota, or on any failure, `onerror=redirect` serves the stored file. Media from another host (`PUBLIC_MEDIA_BASE`) is never resized.

---

## Runtime and deploy

| Concern | Detail |
|---|---|
| Hosting | Cloudflare Worker `memories`, custom domain `photos.thedataareclean.com` |
| Storage | D1 `memories`; R2 `memories-media` (public copies); R2 `photos` (private originals and database backups) |
| Deploy | `.github/workflows/emdash-deploy.yml`, by hand or monthly. Merging to `main` does not deploy |
| Backup | `.github/workflows/emdash-backup.yml`, monthly D1 export to `photos/backups/d1/` |
| Node | 22 |
| Size limit | Workers Free allows 3 MB gzip. The Worker is about 2.4 MB because the admin ships English only (`admin.locales`) |
| Request limit | Workers Free allows 100,000 requests a day |
| Sign-in | Passkeys, set up on first visit to `/_emdash/admin`. API tokens for scripts are created in the admin |
| Sitemaps | Off. The site is unindexed (`robots.txt` and a `noindex` meta tag) |
