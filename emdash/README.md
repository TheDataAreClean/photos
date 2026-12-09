# Memories (EmDash site)

The gallery at photos.thedataareclean.com. [EmDash](https://github.com/emdash-cms/emdash) is an Astro CMS with an admin at `/_emdash/admin`. It runs on Cloudflare Workers with D1 (database) and R2 (files). `npm run dev` runs the same bindings locally, with state in `.wrangler/`. Architecture: [../APP.md](../APP.md). Commands: [../COMMANDS.md](../COMMANDS.md).

## Run it

```sh
npm install
npm run dev                 # http://localhost:4321
```

Open http://localhost:4321/_emdash/admin and finish setup, or, locally only,
http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin.
The schema in `seed/seed.json` is applied on the first request. To start over, stop the server and delete `.wrangler/state`.

## Adding a photo

Photos → new entry. The `Photo` field uses the `memories:photo-upload` widget from `plugins/memories`. Choosing or dropping a photo:

1. reads its EXIF in the browser (never the location),
2. redraws it through a canvas at 2400px wide at most, which drops every metadata block (GPS included),
3. burns in the watermark (18% width, bottom-right, 1.8% margin),
4. uploads the cleaned JPEGs and an 800px thumbnail. The raw original goes only to the private `photos` bucket.

On save, blank EXIF fields (`date_taken`, `camera`, … `iso`) fill from the photo's EXIF. Clear a field to get the EXIF value back; `0` counts as a value. The slug follows `YYYY-MM-DD-title` while it is auto-generated, and typing your own slug stops that. HEIC decodes only in Safari; elsewhere export a JPEG first.

## Deploy

Actions → **EmDash deploy** → Run workflow (also runs monthly on the 1st, to refresh the OG image). Merging to `main` does not deploy. Needs the secrets `CLOUDFLARE_API_TOKEN` (edit Workers, D1, R2) and `CLOUDFLARE_ACCOUNT_ID`. The optional variable `EMDASH_SITE_URL` sets where the OG image reads photos from, and defaults to the live site.

Cloudflare resources: Worker `memories`, D1 `memories`, R2 `memories-media` (public copies) and `photos` (private originals; never make it public). The custom domain is set on the Worker in the Cloudflare dashboard.

## Backup

Actions → **EmDash backup** (also monthly on the 2nd) exports the database to `photos/backups/d1/memories-<date>.sql` in the private bucket. The photo files already live in R2. To restore, create a fresh D1 database and run `npx wrangler d1 execute memories --remote --file memories-<date>.sql`.

## Scripts and API tokens

Sign in, then create an API token in the admin for scripts. Give it the scopes it needs, set a short expiry, and delete it when done.

## Notes

- `npm test` runs the unit tests (EXIF formatting, gallery shaping).
- Optional `PUBLIC_MEDIA_BASE` serves media from a public R2 domain, which bypasses the Worker's request quota.
- Public pages are cached 60 seconds and media immutably. Signed-in editors always see fresh data.
- Sidebar items the site doesn't use are hidden via `admin.hiddenNavItems` in `astro.config.mjs`.
- EmDash sitemaps are off (`src/middleware.ts`); the site is unindexed.
