# COMMANDS.md — Memories Gallery

All commands, copy-paste ready. Run them from `emdash/` unless noted. See [AGENTS.md](AGENTS.md) for when to use each.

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
| Check Worker size (limit 3 MB gzip on Workers Free) | `npm run check:size` (a dry-run deploy; fails over 3072 KiB gzipped) |
| Accessibility scan (axe on the home and 404 pages at 1440 and 390; the dev server running; `CHROMIUM_PATH` if Playwright's browser isn't installed) | `npm run check:a11y` |
| Export the database by hand | `npx wrangler d1 export memories --remote --output memories.sql` |

Local state (database, media, originals) lives in `emdash/.wrangler/state`. Delete it to start over.

---

## GitHub workflows

| Workflow | When it runs | What it does |
|---|---|---|
| `emdash-deploy.yml` | By hand (Actions → Run workflow), and monthly on the 1st at 06:00 UTC | Tests, generates the OG image, checks the Worker size, deploys the Worker, requests the home page |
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

The version bump and changelog move ship inside the release PR; the tag comes after it merges. Full steps: [the release skill](.claude/skills/release/SKILL.md).

```sh
git checkout main && git pull
git tag -a vX.Y.Z <merge-sha> -m "vX.Y.Z" && git push origin vX.Y.Z
gh release create vX.Y.Z --title vX.Y.Z --notes-file <(scripts/release-notes.sh X.Y.Z) --latest
```

`scripts/release-notes.sh X.Y.Z` (repo root) prints one version's CHANGELOG block. Never tag content changes. See [CHANGELOG.md](CHANGELOG.md) for version bump rules.

---

## Notes

- Raw originals are stored at `originals/<media-id>/<file name>` in the private `photos` bucket. Never make that bucket public.
- The D1 export holds account emails and session data. The repo is public, so keep exports in the private bucket, never in an artifact or a commit.
- Local admin sign-in without a passkey: `/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin` (dev server only).
