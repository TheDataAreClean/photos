/**
 * Styles for the plugin's own admin screens. The admin ships a fixed
 * stylesheet, so layout utilities the plugin invents (grid columns, widths,
 * breakpoints) aren't in it: the layout lives here under `m-` names instead.
 */
import * as React from "react";

const css = `
.m-page{max-width:1200px;margin:0 auto;padding:16px;display:grid;gap:16px}
.m-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.m-split{display:grid;gap:24px;grid-template-columns:minmax(0,1fr) 300px;align-items:start}
@media(max-width:900px){.m-split{grid-template-columns:minmax(0,1fr)}}
.m-list{display:grid;gap:8px;list-style:none;margin:0;padding:0}
.m-row{display:grid;grid-template-columns:auto 112px minmax(0,1fr) auto;gap:12px;align-items:center;border:1px solid var(--m-line);border-radius:8px;padding:8px}
@media(max-width:600px){.m-row{grid-template-columns:auto 80px minmax(0,1fr)}.m-row>.m-aside{grid-column:2/4;justify-items:start}}
.m-thumb{width:112px;height:80px;object-fit:cover;border-radius:6px;display:block}
@media(max-width:600px){.m-thumb{width:80px;height:60px}}
.m-stack{display:grid;gap:4px;min-width:0}
.m-aside{display:grid;gap:4px;justify-items:end}
.m-side{display:grid;gap:18px;align-content:start}
.m-in{width:100%;border:1px solid var(--m-line);border-radius:6px;padding:6px 8px;background:transparent;color:inherit;font:inherit}
.m-btn{border:1px solid var(--m-line);border-radius:8px;padding:8px 14px;font-weight:500;background:transparent;color:inherit;cursor:pointer}
.m-btn:disabled{opacity:.5;cursor:default}
.m-pri{background:#1a73e8;border-color:#1a73e8;color:#fff}
.m-chips{display:flex;flex-wrap:wrap;gap:8px}
.m-chip{border:1px solid var(--m-line);border-radius:999px;padding:4px 12px;background:transparent;color:inherit;cursor:pointer;font-size:14px}
.m-chip[aria-pressed=true]{background:#1a73e8;border-color:#1a73e8;color:#fff}
.m-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));list-style:none;margin:0;padding:0}
.m-card{position:relative;overflow:hidden;border:2px solid var(--m-line);border-radius:8px}
.m-card.on{border-color:#1a73e8}
.m-card img,.m-card .m-blank{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.m-blank{background:var(--m-line)}
.m-cap{display:block;padding:8px;font-size:14px}
.m-cap b{display:block;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-cap small{display:block;color:color-mix(in srgb,currentColor 68%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-tick{position:absolute;top:8px;left:8px;z-index:2;width:28px;height:28px;display:grid;place-items:center;background:rgba(255,255,255,.92);border-radius:6px;cursor:pointer}
.m-badge{position:absolute;top:8px;right:8px;z-index:2;font-size:12px;padding:2px 8px;border-radius:999px;background:#fff3cd;color:#664d03}
.m-sq:focus-visible,.m-star:focus-visible,.m-btn:focus-visible,.m-chip:focus-visible{outline:2px solid #1a73e8;outline-offset:2px}
.m-bar{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:30;max-width:92vw;display:grid;gap:10px;background:#1f2328;color:#fff;border-radius:12px;padding:10px 14px;box-shadow:0 8px 30px rgba(0,0,0,.3);font-size:14px}
.m-bar .m-btn{background:#2d333b;border-color:#444;color:#fff;padding:6px 12px}
.m-bar .m-pri{background:#1a73e8;border-color:#1a73e8}
.m-bar select,.m-bar input{background:#2d333b;color:#fff;border:1px solid #444;border-radius:6px;padding:6px 8px}
.m-line{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.m-strip{display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr));list-style:none;margin:0;padding:0}
.m-strip.wide{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}
.m-strip.pick{grid-template-columns:repeat(3,minmax(0,1fr));gap:4px}
.m-tile{position:relative;overflow:hidden;border:1px solid var(--m-line);border-radius:6px;cursor:grab}
.m-tile img,.m-tile .m-blank{width:100%;aspect-ratio:4/3;object-fit:cover;display:block}
.m-star{position:absolute;top:2px;right:2px;background:rgba(255,255,255,.92);border:0;border-radius:6px;padding:0 6px;font-size:18px;cursor:pointer}
.m-star[aria-pressed=true]{color:#f5a623}
.m-sq{display:block;width:100%;padding:0;border:2px solid transparent;border-radius:6px;overflow:hidden;background:none;cursor:pointer}
.m-sq[aria-pressed=true]{border-color:#1a73e8}
.m-sq img,.m-sq .m-blank{width:100%;aspect-ratio:1;object-fit:cover;display:block}
.m-sub{color:color-mix(in srgb,currentColor 68%,transparent);font-size:13px}
.m-err{color:#c0262d}
.m-star-on{color:#f5a623;font-size:20px;background:none;border:0;cursor:pointer}
.m-star-off{color:#999;font-size:20px;background:none;border:0;cursor:pointer}
.m-link{background:none;border:0;padding:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit}
.m-danger{color:#c0262d}
[data-memories]{--m-line:color-mix(in srgb,currentColor 20%,transparent)}
`;

let injected = false;
function ensureStyles() {
	if (injected || typeof document === "undefined") return;
	injected = true;
	const style = document.createElement("style");
	style.dataset.memoriesStyles = "";
	style.textContent = css;
	document.head.appendChild(style);
}

/** Wrap a screen: the styles go into the page once, scoped by `[data-memories]`. */
export function Screen({ children, className = "" }: { children: React.ReactNode; className?: string }) {
	ensureStyles();
	return (
		<div data-memories className={className}>
			{children}
		</div>
	);
}
