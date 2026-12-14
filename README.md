# Memories

A photography gallery for @thedataareclean at photos.thedataareclean.com. Built on [EmDash](https://github.com/emdash-cms/emdash) (an Astro CMS) and run on Cloudflare Workers, with D1 for content and R2 for photos. Photos are added and captioned in the browser, at `/_emdash/admin`.

The site lives in [`emdash/`](emdash/). Everything else in the repo is documentation and CI.

The previous version, a static Eleventy site on GitHub Pages, is in git history: commit `1e862d2` (the tag `eleventy-final`, if it exists). It holds the sidecar, series and importer code.

---

## Quickstart

```sh
cd emdash
npm install
npm run dev        # → http://localhost:4321
```

Local admin sign-in (dev only): http://localhost:4321/_emdash/api/setup/dev-bypass?redirect=/_emdash/admin

Full command reference: [COMMANDS.md](COMMANDS.md). Operating notes: [emdash/README.md](emdash/README.md).

---

## Folder map

| Path | What's here |
|---|---|
| `emdash/` | The site: pages, the photo-upload plugin, seed schema, Worker config |
| `emdash/public/` | Stylesheets, gallery scripts, images, favicons, robots.txt |
| `emdash/plugins/memories/` | Admin plugin: photo upload widget (strips GPS, watermarks) and EXIF auto-fill |
| `emdash/seed/seed.json` | Collections (photos, series), tag taxonomy, site settings |
| `emdash/scripts/` | Monthly OG image generator |
| `.github/workflows/` | `emdash-deploy.yml` (deploy) and `emdash-backup.yml` (D1 export) |

---

## Adding a photo

Sign in at `/_emdash/admin`, open Photos, add a new entry and choose the image. The browser removes the location data, adds the watermark and uploads the cleaned copies. The raw original goes to a private bucket. Camera, lens and date fill in from the photo when you save. Details in [emdash/README.md](emdash/README.md).

---

## Docs

| File | Contents |
|---|---|
| [README.md](README.md) | This file |
| [APP.md](APP.md) | Architecture, data model, design system, deploy model |
| [COMMANDS.md](COMMANDS.md) | All commands, copy-paste ready |
| [CHANGELOG.md](CHANGELOG.md) | Version history |
| [FUTURE.md](FUTURE.md) | Ideas backlog |
| [AGENTS.md](AGENTS.md) | Rules, traps and checklists for AI agents and contributors |
| [CLAUDE.md](CLAUDE.md) | Imports AGENTS.md; Claude-specific notes |
| [.claude/skills/release/SKILL.md](.claude/skills/release/SKILL.md) | Pre-push checklist and release steps |
