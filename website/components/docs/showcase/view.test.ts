import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { showcaseApps } from './apps.data.ts';
import { appView, cards, dayName, type RowMark, statsOf } from './view.ts';
import type { ShowcaseApp } from './types.ts';

const grid = readFileSync(new URL('./showcase-grid.tsui', import.meta.url), 'utf8');
const page = readFileSync(new URL('./app-page.tsui', import.meta.url), 'utf8');
const sprite = readFileSync(new URL('../../../public/ink-marks.svg', import.meta.url), 'utf8');
const sample = showcaseApps.find((app) => app.pages && app.javascript)!;
const counted = (moved: number, total: number): ShowcaseApp => ({ ...sample, pages: { ...sample.pages!, moved, total } });

describe('the showcase cards', () => {
	it('puts the number first on every figure line, in the same order on every app', () => {
		const stats = statsOf(counted(212, 498), () => 'JavaScript at load');
		expect(stats[0]).toMatchObject({ id: 'pages', figure: '212 of 498', label: 'pages moved' });
		expect(stats.map((stat) => stat.id)).toEqual(['pages', ...sample.checks.map((_, at) => `check-${at}`), 'javascript']);
		expect(stats.at(-1)).toMatchObject({ figure: sample.javascript!.before, to: sample.javascript!.after });
		expect(statsOf({ ...sample, pages: null }, () => '').map((stat) => stat.id)).not.toContain('pages');
		for (const card of cards) expect(card.stats.filter((stat) => stat.id.startsWith('check-')).length).toBeLessThanOrEqual(1);
	});

	it('links each card to its preview as a plain link outside the card link, and leaves it out when none is chosen', () => {
		for (const card of cards) expect(card.preview).toBe(showcaseApps.find((app) => app.slug === card.slug)!.links.preview);
		expect(grid).toContain('</Link>\n\t\t\t\t@if (card.preview)');
		expect(grid).toContain('<a href={card.preview} target="_blank" rel="noopener">Try the Markless version</a>');
		expect(page).toContain('<a href={app.links.preview} target="_blank" rel="noopener">Try the Markless version</a>');
	});
});

describe('the report page', () => {
	it('dates every figure in words and leaves out the ones the log does not have', () => {
		const view = appView(sample);
		for (const stat of view.stats) expect(stat.on).toMatch(/^\d{1,2} [A-Z][a-z]+ \d{4}$/);
		expect(appView({ ...sample, pages: null, javascript: null }).stats.map((stat) => stat.id)).not.toContain('javascript');
	});

	it('draws the page level at both sizes, and tilts only the grid cards', () => {
		for (const app of showcaseApps) {
			const view = appView(app);
			for (const placement of [view.placement, view.phonePlacement]) expect(placement.transform).toMatch(/^rotate\(0 /);
		}
		for (const card of cards) expect(card.placement.transform).not.toMatch(/^rotate\(0 /);
	});

	it('writes days in words', () => {
		expect(dayName('2026-10-22')).toBe('22 October 2026');
	});

	it('draws only marks the page-mark sprite holds', () => {
		const marks: RowMark[] = showcaseApps.flatMap((app) => {
			const view = appView(app);
			return [...view.stats.map((stat) => stat.mark), ...(view.left ? [view.left.mark] : []), ...view.links.map((link) => link.mark)];
		});
		const used = [...new Set([...marks.flatMap((mark) => (mark.sprite ? [mark.sprite] : [])), ...[...`${grid}${page}`.matchAll(/sprite: '([a-z-]+)'/g)].map((m) => m[1]!)])];
		for (const mark of used) expect(sprite, mark).toContain(`<symbol id="${mark}"`);
	});

	it('is built from plain prose, lists and links, with no frame, pill or table', () => {
		expect(page).not.toMatch(/BrowserFrame|pill|sticker|<table/);
	});
});
