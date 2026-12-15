/**
 * "Series" panel on a photo's edit page: the series the photo is in, add to
 * another, or take it out. Reads and writes through the same helpers as the
 * photo grid, the upload page and the series editor, so all four agree.
 *
 * On a photo that hasn't been saved yet the choice is remembered and applied
 * the first time the photo is saved.
 */
import type { ContentEditorPanelContext } from "@emdash-cms/admin";
import * as React from "react";

import { Screen } from "./ui.js";
import { addPhotos, loadSeries, removePhoto, seriesByPhoto, type SeriesRow } from "./membership.js";

const PENDING = "memories:pending-series";

const readPending = (): { ids: string[]; at: number } | null => {
	try {
		return JSON.parse(sessionStorage.getItem(PENDING) ?? "null");
	} catch {
		return null;
	}
};
const writePending = (ids: string[]) => {
	try {
		if (ids.length) sessionStorage.setItem(PENDING, JSON.stringify({ ids, at: Date.now() }));
		else sessionStorage.removeItem(PENDING);
	} catch {
		/* storage blocked: the choice just isn't remembered */
	}
};

export function SeriesPanel({ entry }: ContentEditorPanelContext) {
	const saved = Boolean(entry?.id);
	const [all, setAll] = React.useState<SeriesRow[]>();
	const [pending, setPending] = React.useState<string[]>(() => (saved ? [] : (readPending()?.ids ?? [])));
	const [pick, setPick] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string>();

	const load = React.useCallback(async () => setAll(await loadSeries()), []);
	React.useEffect(() => {
		void load().catch((e) => setError(e instanceof Error ? e.message : String(e)));
	}, [load]);

	// First save of a photo that had series chosen: apply them now. Only to a photo created after
	// the choice was made, so a choice left over from an abandoned form never lands on another photo.
	React.useEffect(() => {
		if (!saved || !all) return;
		const wait = readPending();
		if (!wait || Date.parse(entry.createdAt) < wait.at - 5000 || Date.now() - wait.at > 10 * 60_000) return;
		writePending([]);
		void (async () => {
			try {
				for (const id of wait.ids) await addPhotos(id, [entry.id]);
				await load();
			} catch (e) {
				setError(e instanceof Error ? e.message : String(e));
			}
		})();
	}, [saved, all, entry?.id, entry?.createdAt, load]);

	const run = async (job: () => Promise<void>) => {
		setBusy(true);
		setError(undefined);
		try {
			await job();
			setPick("");
			if (saved) await load();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	};

	if (!all) return <p className="m-sub">{error ?? "Loading…"}</p>;
	const mine = saved ? (seriesByPhoto(all).get(entry.id) ?? []) : all.filter((s) => pending.includes(s.id));
	const options = all.filter((s) => !mine.some((m) => m.id === s.id));

	const add = () =>
		run(async () => {
			if (saved) await addPhotos(pick, [entry.id]);
			else {
				const next = [...pending, pick];
				setPending(next);
				writePending(next);
			}
		});
	const remove = (s: SeriesRow) =>
		run(async () => {
			if (saved) await removePhoto(s.id, entry.id);
			else {
				const next = pending.filter((id) => id !== s.id);
				setPending(next);
				writePending(next);
			}
		});

	return (
		<Screen><div className="m-stack" style={{ gap: 10 }}>
			{mine.length === 0 ? (
				<p className="m-sub">Not in a series.</p>
			) : (
				<ul className="m-list" style={{ gap: 4 }}>
					{mine.map((s) => (
						<li key={s.id} className="m-line" style={{ justifyContent: "space-between" }}>
							<a style={{ textDecoration: "underline" }} href={`/_emdash/admin/content/series/${s.id}`}>
								{s.title}
							</a>
							<button type="button" className="m-link m-danger" disabled={busy} onClick={() => void remove(s)}>
								Remove
							</button>
						</li>
					))}
				</ul>
			)}
			<div className="m-line">
				<label className="sr-only" htmlFor="memories-series-pick">
					Add to series
				</label>
				<select
					id="memories-series-pick"
					className="m-in" style={{ width: "auto" }}
					value={pick}
					onChange={(e) => setPick(e.target.value)}
					disabled={busy || options.length === 0}
				>
					<option value="">{options.length ? "Add to a series…" : "No other series"}</option>
					{options.map((s) => (
						<option key={s.id} value={s.id}>
							{s.title}
						</option>
					))}
				</select>
				<button type="button" className="m-btn" disabled={busy || !pick} onClick={() => void add()}>
					Add
				</button>
			</div>
			{!saved && pending.length ? <p className="m-sub">Added to the series when you save this photo.</p> : null}
			{error ? (
				<p role="alert" className="m-err">
					{error}
				</p>
			) : null}
		</div></Screen>
	);
}
