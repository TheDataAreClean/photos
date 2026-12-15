# CHANGELOG

Reverse chronological. Append-only — no roadmap or ideas here (those live in [FUTURE.md](FUTURE.md)).

**Version bump policy:** MAJOR — visual redesign or change in site concept. MINOR — new feature. PATCH — bug fix, docs update, config/CI change. Never bump for content commits (photo syncs, sidecar edits).

---

## UNRELEASED

Nothing yet.

---

## 2026-12-15 (v5.1.0)

The admin for photos and series is rebuilt around how it is used: upload with a review step, a photo grid, one series editor, series that read the same everywhere. Link cards and richer meta tags for every photo and series, a faster feed, self-hosted fonts, security headers and an accessibility check come with it.

**Added**
- **Upload photos** admin page: choose or drop many photos; each is cleaned (location removed, watermark) and uploaded in the background while you review its title, caption, order and cover, choose a series (or a new one) and tags, then press Publish or Save as drafts. Nothing is saved as a photo before that; removed or abandoned uploads delete their files. Camera file names (`DSCF4412`) are not used as titles. Shows a preview, size and progress per photo with Retry, remembers the last series, and warns before the tab closes
- **Photo grid** admin page: thumbnails with series and draft badges, filters (drafts, not in a series, each series), search, and add to series, add tags and publish on selected photos
- **Photos strip** on a series' edit page: thumbnails with drag or arrows to reorder, ★ for the cover, remove, and add photos; it replaces the Cover Photo, Photos (ordered) and Photo order controls
- **Series panel** on a photo's edit page, also on an unsaved photo (applied on first save) and on drafts. Every admin screen reads series membership from one place (`membership.ts`), so they agree; the dashboard's **Latest uploads** widget shows each photo's series
- Link cards: each photo and series gets its own 1200×630 `og:image` (a print with the monthly card's border and vignette, the title, date or series name, and the handle), drawn in the deploy workflow by `scripts/gen-photo-cards.mjs` (`npm run gen:cards`). `src/lib/og-cards.json` lists which card matches which photo; a photo added or edited since the last deploy shares the photo itself until the next deploy
- Deploy on publish: publishing a photo or series starts the deploy workflow through the GitHub API (Memories plugin `content:afterPublish`), so its link card is made within minutes. Needs a GitHub token in the plugin settings; without one nothing changes. Deploys queue instead of cancelling a running one
- `npm run check:a11y` scans the home and 404 pages with axe at 1440 and 390 wide

**Changed**
- Per-photo meta tags: the title is the photo's title (else its date), joined to the site title with " | "; the description is the caption (else date, series and camera). `og:image:width` and `og:image:height` are the photo's real size, and `og:image:type`, `og:image:alt`, `twitter:image:alt` and `og:locale` are added. Photo pages emit `article:published_time`, `article:modified_time`, `article:author`, `article:section` (the series) and `article:tag`; series pages are shared with their cover photo. An SEO-panel title or description overrides the generated one. No location data is read; the site stays `noindex`
- The photo form folds its eight camera fields into one "Camera details" line with Edit; choosing a photo fills the blank title and camera fields at once
- Media and Calendar are hidden from the admin menu
- Photo files are filed in media-library folders ("Photos", "Photos: download copies", "Photos: thumbnails")
- The Atom feed lists the latest 50 entries (was 15)
- The working rules are in `AGENTS.md`; `CLAUDE.md` imports it. The pre-push checklist and release steps are in `.claude/skills/release/SKILL.md`; release headings read `## date (vX.Y.Z)`; `scripts/release-notes.sh` prints a version's block as release notes
- Pull requests are checked (tests, build, Worker size under 3 MiB) by `.github/workflows/check.yml`; Dependabot opens one grouped npm PR and one Actions PR a month; Node is pinned to 24 in `emdash/.nvmrc`; `.editorconfig` records the indent per file type
- The deploy workflow checks the Worker size before deploying and requests the home page afterwards

**Fixed**
- Feed entries are dated by when the photo was published, not when it was taken, and the newest uploads come first
- The Atom feed has its own `<updated>` timestamp first (newest entry change); it was the first photo's date taken
- Accessibility: low-contrast footer, empty-gallery and series hint text, the view toggle outside any landmark, a 404 with no `<main>`, and the closed series viewer staying in the accessibility tree (now `visibility: hidden` until opened)

**Performance**
- Large photos upload faster: the thumbnail is made from the resized image, and the original uploads alongside the two copies
- Smart Placement runs the Worker near the D1 database (North America) instead of near the editor; each admin database call used to cross an ocean from India
- The text fonts and the four icons are served from `emdash/public/fonts/` (latin woff2, `font-display: swap`; the icon font is subset to 59 KB) instead of Google Fonts, so pages make no third-party request. A new icon needs the subset rebuilt

**Security**
- Every response carries security headers (HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` and a CSP that limits framing, `<base>`, plugins and form targets; scripts and styles are not restricted yet) from `src/middleware.ts` and `src/lib/headers.ts`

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
