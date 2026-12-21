import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { showcaseApps } from './apps.data.ts';
import { pileCounts, pileHeight, PILES } from './sketch.ts';
import { appView, cards, dayName, progressLine } from './view.ts';
import type { ShowcaseApp } from './types.ts';

const grid = readFileSync(new URL('./showcase-grid.tsrx', import.meta.url), 'utf8');
const page = readFileSync(new URL('./app-page.tsrx', import.meta.url), 'utf8');
const sample = showcaseApps.find((app) => app.pages && app.javascript)!;
const counted = (moved: number, total: number): ShowcaseApp => ({ ...sample, pages: { ...sample.pages!, moved, total } });

describe('the showcase cards', () => {
	it('says how many pages moved in words, and nothing for an app with no page count', () => {
		expect(progressLine(counted(212, 498))).toBe('212 of 498 pages moved');
		expect(progressLine({ ...sample, pages: null })).toBeNull();
		expect(grid).toContain('@if (card.progress)');
	});

	it('piles the pages in proportion, never taller than the cap, and at least one sheet when a pile holds any', () => {
		expect(pileCounts(counted(10, 491))).toEqual({ old: 481, moved: 10 });
		expect(pileHeight(481, 491)).toBeCloseTo((PILES.max * 481) / 491);
		expect(pileHeight(491, 491)).toBe(PILES.max);
		expect(pileHeight(1, 10000)).toBeGreaterThan(2);
		expect(pileHeight(0, 491)).toBe(0);
		expect(pileCounts({ ...sample, pages: null })).toBeNull();
	});

	it('links each card to its preview as a plain link outside the card link, and leaves it out when none is chosen', () => {
		for (const card of cards) expect(card.previewHost).toBe(card.preview ? new URL(card.preview).host : null);
		expect(grid).toContain('</Link>\n\t\t\t\t@if (card.preview)');
		expect(grid).toContain('<a href={card.preview}>{card.previewHost}</a>');
	});
});

describe('the report page', () => {
	it('lists every recorded figure with its day, and leaves out the ones the log does not have', () => {
		const view = appView(sample);
		expect(view.facts.map((fact) => fact.id)).toEqual(['pages', ...sample.checks.map((_, at) => `check-${at}`), 'javascript']);
		for (const fact of view.facts) expect(fact.text).toMatch(/\d{1,2} [A-Z][a-z]+ \d{4}\.$/);
		expect(appView({ ...sample, pages: null, javascript: null }).facts.map((fact) => fact.id)).not.toContain('javascript');
	});

	it('writes days in words', () => {
		expect(dayName('2026-10-22')).toBe('22 October 2026');
	});

	it('is built from plain prose, lists and links, with no frame, pill or table', () => {
		expect(page).not.toMatch(/BrowserFrame|pill|sticker|<table|Sprite/);
	});
});
