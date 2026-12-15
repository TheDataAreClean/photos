import type { APIRoute } from "astro";
import { getSiteSettings } from "emdash";

import { cacheForVisitors, feedEntries, freshGallery, loadGallery, site, type FeedEntry, type GalleryPhoto } from "../lib/gallery";

// Atom feed: the 50 most recently published entries, each series as one entry
// (its description and cover) for as long as any of its photos is published.
// <published> is when it went up on the site, not when it was taken.
export const GET: APIRoute = async ({ url, locals, cache }) => {
	const settings = await getSiteSettings();
	const siteUrl = (settings?.url || url.origin).replace(/\/$/, "");
	const { photos, series, cacheHints } = await loadGallery({ fresh: freshGallery(cache, locals.user) });
	cacheForVisitors(cache, locals.user, cacheHints);

	const feed = feedEntries(photos, series, 50);

	const abs = (u: string) => (/^https?:\/\//.test(u) ? u : siteUrl + u);
	const entries = feed.map((e) => (e.kind === "series" ? seriesEntry(e) : photoEntry(e.photo, e))).join("");

	function seriesEntry({ series, photo, count, published, updated }: Extract<FeedEntry, { kind: "series" }>) {
		const seriesUrl = `${siteUrl}/series/${series.slug}/`;
		const imageUrl = abs(photo.url.download);
		const link = count === 1 ? "View this series" : `View all ${count} photos in this series`;
		return `
  <entry>
    <id>${seriesUrl}</id>
    <title>${esc(series.title)}</title>
    <link href="${seriesUrl}" rel="alternate" type="text/html"/>
    <published>${published}</published>
    <updated>${updated}</updated>
    <content type="html"><![CDATA[${imageUrl ? `<img src="${imageUrl}" alt="${esc(series.title)}">` : ""}
      ${toParagraphs(series.description)}
      <hr>
      <p>📁 <a href="${seriesUrl}">${link} →</a></p>
    ]]></content>
  </entry>`;
	}

	function photoEntry(photo: GalleryPhoto, { published, updated }: { published: string; updated: string }) {
		const permalink = `${siteUrl}/photos/${photo.id}/`;
		const imageUrl = abs(photo.url.download);
		const e = photo.exif;
		let content = `${imageUrl ? `<img src="${imageUrl}" alt="${esc(photo.title ?? "")}">` : ""}
      ${toParagraphs(photo.description)}`;
		if (photo.dateTaken) {
			content += `
      <hr>
      <p><small>📆 Captured ${shortDate(photo.dateTaken)}</small></p>`;
		}
		if (e.camera || e.lens) {
			const parts = [
				e.camera && esc(e.camera),
				e.lens && esc(e.lens),
				e.focalLength35 ? `${e.focalLength35}${e.focalLength ? ` (${e.focalLength})` : ""}` : e.focalLength,
				e.aperture,
				e.shutterSpeed,
				e.iso ? `ISO ${e.iso}` : null,
			];
			const line = parts.map((v, i) => (v ? (i === 0 ? ` ${v}` : ` · ${v}`) : "")).join("");
			content += `
      <hr>
      <p><small>📷${line}
      </small></p>`;
		}
		if (photo.tags.length) {
			content += `
      <hr>
      <p><small>🏷️${photo.tags.map((t) => ` #${esc(t)}`).join("")}
      </small></p>`;
		}
		return `
  <entry>
    <id>${permalink}</id>
    <title>${esc(photo.title ?? "")}</title>
    <link href="${permalink}" rel="alternate" type="text/html"/>
    <published>${published}</published>
    <updated>${updated}</updated>${photo.tags
			.map((t) => `
    <category term="${esc(t)}"/>`)
			.join("")}
    <content type="html"><![CDATA[${content}
    ]]></content>
  </entry>`;
	}

	// The feed's own timestamp sits first: the newest change among its entries,
	// or now when the gallery is empty (an empty <updated> is invalid Atom).
	const stamps = feed.map((e) => e.updated).filter((d) => d > "1971");
	const feedUpdated = stamps.reduce((a, b) => (a > b ? a : b), "") || new Date().toISOString();

	const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <updated>${feedUpdated}</updated>
  <id>${siteUrl}/feed.xml</id>
  <title>${esc(site.title)}</title>
  <subtitle>${esc(site.description)}</subtitle>
  <link href="${siteUrl}/feed.xml" rel="self" type="application/atom+xml"/>
  <link href="${siteUrl}/" rel="alternate" type="text/html"/>
  <author>
    <name>Arpit</name>
    <uri>${siteUrl}</uri>
  </author>${entries}
</feed>`;

	return new Response(xml, {
		headers: { "Content-Type": "application/atom+xml; charset=utf-8" },
	});
};

function esc(s: string): string {
	return s
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&#34;")
		.replace(/'/g, "&#39;");
}

function toParagraphs(text: string | null): string {
	if (!text) return "";
	return text
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean)
		.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
		.join("");
}

function shortDate(iso: string): string {
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
