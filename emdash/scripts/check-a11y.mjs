// Accessibility scan: runs axe on each page at 1440 and 390 wide and fails on any violation.
// The site must be running (see COMMANDS.md). A11Y_URL overrides the address; CHROMIUM_PATH points at a Chromium binary
// when Playwright's own copy isn't installed.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright-core';

const BASE = (process.env.A11Y_URL || 'http://localhost:4321').replace(/\/$/, '');
const PAGES = ['/', '/no-such-page/'];
const WIDTHS = [1440, 390];

const axe = await readFile(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const found = [];
for (const width of WIDTHS) {
	for (const path of PAGES) {
		const page = await browser.newPage({ viewport: { width, height: width > 500 ? 900 : 844 } });
		// nothing from other sites: the run stays local and quick
		await page.route((url) => !['localhost', '127.0.0.1'].includes(url.hostname), (r) => r.abort());
		const res = await page.goto(BASE + path, { waitUntil: 'load' });
		if (!res || res.status() >= 500) found.push(`${path} at ${width}: HTTP ${res?.status()}`);
		await page.evaluate(() => document.fonts.ready);
		await page.waitForTimeout(500); // let fades and transitions settle: axe misjudges a half-faded element
		await page.addScriptTag({ content: axe });
		const v = await page.evaluate(async () => (await window.axe.run(document)).violations.map((x) => `${x.id} (${x.nodes.length}): ${x.nodes[0].target.join(' ')}`));
		for (const x of v) found.push(`${path} at ${width}: ${x}`);
		await page.close();
	}
}
await browser.close();
if (found.length) { console.error(found.join('\n')); process.exit(1); }
console.log(`axe: no violations on ${PAGES.length} pages at ${WIDTHS.join(' and ')}`);
