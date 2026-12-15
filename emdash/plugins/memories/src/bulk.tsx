/**
 * Upload page ("Upload photos" in the admin sidebar).
 *
 * Choose or drop photos: each one is cleaned and uploaded in the background
 * (location stripped, watermark, private original) while you review it here:
 * title, caption, order, cover, series and tags. Nothing is saved as a photo
 * until you press Publish (or Save as drafts), so what goes live is what you
 * reviewed. Files of photos you remove or leave behind are deleted again.
 */
import { createContent, deleteMedia, publishContent } from "@emdash-cms/admin";
import * as React from "react";

import { addPhotos, loadSeries, type SeriesRow } from "./membership.js";
import { addTags } from "./terms.js";
import { captionBlocks, parseTags, photoSlug, titleHint } from "./text.js";
import { Screen } from "./ui.js";
import { explain, uploadPhoto, type ImageValue } from "./upload.js";

type Item = {
	key: string;
	file: File;
	state: "uploading" | "ready" | "failed";
	step: number;
	note?: string;
	value?: ImageValue;
	exif?: Awaited<ReturnType<typeof uploadPhoto>>["exif"];
	title: string;
	caption: string;
};

const NEW = "__new";
const keyOf = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;
const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);
const mediaIds = (v: ImageValue) => [v.id, ...Object.values(v.meta?.variants ?? {}).map((x) => x.id)];

const remembered = (key: string) => {
	try {
		return localStorage.getItem(`memories:bulk:${key}`);
	} catch {
		return null;
	}
};
const remember = (key: string, value: string) => {
	try {
		localStorage.setItem(`memories:bulk:${key}`, value);
	} catch {
		/* storage blocked: nothing to remember */
	}
};

function Preview({ file }: { file: File }) {
	const [url, setUrl] = React.useState<string>();
	React.useEffect(() => {
		const u = URL.createObjectURL(file);
		setUrl(u);
		return () => URL.revokeObjectURL(u);
	}, [file]);
	// HEIC can't be shown in most browsers; the row still works without a preview.
	return url ? <img src={url} alt="" className="m-thumb" /> : <span className="m-thumb" />;
}

export function BulkUploadPage() {
	const [items, setItems] = React.useState<Item[]>([]);
	const [series, setSeries] = React.useState<SeriesRow[]>([]);
	const [target, setTarget] = React.useState(() => remembered("series") ?? "");
	const [newTitle, setNewTitle] = React.useState("");
	const [tags, setTags] = React.useState("");
	const [cover, setCoverKey] = React.useState<string>();
	const [drag, setDrag] = React.useState<number | null>(null);
	const [saving, setSaving] = React.useState(false);
	const [result, setResult] = React.useState<{ text: string; seriesId?: string; failed: boolean }>();
	const input = React.useRef<HTMLInputElement>(null);
	const live = React.useRef<Item[]>([]);
	live.current = items;
	const queue = React.useRef({ running: 0, waiting: [] as string[] });

	React.useEffect(() => {
		void loadSeries()
			.then(setSeries)
			.catch(() => setSeries([]));
	}, []);

	// Leaving with unsaved photos would orphan their files: delete them, and warn first.
	React.useEffect(() => {
		const warn = (e: BeforeUnloadEvent) => {
			if (live.current.length) e.preventDefault();
		};
		window.addEventListener("beforeunload", warn);
		return () => {
			window.removeEventListener("beforeunload", warn);
			for (const it of live.current) if (it.value) void Promise.allSettled(mediaIds(it.value).map((id) => deleteMedia(id)));
		};
	}, []);

	const patch = (key: string, change: Partial<Item>) => setItems((cur) => cur.map((i) => (i.key === key ? { ...i, ...change } : i)));

	const pump = React.useCallback(() => {
		const q = queue.current;
		// Two at a time: one photo is encoding in the browser while another uploads.
		while (q.running < 2 && q.waiting.length) {
			const key = q.waiting.shift() as string;
			const item = live.current.find((i) => i.key === key);
			if (!item) continue;
			q.running++;
			patch(key, { state: "uploading", step: 0, note: undefined });
			uploadPhoto(item.file, {
				onStep: (s) => patch(key, { step: { exif: 1, process: 2, upload: 3 }[s] }),
			})
				.then(({ value, exif }) => {
					if (!live.current.some((i) => i.key === key)) {
						// Removed while uploading: don't keep the files.
						void Promise.allSettled(mediaIds(value).map((id) => deleteMedia(id)));
						return;
					}
					patch(key, { state: "ready", step: 4, value, exif });
				})
				.catch((cause) => patch(key, { state: "failed", note: explain(cause) }))
				.finally(() => {
					q.running--;
					pump();
				});
		}
	}, []);

	const add = (files: FileList | File[] | null) => {
		const picked = [...(files ?? [])].filter((f) => /^image\//.test(f.type) || /\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name));
		picked.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
		const have = new Set(live.current.map((i) => i.key));
		const fresh = picked.filter((f) => !have.has(keyOf(f)) && have.add(keyOf(f)));
		if (!fresh.length) return;
		setResult(undefined);
		const next = fresh.map<Item>((file) => ({ key: keyOf(file), file, state: "uploading", step: 0, title: titleHint(file.name), caption: "" }));
		live.current = [...live.current, ...next];
		setItems(live.current);
		queue.current.waiting.push(...next.map((i) => i.key));
		pump();
	};

	const remove = (item: Item) => {
		if (item.value) void Promise.allSettled(mediaIds(item.value).map((id) => deleteMedia(id)));
		queue.current.waiting = queue.current.waiting.filter((k) => k !== item.key);
		setItems((cur) => cur.filter((i) => i.key !== item.key));
		if (cover === item.key) setCoverKey(undefined);
	};

	const move = (from: number, to: number) => {
		if (from === to || to < 0 || to >= items.length) return;
		const next = [...items];
		next.splice(to, 0, next.splice(from, 1)[0]);
		setItems(next);
	};

	const ready = items.filter((i) => i.state === "ready");
	const busy = items.some((i) => i.state === "uploading");
	const needsTitle = target === NEW && !newTitle.trim();
	const can = ready.length > 0 && !busy && !saving && !needsTitle;

	const save = async (publish: boolean) => {
		setSaving(true);
		setResult(undefined);
		const saved: { key: string; id: string }[] = [];
		const problems: string[] = [];
		for (const it of ready) {
			const title = it.title.trim() || "Untitled";
			const slug = photoSlug(it.title.trim(), it.exif?.date_taken);
			try {
				let created;
				// A taken slug (same title or file uploaded twice) gets -2, -3, … instead of failing.
				for (let n = 1; ; n++) {
					try {
						created = await createContent("photos", {
							slug: slug ? (n > 1 ? `${slug}-${n}` : slug) : undefined,
							data: { image: it.value, title, ...it.exif, ...(it.caption.trim() ? { caption: captionBlocks(it.caption) } : {}) },
						});
						break;
					} catch (cause) {
						if (n >= 6 || !slug || !/slug|exist|conflict|duplicate|409/i.test(String((cause as Error)?.message))) throw cause;
					}
				}
				if (publish) {
					try {
						await publishContent("photos", created.id);
					} catch {
						problems.push(`“${title}” was saved as a draft: publishing failed.`);
					}
				}
				saved.push({ key: it.key, id: created.id });
			} catch (cause) {
				problems.push(`“${title}” was not saved: ${explain(cause)}`);
			}
		}
		const ids = saved.map((s) => s.id);
		let seriesId: string | undefined;
		let tail = "";
		if (ids.length && target) {
			try {
				const coverId = saved.find((s) => s.key === cover)?.id;
				if (target === NEW) {
					const made = await createContent("series", {
						data: { title: newTitle.trim() },
						references: { photos: ids, cover: [coverId ?? ids[0]] },
					});
					if (publish) await publishContent("series", made.id);
					seriesId = made.id;
					tail = ` Created the series “${newTitle.trim()}”.`;
				} else {
					await addPhotos(target, ids, coverId);
					seriesId = target;
					tail = ` Added to “${series.find((s) => s.id === target)?.title ?? "the series"}”.`;
				}
				remember("series", target === NEW ? "" : target);
			} catch (cause) {
				problems.push(`The photos are saved, but adding them to the series failed: ${explain(cause)} Add them from the photo grid.`);
			}
		}
		const labels = parseTags(tags);
		if (ids.length && labels.length) {
			try {
				await addTags(ids, labels);
			} catch (cause) {
				problems.push(`Tags were not saved: ${explain(cause)}`);
			}
		}
		// The saved photos' files now belong to entries: stop tracking them for clean-up.
		const keep = new Set(saved.map((s) => s.key));
		live.current = live.current.filter((i) => !keep.has(i.key));
		setItems(live.current);
		void loadSeries().then(setSeries).catch(() => {});
		if (target === NEW && seriesId) setTarget(seriesId);
		setNewTitle("");
		setResult({
			text: `${ids.length} of ${ready.length} photos saved${publish ? " and published" : " as drafts"}.${tail}${problems.length ? ` ${problems.join(" ")}` : ""}`,
			seriesId,
			failed: problems.length > 0,
		});
		setSaving(false);
	};

	return (
		<Screen><div className="m-page" data-memories-bulk>
			<div className="m-head">
				<h1 className="text-2xl font-semibold">{items.length ? `Upload ${items.length} photo${items.length === 1 ? "" : "s"}` : "Upload photos"}</h1>
				<div className="flex items-center gap-2">
					<button type="button" className="m-btn" disabled={!can} onClick={() => void save(false)}>
						Save as drafts
					</button>
					<button
						type="button"
						className="m-btn m-pri"
						disabled={!can}
						onClick={() => void save(true)}
					>
						{saving ? "Saving…" : `Publish ${ready.length || ""} photo${ready.length === 1 ? "" : "s"}`.replace("  ", " ")}
					</button>
				</div>
			</div>
			{result ? (
				<p role="status" className={result.failed ? "m-err" : ""}>
					{result.text}{" "}
					{result.seriesId ? (
						<a className="m-link" href={`/_emdash/admin/content/series/${result.seriesId}`}>
							Open the series
						</a>
					) : (
						<a className="m-link" href="/_emdash/admin/plugins/memories/photos">
							See all photos
						</a>
					)}
				</p>
			) : null}

			<div className="m-split">
				<div className="m-stack" style={{ gap: 12 }}>
					<div
						className="m-stack" style={{ border: "2px dashed var(--m-line)", borderRadius: 12, padding: 20, textAlign: "center", justifyItems: "center" }}
						onDragOver={(e) => e.preventDefault()}
						onDrop={(e) => {
							e.preventDefault();
							if (e.dataTransfer.files.length) add(e.dataTransfer.files);
						}}
					>
						<p className="m-sub">
							Drop photos here, or choose several. They upload while you fill in the details; nothing goes live until you press Publish.
						</p>
						<input
							ref={input}
							type="file"
							multiple
							accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
							className="text-sm"
							onChange={(e) => {
								add(e.target.files);
								if (input.current) input.current.value = "";
							}}
						/>
					</div>

					<ul className="m-list" aria-live="polite">
						{items.map((it, i) => (
							<li
								key={it.key}
								draggable={it.state !== "uploading" || items.length > 1}
								onDragStart={() => setDrag(i)}
								onDragOver={(e) => e.preventDefault()}
								onDrop={(e) => {
									e.stopPropagation();
									if (drag !== null) move(drag, i);
									setDrag(null);
								}}
								className="m-row"
							>
								<span className="m-stack">
									<button type="button" aria-label={`Move ${it.file.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
										↑
									</button>
									<button type="button" aria-label={`Move ${it.file.name} down`} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
										↓
									</button>
								</span>
								<Preview file={it.file} />
								<div className="m-stack">
									<input
										aria-label={`Title for ${it.file.name}`}
										className="m-in"
										placeholder={it.title ? "" : `Untitled (${it.file.name.replace(/\.[^.]+$/, "")})`}
										value={it.title}
										onChange={(e) => patch(it.key, { title: e.target.value })}
									/>
									<input
										aria-label={`Caption for ${it.file.name}`}
										className="m-in"
										placeholder="Caption (optional)"
										value={it.caption}
										onChange={(e) => patch(it.key, { caption: e.target.value })}
									/>
									<span className="m-sub">
										{it.file.name} · {size(it.file.size)}
										{it.exif?.date_taken ? ` · ${it.exif.date_taken.slice(0, 10)}` : ""}
										{it.exif?.camera ? ` · ${it.exif.camera}` : ""}
									</span>
									{it.state === "uploading" ? <progress className="h-1 w-full" max={4} value={it.step} aria-label={`Progress for ${it.file.name}`} /> : null}
									{it.state === "failed" ? (
										<span className="m-err">
											{it.note}{" "}
											<button
												type="button"
												className="m-link"
												onClick={() => {
													queue.current.waiting.push(it.key);
													patch(it.key, { state: "uploading", step: 0 });
													pump();
												}}
											>
												Retry
											</button>
										</span>
									) : null}
								</div>
								<div className="m-aside">
									{target ? (
										<button
											type="button"
											aria-pressed={cover === it.key || (!cover && i === 0)}
											aria-label={`Use ${it.file.name} as the cover`}
											className={cover === it.key || (!cover && i === 0) ? "m-star-on" : "m-star-off"}
											onClick={() => setCoverKey(it.key)}
										>
											{cover === it.key || (!cover && i === 0) ? "★" : "☆"}
										</button>
									) : null}
									<button type="button" className="m-link m-danger" onClick={() => remove(it)}>
										Remove
									</button>
								</div>
							</li>
						))}
					</ul>
				</div>

				<div className="m-side">
					<label className="m-stack">
						<span className="font-medium">Series</span>
						<select
							className="m-in"
							value={target}
							onChange={(e) => setTarget(e.target.value)}
							disabled={saving}
						>
							<option value="">No series</option>
							{series.map((s) => (
								<option key={s.id} value={s.id}>
									{s.title} ({s.photoIds.length})
								</option>
							))}
							<option value={NEW}>New series…</option>
						</select>
					</label>
					{target === NEW ? (
						<label className="m-stack">
							New series title
							<input className="m-in" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
						</label>
					) : null}
					{target ? <p className="m-sub">Photos join the series in the order shown. ★ marks the cover.</p> : null}
					<label className="m-stack">
						<span className="font-medium">Tags for all</span>
						<input
							className="m-in"
							placeholder="street, night"
							value={tags}
							onChange={(e) => setTags(e.target.value)}
						/>
						<span className="m-sub">Comma-separated.</span>
					</label>
					<p className="m-sub">Location data is removed, the download copy gets the watermark, and the original stays private.</p>
				</div>
			</div>
		</div></Screen>
	);
}
