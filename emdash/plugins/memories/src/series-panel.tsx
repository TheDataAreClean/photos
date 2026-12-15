/**
 * "Series" panel on a photo's edit page: see which series the photo is in,
 * add it to another, or take it out. Saves straight to the series, so no
 * trip to the series page.
 */
import { type ContentEditorPanelContext, fetchContentList } from "@emdash-cms/admin";
import * as React from "react";

import { addToSeries, removeFromSeries, seriesOfPhoto } from "./series.js";

type Row = { id: string; title: string | null };

export function SeriesPanel({ entry }: ContentEditorPanelContext) {
	const [member, setMember] = React.useState<Row[] | null>();
	const [all, setAll] = React.useState<Row[]>([]);
	const [pick, setPick] = React.useState("");
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string>();

	const load = React.useCallback(async () => {
		setMember(await seriesOfPhoto(entry.id));
		const list = await fetchContentList("series", { limit: 100 });
		setAll(list.items.map((s) => ({ id: s.id, title: typeof s.data.title === "string" ? s.data.title : s.slug })));
	}, [entry.id]);
	React.useEffect(() => {
		void load().catch((e) => setError(String(e instanceof Error ? e.message : e)));
	}, [load]);

	const run = async (job: () => Promise<void>) => {
		setBusy(true);
		setError(undefined);
		try {
			await job();
			setPick("");
			await load();
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
		} finally {
			setBusy(false);
		}
	};

	if (member === undefined) return <p className="text-sm text-kumo-subtle">Loading…</p>;
	const inIds = new Set((member ?? []).map((m) => m.id));
	const options = all.filter((s) => !inIds.has(s.id));

	return (
		<div className="grid gap-3 text-sm">
			{member === null ? (
				<p className="text-kumo-subtle">Publish this photo first, then you can add it to a series here.</p>
			) : member.length === 0 ? (
				<p className="text-kumo-subtle">Not in a series.</p>
			) : (
				<ul className="grid gap-1">
					{member.map((s) => (
						<li key={s.id} className="flex items-center justify-between gap-2">
							<a className="underline" href={`/_emdash/admin/content/series/${s.id}`}>
								{s.title || s.id}
							</a>
							<button
								type="button"
								className="text-kumo-danger underline"
								disabled={busy}
								onClick={() => void run(() => removeFromSeries(s.id, entry.id))}
							>
								Remove
							</button>
						</li>
					))}
				</ul>
			)}
			{member !== null ? (
				<div className="flex flex-wrap items-center gap-2">
					<label className="sr-only" htmlFor="memories-series-pick">
						Add to series
					</label>
					<select
						id="memories-series-pick"
						className="rounded border border-kumo-line bg-transparent p-1"
						value={pick}
						onChange={(e) => setPick(e.target.value)}
						disabled={busy || options.length === 0}
					>
						<option value="">{options.length ? "Add to a series…" : "No other series"}</option>
						{options.map((s) => (
							<option key={s.id} value={s.id}>
								{s.title || s.id}
							</option>
						))}
					</select>
					<button
						type="button"
						className="rounded border border-kumo-line px-2 py-1"
						disabled={busy || !pick}
						onClick={() => void run(() => addToSeries(pick, [entry.id]))}
					>
						Add
					</button>
				</div>
			) : null}
			{error ? (
				<p role="alert" className="text-kumo-danger">
					{error}
				</p>
			) : null}
		</div>
	);
}
