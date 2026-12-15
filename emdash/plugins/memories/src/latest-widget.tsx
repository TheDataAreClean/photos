/** Dashboard widget: the latest photos, each opening its edit page, and a link to bulk upload. */
import { fetchContentList, type ContentItem } from "@emdash-cms/admin";
import * as React from "react";

import { loadSeries, seriesByPhoto, type SeriesRow } from "./membership.js";

const thumb = (item: ContentItem) => {
	const image = item.data.image as { id?: string; meta?: { storageKey?: string; variants?: { thumb?: { storageKey?: string } } } } | null;
	const key = image?.meta?.variants?.thumb?.storageKey ?? image?.meta?.storageKey ?? image?.id;
	return key ? `/_emdash/api/media/file/${encodeURIComponent(key)}` : undefined;
};

export function LatestUploadsWidget() {
	const [items, setItems] = React.useState<ContentItem[]>();
	const [series, setSeries] = React.useState<SeriesRow[]>([]);
	React.useEffect(() => {
		void fetchContentList("photos", { limit: 8 })
			.then((r) => setItems(r.items))
			.catch(() => setItems([]));
		void loadSeries().then(setSeries).catch(() => {});
	}, []);
	const membership = React.useMemo(() => seriesByPhoto(series), [series]);

	return (
		<div className="grid gap-3 p-4 text-sm">
			<div className="flex items-center justify-between">
				<h2 className="font-medium">Latest uploads</h2>
				<span>
					<a className="underline" href="/_emdash/admin/plugins/memories/photos">
						All photos
					</a>
					{" · "}
					<a className="underline" href="/_emdash/admin/plugins/memories/upload">
						Upload photos
					</a>
				</span>
			</div>
			{items === undefined ? (
				<p className="text-kumo-subtle">Loading…</p>
			) : items.length === 0 ? (
				<p className="text-kumo-subtle">No photos yet.</p>
			) : (
				<ul className="grid grid-cols-4 gap-2">
					{items.map((p) => (
						<li key={p.id}>
							<a href={`/_emdash/admin/content/photos/${p.id}`} className="grid gap-1" title={String(p.data.title ?? p.slug ?? "")}>
								{thumb(p) ? (
									<img src={thumb(p)} alt="" loading="lazy" className="aspect-square w-full rounded object-cover" />
								) : (
									<span className="aspect-square w-full rounded border border-kumo-line" />
								)}
								<span className="truncate text-xs">
									{String(p.data.title || p.slug || "Untitled")}
									{p.status !== "published" ? " · draft" : ""}
								</span>
								<span className="truncate text-xs text-kumo-subtle">{(membership.get(p.id) ?? []).map((s) => s.title).join(", ")}</span>
							</a>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
