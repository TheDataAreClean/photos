/**
 * Photo grid page ("Photo grid" in the admin sidebar): every photo as a
 * thumbnail with its series and draft state, filters, search, and actions on
 * the selected photos (add to a series, tag, publish). Series membership comes
 * from the same reading as the photo editor and the series editor.
 */
import { createContent, fetchContentList, publishContent, type ContentItem } from "@emdash-cms/admin";
import * as React from "react";

import { addPhotos, loadSeries, seriesByPhoto, type SeriesRow } from "./membership.js";
import { addTags } from "./terms.js";
import { parseTags } from "./text.js";
import { Screen } from "./ui.js";
import { explain } from "./upload.js";

export const thumbOf = (item: ContentItem) => {
	const image = item.data.image as { id?: string; meta?: { storageKey?: string; variants?: { thumb?: { storageKey?: string } } } } | null;
	const key = image?.meta?.variants?.thumb?.storageKey ?? image?.meta?.storageKey ?? image?.id;
	return key ? `/_emdash/api/media/file/${encodeURIComponent(key)}` : undefined;
};

const NEW = "__new";

export function PhotoGridPage() {
	const [photos, setPhotos] = React.useState<ContentItem[]>();
	const [more, setMore] = React.useState<string>();
	const [series, setSeries] = React.useState<SeriesRow[]>([]);
	const [filter, setFilter] = React.useState("all");
	const [q, setQ] = React.useState("");
	const [picked, setPicked] = React.useState<Set<string>>(new Set());
	const [menu, setMenu] = React.useState<"series" | "tags" | null>(null);
	const [target, setTarget] = React.useState("");
	const [newTitle, setNewTitle] = React.useState("");
	const [tags, setTags] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [note, setNote] = React.useState<string>();

	const load = React.useCallback(async (cursor?: string) => {
		const page = await fetchContentList("photos", { limit: 100, ...(cursor ? { cursor } : {}) });
		setPhotos((cur) => (cursor ? [...(cur ?? []), ...page.items] : page.items));
		setMore(page.nextCursor);
	}, []);
	const refreshSeries = React.useCallback(() => loadSeries().then(setSeries).catch(() => setSeries([])), []);
	React.useEffect(() => {
		void load().catch(() => setPhotos([]));
		void refreshSeries();
	}, [load, refreshSeries]);

	const membership = React.useMemo(() => seriesByPhoto(series), [series]);
	const title = (p: ContentItem) => (typeof p.data.title === "string" && p.data.title ? p.data.title : p.slug || p.id);

	const shown = (photos ?? []).filter((p) => {
		if (q && !title(p).toLowerCase().includes(q.toLowerCase())) return false;
		if (filter === "all") return true;
		if (filter === "drafts") return p.status !== "published";
		if (filter === "none") return !membership.has(p.id);
		return (membership.get(p.id) ?? []).some((s) => s.id === filter);
	});
	const drafts = (photos ?? []).filter((p) => p.status !== "published").length;
	const loose = (photos ?? []).filter((p) => !membership.has(p.id)).length;

	const toggle = (id: string) =>
		setPicked((cur) => {
			const next = new Set(cur);
			if (!next.delete(id)) next.add(id);
			return next;
		});

	const run = async (job: () => Promise<string>) => {
		setBusy(true);
		setNote(undefined);
		try {
			setNote(await job());
			setPicked(new Set());
			setMenu(null);
			await Promise.all([load(), refreshSeries()]);
		} catch (cause) {
			setNote(explain(cause));
		} finally {
			setBusy(false);
		}
	};

	const ids = [...picked];
	const addToSeries = () =>
		run(async () => {
			if (target === NEW) {
				const made = await createContent("series", { data: { title: newTitle.trim() }, references: { photos: ids, cover: [ids[0]] } });
				await publishContent("series", made.id);
				setNewTitle("");
				setTarget(made.id);
				return `Created the series “${newTitle.trim()}” with ${ids.length} photos.`;
			}
			await addPhotos(target, ids);
			return `Added ${ids.length} photo${ids.length === 1 ? "" : "s"} to “${series.find((s) => s.id === target)?.title}”.`;
		});

	const chip = (id: string, label: string) => (
		<button
			key={id}
			type="button"
			aria-pressed={filter === id}
			onClick={() => setFilter(id)}
			className="m-chip"
		>
			{label}
		</button>
	);

	return (
		<Screen><div className="m-page" style={{ paddingBottom: 120 }} data-memories-grid>
			<div className="m-head">
				<h1 className="text-2xl font-semibold">Photos</h1>
				<a className="m-btn m-pri" style={{ textDecoration: "none" }} href="/_emdash/admin/plugins/memories/upload">
					Upload photos
				</a>
			</div>
			<div className="m-head">
				<div className="m-chips">
					{chip("all", `All${photos ? ` ${photos.length}${more ? "+" : ""}` : ""}`)}
					{chip("drafts", `Drafts ${drafts}`)}
					{chip("none", `Not in a series ${loose}`)}
					{series.map((s) => chip(s.id, `${s.title} ${s.photoIds.length}`))}
				</div>
				<input
					aria-label="Search photos"
					className="m-in" style={{ width: 240 }}
					placeholder="Search titles…"
					value={q}
					onChange={(e) => setQ(e.target.value)}
				/>
			</div>
			{note ? <p role="status">{note}</p> : null}

			{photos === undefined ? (
				<p className="m-sub">Loading…</p>
			) : shown.length === 0 ? (
				<p className="m-sub">{photos.length ? "No photos match." : "No photos yet."}</p>
			) : (
				<ul className="m-grid">
					{shown.map((p) => {
						const of = membership.get(p.id) ?? [];
						const on = picked.has(p.id);
						return (
							<li key={p.id} className={`m-card${on ? " on" : ""}`}>
								<label className="m-tick">
									<input type="checkbox" checked={on} onChange={() => toggle(p.id)} aria-label={`Select ${title(p)}`} />
								</label>
								{p.status !== "published" ? (
									<span className="m-badge">Draft</span>
								) : null}
								<a href={`/_emdash/admin/content/photos/${p.id}`} style={{ display: "block", color: "inherit", textDecoration: "none" }}>
									{thumbOf(p) ? (
										<img src={thumbOf(p)} alt="" loading="lazy" />
									) : (
										<span className="m-blank" />
									)}
									<span className="m-cap">
										<b>{title(p)}</b>
										<small>
											{of.length ? of.map((s) => s.title).join(", ") : "Not in a series"}
										</small>
									</span>
								</a>
							</li>
						);
					})}
				</ul>
			)}
			{more ? (
				<button type="button" className="m-btn" style={{ justifySelf: "center" }} onClick={() => void load(more)}>
					Load more
				</button>
			) : null}

			{picked.size ? (
				<div className="m-bar">
					<div className="m-line">
						<span>{picked.size} selected</span>
						<button type="button" className="m-btn" onClick={() => setMenu(menu === "series" ? null : "series")}>
							Add to series
						</button>
						<button type="button" className="m-btn" onClick={() => setMenu(menu === "tags" ? null : "tags")}>
							Add tags
						</button>
						<button
							type="button"
							className="m-btn"
							disabled={busy}
							onClick={() =>
								void run(async () => {
									const todo = (photos ?? []).filter((p) => picked.has(p.id) && p.status !== "published");
									for (const p of todo) await publishContent("photos", p.id);
									return todo.length ? `Published ${todo.length} photo${todo.length === 1 ? "" : "s"}.` : "They were all published already.";
								})
							}
						>
							Publish
						</button>
						<button type="button" aria-label="Clear selection" className="m-link" onClick={() => setPicked(new Set())}>
							✕
						</button>
					</div>
					{menu === "series" ? (
						<div className="m-line">
							<select  value={target} onChange={(e) => setTarget(e.target.value)} aria-label="Series">
								<option value="">Choose a series…</option>
								{series.map((s) => (
									<option key={s.id} value={s.id}>
										{s.title}
									</option>
								))}
								<option value={NEW}>New series…</option>
							</select>
							{target === NEW ? (
								<input
									aria-label="New series title"
									
									placeholder="Series title"
									value={newTitle}
									onChange={(e) => setNewTitle(e.target.value)}
								/>
							) : null}
							<button
								type="button"
								className="m-btn m-pri"
								disabled={busy || !target || (target === NEW && !newTitle.trim())}
								onClick={() => void addToSeries()}
							>
								Add
							</button>
						</div>
					) : null}
					{menu === "tags" ? (
						<div className="m-line">
							<input
								aria-label="Tags"
								
								placeholder="street, night"
								value={tags}
								onChange={(e) => setTags(e.target.value)}
							/>
							<button
								type="button"
								className="m-btn m-pri"
								disabled={busy || !parseTags(tags).length}
								onClick={() =>
									void run(async () => {
										await addTags(ids, parseTags(tags));
										setTags("");
										return `Tagged ${ids.length} photo${ids.length === 1 ? "" : "s"}.`;
									})
								}
							>
								Add
							</button>
						</div>
					) : null}
				</div>
			) : null}
		</div></Screen>
	);
}
