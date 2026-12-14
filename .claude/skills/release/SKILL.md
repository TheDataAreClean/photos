---
name: release
description: Pre-push checklist and release workflow (version bump, changelog, tag, GitHub release) for the Memories gallery. Use before pushing or shipping a release.
---

## Pre-push checklist

### Build
- [ ] `cd emdash && npm test` — all unit tests pass
- [ ] `npm run build` — no errors
- [ ] `npm run check:size` — the Worker is under 3 MiB gzipped (Workers Free)
- [ ] Browser console clean — no JS errors, no 404s

[ ] `cd emdash && npm test` — all unit tests pass
- [ ] Gallery grid loads, masonry correct at desktop + mobile
- [ ] Lightbox opens (desktop: FLIP zoom; mobile: fade), prev/next/close, keyboard nav
- [ ] Lightbox close when card is off-screen: zoom-out fade (no squish/stretch)
- [ ] Infinite scroll loads the next chunk when there are more than 60 photos
- [ ] Per-photo pages load at `/photos/<slug>/`
- [ ] View toggle visible bottom-right, all three buttons work
- [ ] Grid ↔ stack switch persists across reload; shuffle works and toggles off cleanly
- [ ] Stack view: prev/next, keyboard ← →, swipe; counter reads `N / Total` and updates as chunks load
- [ ] Card flip (postcard back) works in grid and stack view
- [ ] Mobile: touch targets ≥ 44px, flip button visible without hover, swipe works
- [ ] `/feed.xml` opens cleanly and shows up to 50 entries
- [ ] Series folder card renders in the grid and opens the series overlay; closing restores focus; clicking a photo opens the lightbox
- [ ] Series page loads at `/series/<slug>/`
- [ ] If the upload widget changed: add a test photo with location on, and confirm the stored copy has no GPS, has the watermark, and the EXIF fields filled
- [ ] If dependencies changed: Worker still under 3 MB gzip

### Docs
- [ ] New npm script → COMMANDS.md; new field, binding or route → APP.md and `seed/seed.json`; new CSS token → APP.md's token table
- [ ] Anything a reader can see → CHANGELOG.md under UNRELEASED
- [ ] Shipped items removed from FUTURE.md

## Release workflow

Merging to `main` does not deploy: after merging a code change, run Actions → EmDash deploy.

1. **Version** (in the release PR): semver per the table below. Move UNRELEASED to a block headed `## YYYY-MM-DD (vX.Y.Z)` with a one-sentence summary, then bullets.
2. **Tag** (after it merges): `vX.Y.Z`, annotated, on the merge commit on `main`, message `vX.Y.Z`. Never tag a branch commit; never move or reuse a tag. Never tag content changes.
3. **Release:** title `vX.Y.Z`, notes are the CHANGELOG block verbatim, newest marked latest.

The sandbox can't push tags, so Claude gives cube these commands with the merge SHA filled in:

```sh
git checkout main && git pull
git tag -a vX.Y.Z <merge-sha> -m "vX.Y.Z" && git push origin vX.Y.Z
gh release create vX.Y.Z --title vX.Y.Z --notes-file <(scripts/release-notes.sh X.Y.Z) --latest
```

| Part | When to increment |
|---|---|
| MAJOR | Visual redesign or change in site concept |
| MINOR | New feature |
| PATCH | Bug fix, docs update, config/CI change |

**Commit convention:** `{Type}: {description}` — types: `Add` `Fix` `Update` `Refactor` `Docs` `Chore`.
