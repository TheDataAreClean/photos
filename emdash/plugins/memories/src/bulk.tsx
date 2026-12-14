/**
 * Bulk upload page ("Upload photos" in the admin sidebar).
 *
 * Choose or drop many photos, optionally pick a series (or name a new one).
 * Each photo goes through the same pipeline as the single-photo field
 * (location stripped, watermark, private original), becomes its own photo
 * entry titled from the file name, and is added to the series in file-name
 * order. Also tidies the media library: older uploads move into the same
 * folders new ones use.
 */
import {
	createContent,
	deleteMedia,
	fetchContentList,
	fetchMediaList,
	publishContent,
	updateMedia,
	type LocalMediaItem,
} from "@emdash-cms/admin";
import * as React from "react";

import { ensureFolders, explain, FOLDER_NAMES, uploadPhoto } from "./upload.js";
import { addToSeries } from "./series.js";
import { addTags, setCaption } from "./terms.js";
import { parseTags, photoSlug, titleFrom } from "./text.js";

type Row = { id: string; title: string | null };
type Job = { file: File; state: "waiting" | "working" | "done" | "failed"; note?: string; id?: string; step?: number };

const NEW = "__new";

/** Last-used choices, kept in this browser so a second batch starts where the first ended. */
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

const size = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);

/** A small preview of a file chosen in this browser; freed when the row goes away. */
function Preview({ file }: { file: File }) {
	const [url, setUrl] = React.useState<string>();
	React.useEffect(() => {
		// HEIC can't be shown in most browsers; the row still works without a preview.
		const u = URL.createObjectURL(file);
		setUrl(u);
		return () => URL.revokeObjectURL(u);
	}, [file]);
	return url ? <img src={url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" /> : <span className="h-10 w-10 shrink-0" />;
}

export function BulkUploadPage() {
	const [jobs, setJobs] = React.useState<Job[]>([]);
	const [series, setSeries] = React.useState<Row[]>([]);
	const [target, setTarget] = React.useState(() => remembered("series") ?? "");
	const [newTitle, setNewTitle] = React.useState("");
	const [publish, setPublish] = React.useState(() => remembered("publish") !== "0");
	const [running, setRunning] = React.useState(false);
	const [summary, setSummary] = React.useState<string>();
	const [seriesLink, setSeriesLink] = React.useState<string>();
	const [tidy, setTidy] = React.useState<string>();
	const [tags, setTags] = React.useState("");
	const [caption, setCaptionText] = React.useState("");
	const [applying, setApplying] = React.useState(false);
	const [batchNote, setBatchNote] = React.useState<string>();
	const input = React.useRef<HTMLInputElement>(null);

	React.useEffect(() => {
		void fetchContentList("series", { limit: 100 }).then((r) =>
			setSeries(r.items.map((s) => ({ id: s.id, title: typeof s.data.title === "string" ? s.data.title : s.slug }))),
		);
	}, []);

	// Closing the tab mid-upload would leave half a batch; ask first.
	React.useEffect(() => {
		if (!running) return;
		const warn = (e: BeforeUnloadEvent) => e.preventDefault();
		window.addEventListener("beforeunload", warn);
		return () => window.removeEventListener("beforeunload", warn);
	}, [running]);

	const add = (files: FileList | File[] | null) => {
		const picked = [...(files ?? [])].filter((f) => /^image\//.test(f.type) || /\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name));
		picked.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
		const same = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;
		setJobs((cur) => {
			const all = cur.map((j) => j.file);
			const fresh = picked.filter((f) => !all.some((g) => same(g, f)) && (all.push(f), true));
			return [...cur, ...fresh.map((file) => ({ file, state: "waiting" as const }))];
		});
		setSummary(undefined);
	};

	const patch = (file: File, change: Partial<Job>) =>
		setJobs((cur) => cur.map((j) => (j.file === file ? { ...j, ...change } : j)));

	const start = async (only?: Job) => {
		const todo = only ? [only] : jobs.filter((j) => j.state === "waiting" || j.state === "failed");
		if (!todo.length) return;
		if (target === NEW && !newTitle.trim()) return;
		setRunning(true);
		setSummary(undefined);
		setSeriesLink(undefined);
		const saved: (string | undefined)[] = [];
		const run = async (job: Job, at: number) => {
			patch(job.file, { state: "working", note: "Starting…", step: 0 });
			try {
				const { value, exif } = await uploadPhoto(job.file, {
					onStep: (s) =>
						patch(job.file, {
							note: { exif: "Reading EXIF…", process: "Preparing…", upload: "Uploading…" }[s],
							step: { exif: 1, process: 2, upload: 3 }[s],
						}),
				});
				const title = titleFrom(job.file.name);
				const slug = photoSlug(title, exif.date_taken);
				// New entries always start as drafts; publishing is a second call.
				// A taken slug (same file name uploaded twice) gets -2, -3, … instead of failing.
				let item;
				try {
					for (let n = 1; ; n++) {
						try {
							item = await createContent("photos", {
								slug: slug ? (n > 1 ? `${slug}-${n}` : slug) : undefined,
								data: { image: value, title, ...exif },
							});
							break;
						} catch (cause) {
							if (n >= 6 || !slug || !/slug|exist|conflict|duplicate|409/i.test(String((cause as Error)?.message))) throw cause;
						}
					}
				} catch (cause) {
					// Nothing was created: don't leave the three uploaded files behind.
					const mediaIds = [value.id, ...Object.values(value.meta?.variants ?? {}).map((v) => v.id)];
					await Promise.allSettled(mediaIds.map((id) => deleteMedia(id)));
					throw cause;
				}
				let note: string | undefined;
				if (publish) {
					try {
						await publishContent("photos", item.id);
					} catch {
						note = "Saved as a draft: publishing failed.";
					}
				}
				saved[at] = item.id;
				patch(job.file, { state: "done", note, id: item.id, step: 4 });
			} catch (cause) {
				patch(job.file, { state: "failed", note: explain(cause) });
			}
		};
		// Two at a time: one photo is encoding in the browser while another uploads.
		let next = 0;
		await Promise.all(
			[0, 1].map(async () => {
				while (next < todo.length) {
					const at = next++;
					await run(todo[at], at);
				}
			}),
		);
		const ids = saved.filter((id): id is string => !!id); // file-name order
		let tail = "";
		if (ids.length && target) {
			try {
				if (target === NEW) {
					const made = await createContent("series", {
						data: { title: newTitle.trim() },
						references: { photos: ids, cover: [ids[0]] },
					});
					if (publish) await publishContent("series", made.id);
					tail = ` Created the series “${newTitle.trim()}”.`;
					setSeriesLink(made.id);
					setSeries((s) => [...s, { id: made.id, title: newTitle.trim() }]);
					setTarget(made.id);
					setNewTitle("");
				} else {
					await addToSeries(target, ids);
					tail = " Added to the series.";
					setSeriesLink(target);
				}
			} catch (cause) {
				tail = ` The photos are saved, but adding them to the series failed: ${explain(cause)} Add them from each photo's Series panel.`;
			}
		}
		setSummary(`${ids.length} of ${todo.length} photos saved${publish ? " and published" : " as drafts"}.${tail}`);
		setRunning(false);
	};

	const applyBatch = async () => {
		const ids = jobs.flatMap((j) => (j.state === "done" && j.id ? [j.id] : []));
		setApplying(true);
		setBatchNote(undefined);
		try {
			await addTags(ids, parseTags(tags));
			if (caption.trim()) await setCaption(ids, caption);
			setBatchNote(`Updated ${ids.length} photo${ids.length === 1 ? "" : "s"}.`);
		} catch (cause) {
			setBatchNote(explain(cause));
		} finally {
			setApplying(false);
		}
	};

	const tidyLibrary = async () => {
		setTidy("Looking through the media library…");
		try {
			const where = await ensureFolders();
			const items: LocalMediaItem[] = [];
			let cursor: string | undefined;
			do {
				const page = await fetchMediaList({ limit: 100, folderId: null, ...(cursor ? { cursor } : {}) });
				items.push(...page.items);
				cursor = page.nextCursor;
			} while (cursor);
			const stem = (f: string) => f.replace(/\.[^.]+$/, "");
			const downloads = new Set(items.filter((m) => /-download\.\w+$/.test(m.filename)).map((m) => stem(m.filename).replace(/-download$/, "")));
			let moved = 0;
			for (const m of items) {
				const folder = /-download\.\w+$/.test(m.filename)
					? where.download
					: /@800\.\w+$/.test(m.filename)
						? where.thumb
						: downloads.has(stem(m.filename))
							? where.display
							: null;
				if (!folder) continue;
				await updateMedia(m.id, { folderId: folder });
				moved++;
			}
			setTidy(moved ? `Moved ${moved} files into the “${FOLDER_NAMES.display}” folders.` : "Nothing to tidy.");
		} catch (cause) {
			setTidy(explain(cause));
		}
	};

	const waiting = jobs.filter((j) => j.state === "waiting" || j.state === "failed").length;

	return (
		<div className="mx-auto grid max-w-3xl gap-5 p-4" data-memories-bulk>
			<h1 className="text-2xl font-semibold">Upload photos</h1>
			<div className="grid gap-4 sm:grid-cols-2">
				<label className="grid gap-1 text-sm">
					Add to a series
					<select
						className="rounded border border-kumo-line bg-transparent p-2"
						value={target}
						onChange={(e) => {
							setTarget(e.target.value);
							if (e.target.value !== NEW) remember("series", e.target.value);
						}}
						disabled={running}
					>
						<option value="">No series: individual photos</option>
						{series.map((s) => (
							<option key={s.id} value={s.id}>
								{s.title || s.id}
							</option>
						))}
						<option value={NEW}>New series…</option>
					</select>
				</label>
				{target === NEW ? (
					<label className="grid gap-1 text-sm">
						New series title
						<input
							className="rounded border border-kumo-line bg-transparent p-2"
							value={newTitle}
							onChange={(e) => setNewTitle(e.target.value)}
							disabled={running}
						/>
					</label>
				) : null}
			</div>
			<label className="flex items-center gap-2 text-sm">
				<input type="checkbox" checked={publish} onChange={(e) => {
						setPublish(e.target.checked);
						remember("publish", e.target.checked ? "1" : "0");
					}} disabled={running} />
				Publish right away (untick to save as drafts)
			</label>

			<div
				className="grid place-items-center gap-2 rounded-lg border border-dashed border-kumo-line p-8 text-center"
				onDragOver={(e) => e.preventDefault()}
				onDrop={(e) => {
					e.preventDefault();
					add(e.dataTransfer.files);
				}}
			>
				<p className="text-sm text-kumo-subtle">
					Drop photos here, or choose several. Location data is removed; the download copy gets the watermark. Titles come
					from file names and photos are added to a series in file-name order.
				</p>
				<input
					ref={input}
					type="file"
					multiple
					accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
					className="text-sm"
					disabled={running}
					onChange={(e) => {
						add(e.target.files);
						if (input.current) input.current.value = "";
					}}
				/>
			</div>

			{jobs.length ? (
				<ul className="grid gap-1 text-sm" aria-live="polite">
					{jobs.map((j) => (
						<li key={j.file.name + j.file.size + j.file.lastModified} className="grid gap-1">
							<div className="flex items-center justify-between gap-3">
								<Preview file={j.file} />
								<span className="min-w-0 flex-1 truncate">
									{j.file.name} <span className="text-kumo-subtle">· {size(j.file.size)}</span>
								</span>
								<span className={j.state === "failed" ? "text-kumo-danger" : "text-kumo-subtle"}>
									{j.state === "done" ? (
										<>
											{j.note ? `${j.note} ` : ""}
											<a className="underline" href={`/_emdash/admin/content/photos/${j.id}`}>
												Saved · edit
											</a>
										</>
									) : j.state === "failed" ? (
										<>
											{j.note}{" "}
											<button type="button" className="underline" disabled={running} onClick={() => void start(j)}>
												Retry
											</button>
										</>
									) : j.state === "working" ? (
										j.note
									) : (
										"Waiting"
									)}
								</span>
							</div>
							{j.state === "working" || j.state === "done" ? (
								<progress className="h-1 w-full" max={4} value={j.step ?? 0} aria-label={`Progress for ${j.file.name}`} />
							) : null}
						</li>
					))}
				</ul>
			) : null}

			<div className="flex flex-wrap items-center gap-3">
				<button
					type="button"
					className="rounded border border-kumo-line px-3 py-2 font-medium"
					disabled={running || !waiting || (target === NEW && !newTitle.trim())}
					onClick={() => void start()}
				>
					{running ? "Uploading…" : waiting ? `Upload ${waiting} photo${waiting === 1 ? "" : "s"}` : "Upload"}
				</button>
				{jobs.length && !running ? (
					<button type="button" className="text-sm underline" onClick={() => setJobs((c) => c.filter((j) => j.state !== "done"))}>
						Clear finished
					</button>
				) : null}
			</div>
			{summary ? (
				<p role="status">
					{summary}{" "}
					{seriesLink ? (
						<a className="underline" href={`/_emdash/admin/content/series/${seriesLink}`}>
							Open the series
						</a>
					) : null}
				</p>
			) : null}

			{jobs.some((j) => j.state === "done") ? (
				<div className="grid gap-2 rounded-lg border border-kumo-line p-3 text-sm">
					<h2 className="text-base font-medium">Tags and caption for the saved photos</h2>
					<label className="grid gap-1">
						Tags (comma-separated, added to each photo)
						<input className="rounded border border-kumo-line bg-transparent p-2" value={tags} onChange={(e) => setTags(e.target.value)} />
					</label>
					<label className="grid gap-1">
						Caption (the same for each photo; leave empty to keep as is)
						<textarea className="rounded border border-kumo-line bg-transparent p-2" rows={3} value={caption} onChange={(e) => setCaptionText(e.target.value)} />
					</label>
					<div className="flex items-center gap-3">
						<button
							type="button"
							className="rounded border border-kumo-line px-3 py-2"
							disabled={applying || (!tags.trim() && !caption.trim())}
							onClick={() => void applyBatch()}
						>
							{applying ? "Applying…" : "Apply"}
						</button>
						{batchNote ? <span role="status">{batchNote}</span> : null}
					</div>
				</div>
			) : null}

			<hr className="border-kumo-line" />
			<div className="grid gap-2 text-sm">
				<h2 className="text-base font-medium">Media library</h2>
				<p className="text-kumo-subtle">
					New photos are filed in three folders: “{FOLDER_NAMES.display}”, “{FOLDER_NAMES.download}” and “
					{FOLDER_NAMES.thumb}”. Older uploads can be moved there too.
				</p>
				<div className="flex items-center gap-3">
					<button type="button" className="rounded border border-kumo-line px-3 py-2" onClick={() => void tidyLibrary()}>
						Tidy existing uploads
					</button>
					{tidy ? <span role="status">{tidy}</span> : null}
				</div>
			</div>
		</div>
	);
}
