# COMMANDS.md — Memories Gallery

All commands, copy-paste ready. Run them from `emdash/` unless noted. See [CLAUDE.md](CLAUDE.md) for when to use each.

---

## Task table

| Task | Command |
|---|---|
| Install | `npm install` |
| Dev server (http://localhost:4321) | `npm run dev` |
| Build | `npm run build` |
| Run tests | `npm test` |
| Regenerate OG image from the live photos | `npm run gen:og` |
| Same, from another site | `SITE_URL=http://localhost:4321 npm run gen:og` |
| Regenerate the photo and series link cards (`public/og/`, and rewrites `src/lib/og-cards.json`; don't commit that file's changes) | `npm run gen:cards` |
| Build and deploy to Cloudflare | `npm run deploy` (needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`) |
| Check Worker size (limit 3 MB gzip on Workers Free) | `npx wrangler deploy --dry-run --outdir /tmp/dry` — read the `gzip:` line |
| Export the database by hand | `npx wrangler d1 export memories --remote --output memories.sql` |

Local state (database, media, originals) lives in `emdash/.wrangler/state`. Delete it to start over.

---

## GitHub workflows

| Workflow | When it runs | What it does |
|---|---|---|
| `emdash-deploy.yml` | By hand (Actions → Run workflow), and monthly on the 1st at 06:00 UTC | Tests, generates the OG image, builds, deploys the Worker |
| `emdash-backup.yml` | By hand, and monthly on the 2nd at 05:00 UTC | Exports the D1 database to the private `photos` R2 bucket under `backups/d1/` |

Merging to `main` does not deploy. Run the deploy workflow when you want a change live.

Repository settings the workflows use:

| Kind | Name | Purpose |
|---|---|---|
| Secret | `CLOUDFLARE_API_TOKEN` | Edit Workers, D1 and R2 |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare account |
| Variable | `EMDASH_SITE_URL` | Optional. Where the OG image generator reads photos from. Defaults to the live site |

---

## Release tagging

```sh
git tag -a v1.2.3 -m "Brief description"
git push origin v1.2.3
```

Never tag content changes. See [CHANGELOG.md](CHANGELOG.md) for version bump rules.

---

## Notes

- Raw originals are stored at `originals/<media-id>/<file name>` in the private `photos` bucket. Never make that bucket public.
- The D1 export holds account emails and session data. The repo is public, so keep exports in the private bucket, never in an artifact or a commit.
- Local admin sign-in without a passkey: `/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin` (dev server only).
