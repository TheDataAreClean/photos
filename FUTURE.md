# FUTURE.md — Ideas backlog

Unshipped ideas only. No commands, no architecture, no completed items.

---

## NOW

Nothing urgent.

---

## NEXT

Nothing queued.

---

## LATER

**Smaller chunk size (30 instead of 60)**
Faster first-chunk inline paint. Trade-off: doubles JSON requests for the same total photo count. Only worth evaluating once total photo count consistently exceeds 60 and scroll performance becomes noticeable.

**Tag pages**
Render a filtered gallery per tag (e.g. `/tags/street/`). Needs: a tag page route, filtered photo arrays per tag, nav links. Tags are already stored on each photo (the `tag` taxonomy in EmDash).

**Lighter display images (AVIF)**
Display JPEGs are about 2 MB each; the old site served AVIF. The upload widget and the Worker's `IMAGES` binding could produce a smaller display file. Trade-off: encoding cost and browser support for the OG image.

**Serve media from a public R2 domain**
Set `PUBLIC_MEDIA_BASE` to a custom domain on the `memories-media` bucket so image traffic skips the Worker's 100,000 requests/day limit. Worth doing if traffic grows.

**Clean up replaced photos**
Replacing a photo's image leaves the old media files behind. A small admin or scheduled task could delete unreferenced media.
