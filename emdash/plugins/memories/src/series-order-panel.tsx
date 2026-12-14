/**
 * "Photo order" panel on a series' edit page: drag a photo to a new place, or
 * use the arrows. The order is saved to the series straight away.
 */
import type { ContentEditorPanelContext } from "@emdash-cms/admin";
import * as React from "react";

import { reorderSeries, seriesPhotos } from "./series.js";

type Row = { id: string; title: string | null };

export function SeriesOrderPanel({ entry }: ContentEditorPanelContext) {
	const [rows, setRows] = React.useState<Row[]>();
	const [drag, setDrag] = React.useState<number | null>(null);
	const [busy, setBusy] = React.useState(false);
	const [error, setError] = React.useState<string>();
	const [saved, setSaved] = React.useState(false);

	React.useEffect(() => {
		void seriesPhotos(entry.id)
			.then(setRows)
			.catch((e) => setError(e instanceof Error ? e.message : String(e)));
	}, [entry.id]);

	const move = async (from: number, to: number) => {
		if (!rows || from === to || to < 0 || to >= rows.length) return;
		const next = [...rows];
		next.splice(to, 0, next.splice(from, 1)[0]);
		setRows(next);
		setBusy(true);
		setError(undefined);
		try {
			await reorderSeries(entry.id, next.map((r) => r.id));
			setSaved(true);
		} catch (e) {
			setError(e instanceof Error ? e.message : String(e));
			setRows(rows);
		} finally {
			setBusy(false);
		}
	};

	if (!rows) return <p className="text-sm text-kumo-subtle">{error ?? "Loading…"}</p>;
	if (rows.length < 2) return <p className="text-sm text-kumo-subtle">Add at least two photos to set their order.</p>;

	return (
		<div className="grid gap-2 text-sm">
			<ol className="grid gap-1">
				{rows.map((r, i) => (
					<li
						key={r.id}
						draggable={!busy}
						onDragStart={() => setDrag(i)}
						onDragOver={(e) => e.preventDefault()}
						onDrop={() => {
							if (drag !== null) void move(drag, i);
							setDrag(null);
						}}
						className="flex cursor-grab items-center gap-2 rounded border border-kumo-line px-2 py-1"
					>
						<span className="w-5 text-kumo-subtle">{i + 1}</span>
						<span className="min-w-0 flex-1 truncate">{r.title || r.id}</span>
						<button type="button" aria-label={`Move ${r.title || "photo"} up`} disabled={busy || i === 0} onClick={() => void move(i, i - 1)}>
							↑
						</button>
						<button
							type="button"
							aria-label={`Move ${r.title || "photo"} down`}
							disabled={busy || i === rows.length - 1}
							onClick={() => void move(i, i + 1)}
						>
							↓
						</button>
					</li>
				))}
			</ol>
			{saved ? (
				<p role="status" className="text-kumo-subtle">
					Order saved. Reload this page before editing the Photos field below, so it shows the new order.{" "}
					<button type="button" className="underline" onClick={() => window.location.reload()}>
						Reload
					</button>
				</p>
			) : null}
			{error ? (
				<p role="alert" className="text-kumo-danger">
					{error}
				</p>
			) : null}
		</div>
	);
}
