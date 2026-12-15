import assert from "node:assert/strict";
import { test } from "node:test";

import {
	exposureLine,
	feedEntries,
	imageType,
	longDate,
	mediaUrl,
	photoPageMeta,
	plainText,
	resizedSrcset,
	resizedUrl,
	scriptJson,
	seriesPageMeta,
	seriesPhotos,
	shortDate,
	summary,
	toGalleryPhoto,
} from "../src/lib/shape.ts";

const photo = (extra = {}) => ({
	id: "entry1",
	image: {
		id: "m1",
		width: 2400,
		height: 1600,
		meta: {
			storageKey: "main.jpg",
			variants: { download: { id: "m2", storageKey: "dl.jpg" }, thumb: { id: "m3", storageKey: "th.webp" } },
		},
	},
	title: "Imitate",
	date_taken: "2026-03-21T10:00:00.000Z",
	camera: "Fujifilm X-T50",
	iso: 320,
	...extra,
});

test("a photo becomes the object the gallery scripts read", () => {
	const p = toGalleryPhoto("2026-03-21-imitate", photo());
	assert.equal(p.id, "2026-03-21-imitate");
	assert.equal(p.url.display, "/_emdash/api/media/file/main.jpg");
	assert.equal(p.url.download, "/_emdash/api/media/file/dl.jpg");
	assert.equal(p.url.thumb, "/_emdash/api/media/file/th.webp");
	assert.equal(p.aspectRatio, 1.5);
	assert.equal(p.dateTaken, "2026-03-21T10:00:00Z");
	assert.equal(p.exif.camera, "Fujifilm X-T50");
	assert.equal(p.exif.lens, null);
	assert.equal(p.exif.iso, 320);
});

test("media can come from another base URL", () => {
	assert.equal(toGalleryPhoto("a", photo(), "https://media.example.com/").url.display, "https://media.example.com/main.jpg");
	assert.equal(mediaUrl({ id: "x" }), "/_emdash/api/media/file/x");
	assert.equal(mediaUrl(null), "");
});

test("no variants falls back to the display file", () => {
	const p = toGalleryPhoto("a", photo({ image: { id: "m1", meta: { storageKey: "main.jpg" } } }));
	assert.equal(p.url.thumb, p.url.display);
	assert.equal(p.url.download, p.url.display);
});

test("an untitled photo gets alt text from its slug", () => {
	const p = toGalleryPhoto("2026-05-17-gate-1", photo({ title: "" }));
	assert.equal(p.title, null);
	assert.equal(p.altText, "2026 05 17 gate 1");
});

test("captions: Portable Text to plain paragraphs", () => {
	const block = (text) => ({ _type: "block", children: [{ _type: "span", text }] });
	assert.equal(plainText([block("One."), block("Two.")]), "One.\n\nTwo.");
	assert.equal(plainText([]), null);
	assert.equal(plainText("  legacy text "), "legacy text");
	assert.equal(plainText(undefined), null);
});

test("series photos are ordered, others dropped", () => {
	const mk = (id, series, order) => ({ id, series, seriesOrder: order });
	const out = seriesPhotos([mk("c", "s", 3), mk("x", null, null), mk("a", "s", 1), mk("b", "s", 2)], "s");
	assert.deepEqual(out.map((p) => p.id), ["a", "b", "c"]);
});

test("dates and inline JSON are safe", () => {
	assert.equal(longDate("2026-03-21T10:00:00Z"), "Saturday, March 21, 2026");
	assert.equal(longDate(null), "");
	assert.equal(scriptJson({ t: "</script>" }).includes("</script>"), false);
});

test("a photo's added date is when it was published, not when it was taken", () => {
	const p = toGalleryPhoto("2026-12-12-cat", photo({
		date_taken: "2026-12-12T17:05:59.000Z",
		publishedAt: new Date("2026-12-14T16:32:47.224Z"),
		updatedAt: new Date("2026-12-14T16:40:00.000Z"),
	}));
	assert.equal(p.dateTaken, "2026-12-12T17:05:59Z");
	assert.equal(p.dateAdded, "2026-12-14T16:32:47.224Z");
	// No publish date (a draft preview): fall back to the capture date.
	assert.equal(toGalleryPhoto("x", photo()).dateAdded, "2026-03-21T10:00:00Z");
});

const feedPhoto = (id, taken, published, series = null, seriesOrder = null, updated = null) => ({
	...toGalleryPhoto(id, photo({ date_taken: taken, publishedAt: new Date(published), ...(updated ? { updatedAt: new Date(updated) } : {}) })),
	series,
	seriesOrder,
});
const trip = (extra = {}) => ({
	trip: { slug: "trip", title: "Trip", description: "Three days by the sea.", coverPhoto: null, photos: [], entryId: "e", ...extra },
});

test("the feed lists each series once among loose photos, newest published first", () => {
	const photos = [
		feedPhoto("old-taken-new-post", "2020-01-01T00:00:00Z", "2026-12-14T10:00:00Z"),
		feedPhoto("recent", "2026-12-13T00:00:00Z", "2026-12-13T12:00:00Z"),
		feedPhoto("s1", "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z", "trip", 1),
		feedPhoto("s2", "2026-11-01T00:00:00Z", "2026-12-14T12:00:00Z", "trip", 2),
	];
	const ids = (entries) => entries.map((e) => (e.kind === "series" ? `series:${e.series.slug}` : e.photo.id));
	assert.deepEqual(ids(feedEntries(photos, trip(), 50)), ["old-taken-new-post", "recent", "series:trip"]);
	assert.deepEqual(ids(feedEntries(photos, trip(), 1)), ["old-taken-new-post"]);
	const [entry] = feedEntries(photos, trip(), 50).filter((e) => e.kind === "series");
	assert.equal(entry.photo.id, "s1");
	assert.equal(entry.count, 2);
	assert.equal(entry.series.description, "Three days by the sea.");
	// Published when its first photo went up; adding s2 later only updates it.
	assert.equal(entry.published, "2026-11-02T00:00:00.000Z");
	assert.equal(entry.updated, "2026-12-14T12:00:00.000Z");
});

test("a series stays in the feed when its first photo is a draft or deleted", () => {
	// s1 is unpublished, so it isn't among the gallery's photos at all.
	const photos = [
		feedPhoto("s2", "2026-11-01T00:00:00Z", "2026-11-03T00:00:00Z", "trip", 2),
		feedPhoto("s3", "2026-11-01T00:00:00Z", "2026-11-04T00:00:00Z", "trip", 3),
	];
	const [entry] = feedEntries(photos, trip(), 50);
	assert.equal(entry.kind, "series");
	assert.equal(entry.photo.id, "s2");
	assert.equal(entry.count, 2);
	assert.equal(entry.published, "2026-11-03T00:00:00.000Z");
	// No published photos left: the series leaves the feed.
	assert.deepEqual(feedEntries([], trip(), 50), []);
});

test("a series entry shows its published cover and resurfaces when the series is edited", () => {
	const photos = [
		feedPhoto("s1", "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z", "trip", 1),
		feedPhoto("s2", "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z", "trip", 2),
	];
	const [entry] = feedEntries(photos, trip({ coverPhoto: "s2", updatedAt: "2026-12-01T00:00:00Z" }), 50);
	assert.equal(entry.photo.id, "s2");
	assert.equal(entry.updated, "2026-12-01T00:00:00.000Z");
	// A cover that isn't published falls back to the first published photo.
	assert.equal(feedEntries(photos, trip({ coverPhoto: "gone" }), 50)[0].photo.id, "s1");
});

// ── Meta tags ──

test("summary collapses whitespace and cuts at a word", () => {
	assert.equal(summary("  a\n\nb  "), "a b");
	assert.equal(summary(""), null);
	const long = "word ".repeat(80);
	const s = summary(long, 50);
	assert.ok(s.length <= 50 && s.endsWith("word…"), s);
});

test("image type comes from the file extension", () => {
	assert.equal(imageType("/x/a.JPG"), "image/jpeg");
	assert.equal(imageType("/x/a.webp?v=1"), "image/webp");
	assert.equal(imageType("/x/a"), null);
});

test("a captioned photo is shared with its caption and real image size", () => {
	const p = { ...toGalleryPhoto("2026-03-21-imitate", photo({ caption: "Two birds\n\non a wire." })), tags: ["birds"] };
	const m = photoPageMeta(p, { seriesTitle: "Wires", publishedAt: "2026-03-22T00:00:00Z" });
	assert.equal(m.title, "Imitate");
	assert.equal(m.description, "Two birds on a wire.");
	assert.equal(m.type, "article");
	assert.deepEqual(m.image, { url: "/_emdash/api/media/file/main.jpg", width: 2400, height: 1600, alt: "Imitate", type: "image/jpeg" });
	assert.deepEqual(m.article.tags, ["birds"]);
	assert.equal(m.article.section, "Wires");
	assert.equal(m.article.published, "2026-03-22T00:00:00Z");
});

test("an uncaptioned photo gets a description from date, series and camera", () => {
	const p = toGalleryPhoto("2026-03-21-imitate", photo({ lens: "XF 27mm", aperture: "f/2.8" }));
	const m = photoPageMeta(p, { seriesTitle: "Wires" });
	assert.equal(m.description, "Imitate, March 21, 2026. From the series “Wires”. Shot on Fujifilm X-T50 · XF 27mm · f/2.8 · ISO 320.");
	assert.equal(exposureLine({ camera: null, lens: null, focalLength: null, focalLength35: null, aperture: null, shutterSpeed: null, iso: null }), null);
});

test("an untitled photo is titled by its date; the SEO panel wins", () => {
	const p = toGalleryPhoto("2026-03-21-x", photo({ title: null }));
	assert.equal(photoPageMeta(p).title, "March 21, 2026");
	assert.equal(shortDate("nope"), "");
	const m = photoPageMeta(p, { seo: { title: "Custom", description: "Set by hand" } });
	assert.equal(m.title, "Custom");
	assert.equal(m.description, "Set by hand");
});

test("meta never carries location or other private EXIF", () => {
	const p = toGalleryPhoto("s", photo({ gps_latitude: 12.97, gps: "12.97,77.59", location: "Home" }));
	const json = JSON.stringify(photoPageMeta(p));
	assert.ok(!/12\.97|77\.59|Home|gps/i.test(json), json);
});

test("a series is shared with its cover photo", () => {
	const a = toGalleryPhoto("a", photo({ title: "A" }));
	const b = toGalleryPhoto("b", photo({ title: "B" }));
	const sp = { slug: "s", title: "Wires", description: null, coverPhoto: "b", photos: [], entryId: "e" };
	const m = seriesPageMeta(sp, [a, b]);
	assert.equal(m.image.alt, "Wires: B");
	assert.equal(m.description, "A series of 2 photos.");
	assert.equal(m.type, "website");
	assert.equal(seriesPageMeta(sp, []).image, undefined);
});

test("a matching link card replaces the photo as the shared image", () => {
	const card = { url: "/og/photos/x.jpg?v=1", width: 1200, height: 630, alt: "Imitate", type: "image/jpeg" };
	const p = toGalleryPhoto("x", photo());
	assert.deepEqual(photoPageMeta(p, { card }).image, card);
	assert.equal(photoPageMeta(p).image.width, 2400);
	const sp = { slug: "s", title: "Wires", description: null, coverPhoto: null, photos: [], entryId: "e" };
	assert.deepEqual(seriesPageMeta(sp, [p], card).image, card);
});

test("resizing adds srcsets of smaller copies, ending with the stored file", () => {
	const p = toGalleryPhoto("a", photo(), undefined, true);
	const opts = "fit=scale-down,format=auto,quality=85,onerror=redirect";
	assert.equal(
		p.url.thumbSet,
		`/cdn-cgi/image/width=400,${opts}/_emdash/api/media/file/th.webp 400w, ` +
			`/cdn-cgi/image/width=600,${opts}/_emdash/api/media/file/th.webp 600w, ` +
			"/_emdash/api/media/file/th.webp 800w",
	);
	assert.match(p.url.displaySet, /width=800,.*width=1200,.*width=1600,.*\/_emdash\/api\/media\/file\/main\.jpg 2400w$/);
	assert.equal(p.url.display, "/_emdash/api/media/file/main.jpg");
});

test("no srcset when resizing is off, for media on another host, or when nothing is smaller", () => {
	assert.equal(toGalleryPhoto("a", photo()).url.displaySet, undefined);
	assert.equal(toGalleryPhoto("a", photo(), "https://media.example.com/", true).url.displaySet, undefined);
	assert.equal(resizedSrcset("/x.jpg", 700, [800, 1200]), undefined);
	assert.equal(resizedSrcset("/x.jpg", null, [800]), undefined);
	assert.equal(resizedUrl("/x.jpg", 800), "/cdn-cgi/image/width=800,fit=scale-down,format=auto,quality=85,onerror=redirect/x.jpg");
});
