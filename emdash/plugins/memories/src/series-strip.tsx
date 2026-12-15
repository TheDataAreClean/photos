/**
 * "Photos" panel on a series' edit page: the series' photos as thumbnails.
 * Drag (or use the arrows) to reorder, ★ sets the cover, Remove takes a photo
 * out, "Add photos" picks from photos that aren't in a series yet. Every change
 * is saved to the series straight away.
 *
 * It replaces the form's own Cover Photo and Photos (ordered) fields, which are
 * hidden here: three controls for one job disagreed with each other.
 */
import { fetchContentList, type ContentEditorPanelContext, type ContentItem } from "@emdash-cms/admin";
import * as React from "react";
import { createPortal } from "react-dom";

import { thumbOf } from "./grid.js";
import { addPhotos, loadSeries, removePhoto, setCover, type SeriesRow } from "./membership.js";
import { reorderSeries } from "./series.js";
import { Screen } from "./ui.js";

/** Hide the form's raw reference fields (found by label); the strip below replaces them. */
function useHideRawFields(labels: string[]) {
	const [host, setHost] = React.useState<HTMLElement | null>(null);
	React.useEffect(() => {
		const hidden: HTMLElement[] = [];
		let mount: HTMLElement | null = null;
		const hide = () => {
			for (const el of document.querySelectorAll<HTMLElement>("label, h3, span")) {
				const t = el.textContent?.replace(/\(optional\)/i, "").trim();
				if (!t || !labels.includes(t)) continue;
				// The field's block: the label's parent that also holds its reference list.
				let box: HTMLElement | null = el.parentElement;
				while (box && box.parentElement && box.parentElement.children.length < 3 && box.parentElement.tagName !== "FORM") box = box.parentElement;
				if (box && !hidden.includes(box) && !box.querySelector("[data-memories-strip]")) {
					box.style.display = "none";
					box.dataset.memoriesHidden = "1";
					hidden.push(box);
					if (!mount) {
						mount = document.createElement("div");
						box.parentElement?.insertBefore(mount, box);
						setHost(mount);
					}
				}
			}
		};
		hide();
		const obs = new MutationObserver(hide);
		obs.observe(document.body, { childList: true, subtree: true });
		return () => {
			obs.disconnect();
			for (const b of hidden) b.style.display = "";
			mount?.remove();
			setHost(null);
		};
	}, [labels]);
	return host;
}
const RAW = ["Cover Photo", "Photos (ordered)"];

export function SeriesStrip({ entry }: ContentEditorPanelContext) {
	const [row, setRow] = React.useState<SeriesRow>();
	const [byId, setById] = React.useState<Map<string, ContentItem>>(new Map());
	const [choices, setChoices] = React.useState<ContentItem[]>();
	const [picked, setPicked] = React.useState<Set<string>>(new Set());
	const [drag, setDrag] = React.useState<number | null>(null);
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string>();
	const host = useHideRawFields(RAW);

	const load = React.useCallback(async () => {
		const all = await loadSeries();
		const mine = all.find((s) => s.id === entry.id);
		setRow(mine);
		const photos: ContentItem[] = [];
		let cursor: string | undefined;
		do {
			const page = await fetchContentList("photos", { limit: 100, ...(cursor ? { cursor } : {}) });
			photos.push(...page.items);
			cursor = page.nextCursor;
		} while (cursor);
		setById(new Map(photos.map((p) => [p.id, p])));
		const used = new Set(all.flatMap((s) => s.photoIds));
		setChoices(photos.filter((p) => !used.has(p.id)));
	}, [entry.id]);
	React.useEffect(() => {
		void load().catch((e) => setError(e instanceof Error ? e.message : String(e)));
	}, [load]);

	const run = async (job: () => Promise<void>) => {
		setBusy(true);
		setError(undefined);
		try {
			await job();
			await load();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	};

	if (!row) return <p className="m-sub">{error ?? "Loading…"}</p>;
	const name = (id: string) => String(byId.get(id)?.data.title || byId.get(id)?.slug || id);
	const move = (from: number, to: number) => {
		if (from === to || to < 0 || to >= row.photoIds.length) return;
		const next = [...row.photoIds];
		next.splice(to, 0, next.splice(from, 1)[0]);
		setRow({ ...row, photoIds: next });
		void run(() => reorderSeries(entry.id, next));
	};

	const body = (
		<Screen><div className="m-stack" style={{ gap: 12 }} data-memories-strip>
			{row.photoIds.length === 0 ? <p className="m-sub">No photos yet.</p> : null}
			<ul className="m-strip wide">
				{row.photoIds.map((id, i) => {
					const p = byId.get(id);
					const isCover = (row.coverId ?? row.photoIds[0]) === id;
					return (
						<li
							key={id}
							draggable={!busy}
							onDragStart={() => setDrag(i)}
							onDragOver={(e) => e.preventDefault()}
							onDrop={() => {
								if (drag !== null) move(drag, i);
								setDrag(null);
							}}
							className="m-tile"
						>
							{p && thumbOf(p) ? <img src={thumbOf(p)} alt="" /> : <span className="m-blank" />}
							<button
								type="button"
								aria-label={isCover ? `${name(id)} is the cover` : `Make ${name(id)} the cover`}
								aria-pressed={isCover}
								className="m-star"
								disabled={busy}
								onClick={() => void run(() => setCover(entry.id, id))}
							>
								{isCover ? "★" : "☆"}
							</button>
							<div className="m-line" style={{ padding: 4, gap: 4, flexWrap: "nowrap" }}>
								<a style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} href={`/_emdash/admin/content/photos/${id}`}>
									{i + 1}. {name(id)}
								</a>
								<button type="button" aria-label={`Move ${name(id)} earlier`} disabled={busy || i === 0} onClick={() => move(i, i - 1)}>
									←
								</button>
								<button type="button" aria-label={`Move ${name(id)} later`} disabled={busy || i === row.photoIds.length - 1} onClick={() => move(i, i + 1)}>
									→
								</button>
								<button type="button" aria-label={`Remove ${name(id)} from the series`} className="m-danger" disabled={busy} onClick={() => void run(() => removePhoto(entry.id, id))}>
									✕
								</button>
							</div>
						</li>
					);
				})}
			</ul>
			<details>
				<summary style={{ cursor: "pointer", fontWeight: 500 }}>Add photos{choices ? ` (${choices.length} not in a series)` : ""}</summary>
				{choices === undefined ? null : choices.length === 0 ? (
					<p className="m-sub">Every photo is in a series already.</p>
				) : (
					<div className="m-stack" style={{ gap: 8, marginTop: 8 }}>
						<ul className="m-strip pick">
							{choices.map((p) => {
								const on = picked.has(p.id);
								return (
									<li key={p.id}>
										<button
											type="button"
											aria-pressed={on}
											aria-label={name(p.id)}
											title={name(p.id)}
											className="m-sq"
											onClick={() =>
												setPicked((cur) => {
													const next = new Set(cur);
													if (!next.delete(p.id)) next.add(p.id);
													return next;
												})
											}
										>
											{thumbOf(p) ? <img src={thumbOf(p)} alt="" /> : <span className="m-blank" />}
										</button>
									</li>
								);
							})}
						</ul>
						<button
							type="button"
							className="m-btn"
							disabled={busy || picked.size === 0}
							onClick={() =>
								void run(async () => {
									await addPhotos(entry.id, [...picked]);
									setPicked(new Set());
								})
							}
						>
							Add {picked.size || ""} photo{picked.size === 1 ? "" : "s"}
						</button>
					</div>
				)}
			</details>
			{error ? (
				<p role="alert" className="m-danger">
					{error}
				</p>
			) : null}
		</div></Screen>
	);
	if (!host) return body;
	return (
		<>
			<p className="m-sub">{row.photoIds.length} photos. Order, cover and photos are edited in the main column.</p>
			{createPortal(
				<Screen><h3 style={{ fontWeight: 600, margin: "8px 0" }}>Photos</h3>{body}</Screen>,
				host,
			)}
		</>
	);
}
