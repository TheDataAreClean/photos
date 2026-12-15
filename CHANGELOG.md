# CHANGELOG

Reverse chronological. Append-only — no roadmap or ideas here (those live in [FUTURE.md](FUTURE.md)).

**Version bump policy:** MAJOR — visual redesign or change in site concept. MINOR — new feature. PATCH — bug fix, docs update, config/CI change. Never bump for content commits (photo syncs, sidecar edits).

---

## UNRELEASED

Nothing yet.

---

## 2026-12-15 (v5.7.1)

The feed shows a series' description and keeps a series when its first photo is unpublished or deleted.

**Fixed**
- A series in the feed shows the series' own description instead of its first photo's caption, and its cover photo (else its first published one)
- A series no longer drops out of the feed when its first photo is unpublished or deleted: it stays for as long as any of its photos is published, dated by its earliest published photo so readers don't see it again as new
- "View all N photos" in the feed counts only published photos, and a one-photo series says "View this series"

---

## 2026-12-15 (v5.7.0)

The gallery loads faster from far away: smaller photo copies, cached pages and cached fonts and scripts.

**Added**
- Smaller copies of photos for smaller screens and slower connections: the grid, lightbox, series viewer and photo pages offer Cloudflare-resized copies (AVIF or WebP) through `srcset`, and each browser picks the smallest one that stays sharp. Large and retina screens still get the full files, and the download button always gives the full file. Off until the `IMAGE_RESIZING` repository variable is set to `on`
- Public pages, scroll data and the feed are kept at Cloudflare for visitors (an hour, then refreshed in the background; changes in the admin purge them), so the home page no longer rebuilds from the database for every visitor (0.8 to 2.9 s before the first byte from India, down to about 0.3 s once cached). Signed-in editors always get fresh pages

**Fixed**
- Icons, fonts, stylesheets and scripts were re-checked with the server on every page view (`max-age=0`), about 20 round trips that are slow from India. `public/_headers` now caches fonts for a week and stylesheets and scripts for 10 minutes (then refreshed in the background). The icon font and VT323 are preloaded with the page, so icons no longer wait for the stylesheet before they appear

**Changed**
- Release policy: only major versions (`vX.0.0`) get a GitHub release; minor and patch versions are tags only. AGENTS.md, CLAUDE.md and the release skill say so

---

## 2026-12-15 (v5.6.1)

The photo viewer no longer slides under Safari's bottom bar on iPhone, and the page behind it no longer scrolls.

**Fixed**
- With the photo viewer open on a phone, the page behind it could still scroll. The page is now locked at every width, and the viewer and the series overlay stop scroll from passing through to it (`overscroll-behavior: contain`); closing the viewer from the series overlay leaves the page locked for the overlay
- On iOS Safari the bottom of the photo viewer and of the photo page (the tabs and prev/next) sat behind the browser's bottom toolbar. The mobile height was `100dvh` followed by a `100vh` "fallback", and the later rule won everywhere, so the viewer was as tall as the page with the toolbar hidden. The fallback now comes first, so browsers that know `dvh` use it

---

## 2026-12-15 (v5.6.0)

Link cards show the description, the series card is the gallery's folder, and the card fonts no longer depend on a download.

**Changed**
- Photo link cards read series (when there is one), title, description, then the date. The description is the caption, at most three lines
- Series link cards are the gallery's folder: three prints peeking out of a kraft-paper folder with its grain, tab and fold lines, and the description, title, photo count and *series* badge on its face
- The print edge on every card (photo, series folder and the monthly home card) is the site's aged-paper tone `#ddd6cc` and thinner (7px; 5px on the folder's prints), where it was 12px cream
- A long series name or camera line on a photo card is cut with an ellipsis instead of running into the print
- Card signatures include the description, so editing a caption makes a new card at the next deploy
- `seriesDescription` is part of each series member in the gallery data

**Fixed**
- Card fonts come from the woff2 files in `public/fonts/`, not from GitHub or Google at deploy time, so a failed download can no longer leave a card in a system font. Regular weight was also drawing as Medium; it now has its own family name. With a font missing, no cards are made and pages share the photo. AGENTS.md's font trap says so

---

## 2026-12-15 (v5.5.0)

The admin for photos and series is rebuilt around how it is used: upload with a review step, a photo grid, one series editor, and series that read the same on every screen. Replaces the bulk upload page and Photo order panel of v5.2.0.

**Added**
- **Upload photos** is now a review page. Choose or drop photos; each is cleaned (location removed, watermark, private original) and uploaded in the background, two at a time, while you edit its title and caption, set its order (arrows) and cover (★), choose a series (existing, or "New series…") and tags for all, then press **Publish** or **Save as drafts**. Nothing is saved as a photo before that. Removing a photo, or leaving the page, deletes its uploaded files, so the media library collects no orphans. Camera file names (`DSCF4412`, `IMG_1234`, `PXL_…`) are not used as titles: the field stays blank and the photo is saved as "Untitled". Per photo: a preview, size, date and camera, a progress bar and a Retry link. The page remembers the last series and warns before the tab closes
- **Photo grid** admin page: every photo as a thumbnail with its series and a Draft badge; filters (All, Drafts, Not in a series, one chip per series), title search, and actions on the selected photos: add to a series (or a new one), add tags, publish
- **Photos strip** on a series' edit page: the photos as thumbnails with drag or arrows to reorder, ★ to set the cover, ✕ to remove, and "Add photos" (photos not in any series). Saved straight away. It replaces the form's Cover Photo and Photos (ordered) fields (hidden) and the Photo order panel, so there is one control for each job. Removing the cover hands it to the next photo; adding to a series with no cover sets one
- **Series panel** on a photo's edit page also works on an unsaved photo (the choice is applied on the first save, and only to a photo created after it was made) and on drafts
- `membership.ts`: the one place that works out which photos are in which series. The upload page, photo grid, photo panel, series strip and the dashboard's **Latest uploads** widget (which now shows each photo's series and links to the grid) all use it, so they always agree
- A **Camera details** line on the photo form: the eight camera fields fold into one summary with an Edit button (still saved with the form)
- `text.ts`: `isCameraName` and `titleHint`, with tests

**Changed**
- Media and Calendar are hidden from the admin menu (raw files added through the media library skip the location removal). Hiding Ownership, Bylines and SEO in the photo sidebar is a per-user choice in Settings → Sidebars
- The plugin's screens carry their own styles (`ui.tsx`), because the admin's stylesheet is fixed and layout classes the plugin invents are not in it
- The deploy workflow generates the link cards first and builds once (the build, size check and deploy used to build twice)
- Removed: "Tidy existing uploads" (a one-time job; the media library is hidden)

---

## 2026-12-15 (v5.4.0)

Link cards: every photo and series gets its own preview image, and publishing starts the deploy that makes it.

**Added**
- Each photo and series gets its own 1200×630 `og:image`: a print with the monthly home card's 12px cream border and vignette, the title, the date or series name, and the handle. Layouts E to H from the mock: landscape prints sit on the right with the text on the left, portrait prints go on either side, square prints go left. The tilt comes from a hash of the slug, so a photo keeps its card
- `scripts/gen-photo-cards.mjs` (`npm run gen:cards`) draws the cards in the deploy workflow into `public/og/` (git-ignored); the Worker draws nothing. `src/lib/card-layout.ts` holds the layout, card text and signatures (unit-tested). `src/lib/og-cards.json` (committed empty, rewritten in CI) lists each card's signature, so a page uses its card (`?v=<signature>`) only while the photo still matches; a photo added or edited since the last deploy shares the photo itself until the next deploy
- Deploy on publish: publishing a photo or series starts the deploy workflow through the GitHub API (Memories plugin `content:afterPublish`, `src/deploy.ts`, tests in `deploy-hook.spec.mjs`). Needs a fine-grained GitHub token (this repository, Actions: Read and write) in the plugin settings; without one nothing changes. A failure is logged and never blocks publishing

**Changed**
- Deploys queue instead of cancelling a running one (a cancelled `wrangler deploy` could be left half done)

---

## 2026-12-15 (v5.3.0)

Better meta tags for photo and series pages.

**Changed**
- The page title is the photo's title, else "Photo from <date>", joined to the site title with " | "; the description is the caption, else the date, series and camera line. A title or description set in the admin's SEO panel overrides both
- `og:image:width` and `og:image:height` are the photo's real size (they were fixed at 1200×630); added `og:image:type`, `og:image:alt`, `twitter:image:alt` and `og:locale`
- Photo pages add `article:published_time`, `article:modified_time`, `article:author`, `article:section` (the series) and `article:tag`
- Series pages are shared with their cover photo
- Built in `src/lib/shape.ts` (unit-tested) and rendered by `Base.astro`. No location or GPS is read (a test covers this); the site stays `noindex`

---

## 2026-12-15 (v5.2.1)

**Fixed**
- Feed entries are dated by when the photo was published, not when it was taken: a photo taken long ago but posted today now sits at the top of the feed. The feed orders by publish date (`feedEntries` in `shape.ts`); the grid still sorts by capture date. The Atom `<updated>` stays the later of published and last edit

---

## 2026-12-15 (v5.2.0)

Bulk upload, series from the photo page, and tidier media.

**Added**
- **Upload photos** admin page: many photos at once, optionally into an existing or new series (file-name order, first photo as cover), published in one step; a taken slug gets `-2`, `-3`. Shows a preview, size and progress bar per photo with a Retry link, remembers the last series and publish choice, warns before the tab closes mid-upload, links to the series afterwards, and adds the same tags and caption to all saved photos
- A **Series** panel on a photo's edit page to add the photo to a series or take it out
- A **Photo order** panel on a series' edit page (drag or arrows) and a **Latest uploads** widget on the dashboard

**Changed**
- Photo files are filed in media-library folders ("Photos", "Photos: download copies", "Photos: thumbnails"); "Tidy existing uploads" moves older ones
- Choosing a photo fills the form's blank title and camera fields straight away
- The Atom feed lists the latest 50 entries (was 15) and has its own `<updated>` timestamp first (newest entry change); it was the first photo's date taken

**Performance**
- Large photos upload faster: the thumbnail is made from the resized image, and the original uploads alongside the two copies instead of after them
- Smart Placement runs the Worker near the D1 database (North America) instead of near the editor; each admin database call used to cross an ocean from India

**Fixed**
- A failed publish no longer deletes a saved photo's files; duplicate files in one selection are skipped; slug and text helpers live in one tested file

---

## 2026-12-15 (v5.1.0)

Site standard rollout: checks, docs, security headers, self-hosted fonts and an accessibility scan.

**Added**
- Pull requests are checked (unit tests, build, Worker size under 3 MiB) by `.github/workflows/check.yml`; Dependabot opens one grouped npm PR and one Actions PR a month; Node is pinned to 24 in `emdash/.nvmrc` for every workflow; `.editorconfig` records the indent per file type
- `AGENTS.md` holds the working rules (the cross-tool convention); `CLAUDE.md` imports it (`@AGENTS.md`) and keeps only Claude-specific notes. The pre-push checklist and release steps are in `.claude/skills/release/SKILL.md`; release headings read `## date (vX.Y.Z)`; `scripts/release-notes.sh` prints a version's block as GitHub release notes
- Every response carries security headers (HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and a CSP that limits framing, `<base>`, plugins and form targets; scripts and styles are not restricted yet) from `src/middleware.ts` and `src/lib/headers.ts`; three unit tests
- `npm run check:a11y` scans the home and 404 pages with axe at 1440 and 390 wide

**Changed**
- The deploy workflow checks the Worker size before deploying and requests the home page afterwards
- `CLAUDE.md` follows the site standard's shape (quick facts, before you push, traps, triggers, constraints, standard, releases)

**Performance**
- The text fonts (VT323, IBM Plex Mono and Sans, Schoolbell) and the four icons are served from `emdash/public/fonts/` (latin woff2, `font-display: swap`; the icon font is subset to casino, dashboard_2, info and photo_prints, 59 KB) instead of Google Fonts, so pages make no third-party request. A new icon needs the subset rebuilt

**Fixed**
- Accessibility: low-contrast footer, empty-gallery and series hint text, the view toggle sitting outside any landmark, a 404 with no `<main>`, and the closed series viewer staying in the accessibility tree (it is now `visibility: hidden` until opened)

---

## 2026-12-09 (v5.0.0)

**Breaking**
- **Migrated to EmDash.** The gallery now runs on EmDash CMS (Astro) on Cloudflare Workers, D1 and R2 at photos.thedataareclean.com, replacing the Eleventy build and GitHub Pages. Photos and captions are edited in the admin at `/_emdash/admin` (passkey sign-in); content lives in the database and R2, not in git. Design, scripts, feed and photo URLs are unchanged, and old `/photos/<id>@800.webp` and `@2400.avif` image URLs redirect to the new media files.
- **Retired:** the Eleventy build, the GitHub Pages deploy, sidecar and series files, the R2 sync and launchd publish scripts, the Sveltia CMS admin, and the old `src/`, `build/`, `_data/`, `scripts/`, `test/` folders. The last Eleventy version is commit `1e862d2` (tag `eleventy-final`). The shared `sveltia-cms-auth` Worker stays, because `musings` uses it.

**Added**
- Upload widget (`emdash/plugins/memories`): strips GPS and burns in the watermark in the browser, sends the raw original to the private `photos` bucket through `/api/originals`, fills blank EXIF fields on save, and keeps the `YYYY-MM-DD-title` slug.
- Deploy workflow (`emdash-deploy.yml`, manual and monthly) and monthly D1 backup (`emdash-backup.yml`) written to the private bucket. The backup skips the search-index tables, which D1 cannot export.
- `/admin` redirects to `/_emdash/admin`.
- Edge and browser caching (media immutable for a year, public pages 60 s), a 30 s gallery cache per Worker, tags in the feed, unit tests (`npm test` in `emdash/`), and an English-only admin to fit the Workers Free size limit.
- Dependency upgrades: EmDash 1.7.1, Astro 7.4.14, Wrangler, sharp 0.35, canvas 1.2.

**Changed**
- Code review: the photo viewer markup is one shared component (`src/components/Lightbox.astro`) instead of two copies, the series-card and chunk-loading helpers moved into `gallery-core.js` instead of three copies, and stale Eleventy comments were removed.
- Design tokens: the last hardcoded font sizes use `--text-sub` and `--text-xl`, and the grid fade and postcard flip timings are now `--dur-fade`, `--dur-flip` and `--ease-flip`.
- Feed: captions, tags and camera names are HTML-escaped, so a caption containing `<` or `]]>` can no longer break the feed or inject markup.
- `/api/originals` streams the upload into R2 instead of buffering up to 40 MB in the Worker, and now answers 411 when the length is missing.
- Docs: README, APP, CLAUDE, COMMANDS and FUTURE rewritten for EmDash.

---

## 2026-09-02 (v4.0.1)

- **Fix:** Sveltia CMS `/admin` now shows real photo thumbnails. New `image:` sidecar frontmatter field (the published `/photos/{id}@800.webp` thumbnail URL, deterministic from filename) wired into `sidecarStub()`/`backfillExifLines()` the same way EXIF fields are, plus a one-off backfill across all 112 existing sidecars. Previously the CMS had no working image at all — the caption body's `![](../local/{id}.jpg)` embed is unreachable from Sveltia since `local/` is gitignored.
- **Fix:** `config.yml`'s per-collection `slug:` option must be a string template, not an object — the site-wide `encoding`/`clean_accents` object belongs at the top level instead (moved there). Sveltia rejected both collections with "The slug option must be a string" until this was corrected.

---

## 2026-09-02 (v4.0.0)

- **Add:** Sveltia CMS admin UI at `/admin` for editing photo sidecars and series metadata from a browser, without touching files directly. Commits straight to `main`, authenticated via GitHub OAuth through the shared `sveltia-cms-auth` Cloudflare Worker (same one `musings` uses — see APP.md). Scoped to editing existing `sidecars/*.md`/`series/*.md` only; new photos still go through `local/` → R2 → auto-rename as before.

---

## 2026-08-31 (v3.0.0)

**Breaking**
- **Glass retired as a data source entirely — one unified `local.js` pipeline now, no more third-party CDN dependency.** `build/sources/glass.js` and five supporting scripts deleted; `config.js`'s `glass:` block, `deploy.yml`'s Glass CI steps/weekly cron/`GLASS_TOKEN`, and the "Glass" link button in the UI all removed. The 112 Glass originals were copied into `local/` and now flow through the same pipeline as everything else.
- **Every previously-Glass-sourced photo's URL changed**: `/photos/YYYY-MM-DD-glass-slug/` → `/photos/YYYY-MM-DD-slug/` (the `-glass-` infix dropped from IDs; local photo IDs unaffected). No redirects were set up for the old links.
- **Repo moved out of the Obsidian vault** to a plain directory (`~/Documents/thedataareclean/photos`) — Obsidian is no longer required to edit sidecars. `Templates/New Photo.md` replaced by root-level [`TEMPLATE.md`](TEMPLATE.md); README/APP docs reworded to drop Obsidian-specific framing (the underlying design — flat EXIF fields, standard Markdown embeds — was already editor-agnostic).

**Pipeline**
- Cloudflare R2 now backs up `local/` originals and is what CI builds from (`local/` is gitignored, so a fresh checkout has nothing without it). `npm run sync:r2` pushes new originals up; `downloadMissing()` pulls them into CI; both no-op silently without R2 env vars.
- `npm run publish:local`, also run every 20 min via a new launchd agent, backs up new originals to R2 then commits + pushes `sidecars/` — the push triggers the normal CI deploy.
- `npm run rename-photo -- <old-id> <new-id> --apply` — new, and now the only safe way to rename a live photo's slug (renames image + sidecar + any `series/*.md` reference together; renaming the sidecar alone silently orphans it).
- `glass-sidecars/` renamed to `sidecars/` — single home for every photo's caption/EXIF file regardless of source. EXIF fields are flat top-level frontmatter properties, not nested, and fall back live to the photo's real EXIF when left blank.
- EXIF auto-backfill: a sidecar's still-blank EXIF/`dateTaken` fields are filled with the real extracted values the first time a photo is processed (scoped strictly to frontmatter, after a bug let it overwrite caption text — see Fixes).
- `url.display`/`url.download` now AVIF instead of WebP — smaller at comparable quality; every photo re-encoded once on the first build after this change.
- `gps` dropped from the EXIF object — was being silently exported into public JSON with nothing reading it.

**Fixes**
- CI could silently deploy a zero-photo site if R2 was misconfigured — `downloadMissing()`'s failure was only ever logged as a warning. Root-caused (three distinct failure modes: wrong bucket, a token scoped for List but not Get, a rotated credential) and documented so it's a one-step diagnosis next time.
- `scripts/publish-local.js` could crash outright on a bad/placeholder R2 credential, aborting its git commit+push step too — now fails soft. Its auto-commit also used to run a bare `git commit`, which could sweep in unrelated staged changes — now scoped to `sidecars/`, plus a pre-flight YAML validity check and a rebase-before-push retry.
- `backfillExifLines()` matched its "still blank" regexes against the whole sidecar file, not just the frontmatter — a caption line like `lens:` could get silently overwritten with real EXIF data. Now scoped to inside the frontmatter delimiters only.
- Two orphaned/duplicate sidecars removed (`2026-03-19-after.md`, `2025-09-21-morning.md`); a stale "fall back to what Glass provides" template comment corrected to EXIF across every sidecar; the dead `glassAutoId:` field removed from the 5 sidecars that still had it.
- `scripts/rename-local.js` still read/wrote sidecars from the old `local/` path after the pipeline moved them to `sidecars/`, silently orphaning any sidecar it touched — now derives both paths from `config.js`.

**Tests**
- First unit test coverage (`test/`, Node's built-in test runner, no new dependency) for slug generation, sidecar parsing/overrides, and EXIF backfill — wired into CI as a required step before every build.

---

## 2026-08-03 (v2.3.0)

- add: `src/robots.txt` (passthrough-copied to `dist/robots.txt`) disallows all crawlers, with named entries for GPTBot, ClaudeBot, Google-Extended, CCBot, and other AI training/retrieval bots — site is not meant to be indexed or used for LLM training
- add: `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet, noimageindex">` in `base.njk` head, applied to every page
- fix: `#lightbox::before` safe-area gradient fade removed from `lightbox.css` — `html { background-color: var(--bg) }` already fills the iOS safe-area zones, making the overlay redundant; stale references to it in `.lightbox__layout`/`.lightbox__close` comments and in `APP.md` cleaned up to match
- docs: `base.njk`'s pre-CSS-load inline background colours (`html` style attribute, `<style>` block, `theme-color` meta) cross-referenced with `--bg` in `base.css` via comments — these can't reference the CSS token itself since they paint before the stylesheet loads, so a comment now flags that all four must be updated together

---

## 2026-08-02 (v2.2.8)

- fix: `local/*` added to `.gitignore` (keeping `local/.gitkeep`) — original source photos carry unstripped GPS/EXIF before the build pipeline processes them; a broad `git add` could otherwise commit raw location data to this public repo

---

## 2026-08-01 (v2.2.7)

- fix: `fetchGlass()` in `glass.js` now creates `.cache/` before writing `glass-raw.json` — cold-cache CI runs (no prior `actions/cache` hit) failed the "Sync Glass API" step with `ENOENT` and aborted the whole deploy before Build/Upload/Deploy could run

---

## 2026-06-19 (v2.2.6)

- perf: non-critical CSS (`lightbox.css`, `photo-page.css`, `stack.css`, `series.css`) and Google Fonts now loaded async via `rel="preload" as="style"` with `<noscript>` fallbacks — reduces render-blocking resources
- fix: `cardForIndex()` live DOM lookup in `lightbox.js` replaces stale `cardEls[]` array snapshot
- fix: stack.js keydown listener stored by name for `removeEventListener` cleanup; `ResizeObserver` disconnects when page is hidden to avoid wasted work
- fix: `autoRename()` in `local.js` wraps `fs.rename` in try/catch — failure now warns and continues rather than crashing the build
- fix: glass.js image cache invalidated on sharp failure so corrupt cached files are re-downloaded next build rather than failing permanently
- perf: `Promise.all` for parallel prune calls in `_data/photos.js`
- perf: `gallery.js` `findIndex` uses `Math.min` spread instead of manual loop
- refactor: `buildExifDl(exif, className)` extracted as single implementation on `window.GalleryCore`; duplicate removed from `lightbox.js`
- refactor: `config.js` validates `SITE_URL` against http/https protocol before using it
- fix: `gallery.js` warns on missing `#gallery-root` instead of silently failing

## 2026-06-19 (v2.2.5)

- fix: background changed from wood-grain desk surface (`#251108` + SVG texture) to plain dark (`#111`) — safe-area zones (Dynamic Island, Liquid Glass browser bar) now fill naturally via `html { background-color: var(--bg) }` with no overlay required
- fix: `theme-color` set to `#000` — controls iOS status bar / Dynamic Island chrome colour
- fix: `body { overflow-x: clip }` — replaces `overflow-x: hidden` which can trap `position: fixed` children on iOS Safari
- fix: photo card edges smoother — `translateZ(0)` added to all card `transform` values, forcing GPU compositing and eliminating rotation aliasing
- fix: lightbox mobile edge fades now use literal `px` stops only — `env()` used directly as a gradient color-stop fails silently on iOS Safari and drops the entire `background` declaration
- chore: removed all `.fade-top`/`.fade-bottom` safe-area overlay machinery (divs, CSS, `viewport-fit=cover`) — superseded by the background approach

---

## 2026-06-14 (v2.2.3)

- chore: drift sweep renamed to `scripts/sweep-glass-drift.js` and extended to also check tags — flags Glass categories added after the sidecar's `tags:` were set, same non-blocking `::warning::` pattern as description drift

---

## 2026-06-14 (v2.2.2)

- chore: `scripts/sweep-glass-descriptions.js` runs on the weekly scheduled CI build — compares each sidecar's description body against Glass's current description and emits a non-blocking `::warning::` annotation if they've drifted (sidecar bodies are authoritative and never auto-overwritten)

---

## 2026-06-14 (v2.2.1)

- chore: bump `actions/upload-pages-artifact` from v3 to v5 — v3 runs on Node.js 20, which GitHub Actions deprecates June 16, 2026

---

## 2026-06-14 (v2.2.0)

- feat: Atom feed entries restructured for scanability — `<hr>` separators between description, capture date, camera/lens, and tags sections; 📆/📷/🏷️ icons on each section; tags now also rendered as visible `#tag` text (previously only `<category>` XML elements)
- chore: one-time script (`scripts/strip-title-periods.js`) to strip trailing periods from older auto-generated sidecar titles, matching the v2.0.0 title-generation change (text before first period, not first word)

---

## 2026-06-14 (v2.1.1)

- perf: Glass grid thumbnails now generated locally as `{id}@thumb.webp` (800px, q85, ~150KB avg) from the same cached original used for watermarking, instead of hotlinking Glass CDN's `image828x0` preset (400–630KB) — ~3.2x smaller, served same-origin

---

## 2026-06-14 (v2.1.0)

- feat: Glass `categories` are now pulled into `photo.tags` automatically, surfacing as `<category>` entries in the Atom feed
- feat: sidecar `tags:` field — auto-backfilled from Glass categories for existing photos and pre-filled for new ones; once present, the sidecar value is authoritative (same override pattern as `description`/`overrideExif`) and future Glass category changes won't overwrite it

---

## 2026-06-14 (v2.0.1)

- fix: series folder card's peek images now get `loading="eager"` + `fetchpriority="high"` when the folder lands in the first 4 grid slots, matching the priority regular cards already get — fixes slow-loading folder previews above the fold

---

## 2026-06-14 (v2.0.0)

- feat: series support — `series/*.md` files define a series (title, description, cover photo); photo sidecars tagged with `series:` + `seriesOrder:` fields
- feat: series folder card in the masonry grid — manila folder aesthetic with peeking photo prints; collapses all photos from a series into one card
- feat: series overlay — full-screen viewer (like lightbox) with thumbnail strip, prev/next, counter; opens from folder card; photo click opens existing lightbox
- fix: Glass ID generation — use text before first period as slug snippet so numbered series like "Gate #12." get unique IDs instead of colliding on "Gate"
- Gate series: 15 photos (#1, #5–#18) tagged as first series
- a11y: series page/overlay — fixed breadcrumb and title contrast, added missing `:focus-visible` styles across series cards, badges, and overlay controls (incl. keyboard-accessible thumbnail strip)
- fix: all `:hover` rules now wrapped in `@media (hover: hover)` (lightbox, stack, desk, photo-page, view-toggle, series)
- refactor: copy-link logic deduplicated into `GalleryCore.copyLink()`, with `execCommand` clipboard fallback for non-secure contexts
- perf: `will-change` hints on lightbox FLIP/zoom and stack-view transitions
- perf: faster local photo processing — single sharp pipeline reused for metadata + thumb + display via `.clone()`
- perf: watermark resize result cached per target size instead of recomputed for every photo
- chore: OG image generator now reads title/subtitle/attribution/cache dir from `config.js` instead of hardcoded duplicates
- chore: stale Glass image/hidden-post cache entries pruned automatically each build
- a11y: photo page primary image gets `decoding="async" fetchpriority="high"`

---

## 2026-05-09 (v1.4.2)

- infra: weekly Monday CI cron to pick up Glass edits and new photos; scheduled runs skip deploy when no sidecars changed

---

## 2026-04-24 (v1.4.1)

- fix: photo permalink pages now centred on wide screens (`margin: 0 auto`)
- fix: photo permalink pages missing meta-toggle — layout now matches lightbox (open by default, collapsible)
- fix: stray vertical line on lightbox ℹ icon strip — removed `border-left` from toggle button
- fix: masonry grid — heights now measured after column widths are set, preventing overlaps/gaps on resize
- fix: lightbox meta panel state now re-evaluated on orientation change (matchMedia listener)
- fix: stack view deck width now recalculates on resize/orientation change (ResizeObserver)

---

## 2026-04-24 (v1.4.0)

- feat: Atom feed at `/feed.xml` — 15 most recent photos, watermarked images, full description, EXIF line, "Captured [date]"
- feat: feed `<updated>` tracks sidecar file mtime — editing a description re-surfaces the entry in readers
- infra: `sidecarUpdatedAt` field on photo objects via `fs.stat()` in `glass.js` and `local.js`
- infra: explicit Glass sync step in CI before build; new sidecars auto-committed back to `main`
- docs: commit tagging policy — content/sync commits never get a version tag

---

## 2026-04-05 (v1.3.2)

- docs: OG image font download strategy documented in CLAUDE.md
- docs: CI system fonts trap — `@napi-rs/canvas` invisible text without `fonts-open-sans fonts-liberation`
- docs: `gen:og` script added to npm scripts
- fix: OG image text — correct font sizing, spacing, and bottom padding

---

## 2026-04-05 (v1.3.1)

- fix: build reliability — error handling improvements across the pipeline
- infra: GitHub Actions caching for `.cache/` directory

---

## 2026-04-05 (v1.3.0)

- feat: monthly OG image generation (`build/og-image.js`) — 6 layout templates, deterministic monthly seed, `@napi-rs/canvas`
- feat: stacked-prints favicon — variant 4 fixed design, pre-rendered to `src/images/`, copied at build time
- fix: OG image text missing in CI — install `fonts-open-sans fonts-liberation` via apt; Schoolbell + IBM Plex downloaded with GitHub release URL (primary) + Google Fonts fallback

---

## 2026-04-05 (v1.2.7)

- fix: safe-area edge fades (`.fade-top` / `.fade-bottom`) — two `position: fixed` elements, `z-index: 40`
- fix: all `:hover` rules wrapped in `@media (hover: hover)` — prevents iOS sticky-hover bug
- fix: lightbox animations — FLIP open/close, directional slide, zoom-from-thumbnail
- fix: header visibility on mobile

---

## 2026-04-04 (v1.2.6)

- fix: mobile lightbox alignment
- fix: Dynamic Island tint — `theme-color` darkened to match vignette edges
- fix: icon prominence in lightbox actions

---

## 2026-04-04 (v1.2.5)

- fix: mobile lightbox centering
- fix: scroll compositing artifacts

---

## 2026-04-04 (v1.2.4)

- perf: image preloading — adjacent photos on navigation, `pointerenter` on grid cards, `loading="eager"` + `fetchpriority="high"` on first 4 cards
- perf: `decoding="async"` on card images
- perf: `<link rel="preconnect">` to Glass CDN
- perf: `contain: layout style` on `.photo-card`; dynamic `will-change: transform` on hover
- perf: pseudo-element shadow technique — hover shadow transitions opacity only (compositor-only, no repaint)
- design: lightbox directional slide on prev/next (WAAPI, 260ms/300ms); zoom-from-thumbnail FLIP when card is visible
- a11y: improvements across lightbox and nav

---

## 2026-04-01 (v1.2.3)

- update: Glass slug derived from first word of description only — shorter, cleaner URLs
- update: sidecar body auto-strips the repeated title prefix on stub creation
- fix: flip-back button on photo cards
- fix: date stamp bleed-through on card back
- fix: sidecar newlines preserved on write

---

## 2026-03-31 (v1.2.2)

- fix: `viewport-fit=cover` restored so wood grain and vignette fill safe zones
- fix: lightbox mobile photo overflow
- fix: cross-fade on lightbox photo load
- fix: iOS safe area handling

---

## 2026-03-31 (v1.2.1)

- design: easing tokens updated
- fix: wrap nav on small screens
- fix: iOS Safari layout issues
- perf: shuffle timing, loading performance

---

## 2026-03-31 (v1.2.0)

- design: FAB view toggle refined — bare icon buttons, no labels, no background
- fix: swipe gesture reliability
- fix: attribution placement (header + masonry footer)
- design: casino icon for shuffle button

---

## 2026-03-31 (v1.1.1)

- design: lightbox info panel layout
- design: card tilt refinements
- design: stack navigation direction
- design: subtitle style

---

## 2026-03-31 (v1.1.0)

- feat: stack view — one photo at a time, WAAPI exit/enter transitions (~350ms), swipe, keyboard ← →
- feat: stack chunk proximity trigger — fetches next chunk when within 5 photos of loaded count
- feat: shuffle mode — Fisher-Yates, localStorage persistence, `location.reload()` on toggle
- feat: three-button FAB view toggle (grid / stack / shuffle), `aria-pressed`, localStorage state
- design: design system cleanup — CSS token consolidation

---

## 2026-03-29 (v1.0.0)

- feat: Eleventy 3.x gallery with GitHub Pages deploy workflow
- feat: masonry grid with JS layout, infinite scroll (60-photo chunks via `IntersectionObserver`)
- feat: lightbox with FLIP open/close animation (desktop) / fade (mobile)
- feat: per-photo permalink pages with Open Graph tags
- feat: Glass API pagination, slug generation, sidecar create/merge, watermarking
- feat: local photo processor — auto-rename by EXIF date + title, sharp resize, watermark
- feat: Markdown sidecar system — title, tags, EXIF overrides, description body
- feat: CSS design token system (`base.css`) — colours, type scale, fonts, durations
