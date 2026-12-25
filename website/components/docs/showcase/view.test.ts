import { describe, expect, it } from 'vitest';
import { showcaseApps } from './apps.data.ts';
import { appView, cards, dayName, progressLine } from './view.ts';
import type { ShowcaseApp } from './types.ts';

const sample = showcaseApps.find((app) => app.pages && app.javascript)!;
const counted = (moved: number, total: number): ShowcaseApp => ({ ...sample, pages: { ...sample.pages!, moved, total } });

describe('the showcase cards', () => {
	it('says how many pages moved in words, and nothing for an app with no page count', () => {
		expect(progressLine(counted(212, 498))).toBe('212 of 498 pages moved');
		expect(progressLine({ ...sample, pages: null })).toBeNull();
	});

	it('links each card to its preview only when one is chosen', () => {
		for (const card of cards) expect(card.preview).toBe(showcaseApps.find((app) => app.slug === card.slug)!.links.preview);
	});
});

describe('the report page', () => {
	it('lists every recorded figure with its day, and leaves out the ones the log does not have', () => {
		const view = appView(sample);
		expect(view.facts.map((fact) => fact.id)).toEqual(['pages', ...sample.checks.map((_, at) => `check-${at}`), 'javascript']);
		for (const fact of view.facts) expect(fact.text).toMatch(/\d{1,2} [A-Z][a-z]+ \d{4}\.$/);
		expect(appView({ ...sample, pages: null, javascript: null }).facts.map((fact) => fact.id)).not.toContain('javascript');
	});

	it('words every link, never a bare address', () => {
		for (const app of showcaseApps) for (const link of appView(app).links) expect(link.label).not.toMatch(/https?:\/\/|workers\.dev|vercel\.app/);
	});

	it('writes days in words', () => {
		expect(dayName('2026-10-22')).toBe('22 October 2026');
	});
});
