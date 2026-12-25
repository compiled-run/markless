import { describe, expect, it } from 'vitest';
import { checkReports, pagesReport, type GuardRecord, type GuardReport } from '../../apps/guard.ts';
import type { ScreenResult } from '../../apps/measure.ts';

const screen = (route: string, over: Partial<ScreenResult> = {}): ScreenResult => ({
	page: `pages${route === '/' ? '/index' : route}.tsrx`,
	route,
	builds: true,
	refusals: [],
	keyboardOnly: 0,
	styled: true,
	...over,
});

const record: GuardRecord = {
	pages: { notes: 6, shop: 7 },
	whole: { notes: true, shop: false },
};

const report = (over: Partial<GuardReport> = {}): GuardReport => ({
	markless: 'm',
	dragon: 'd',
	pages: {
		notes: { count: 6, of: 6, seconds: 1, notCounted: [] },
		shop: { count: 7, of: 7, seconds: 1, notCounted: [] },
	},
	whole: { notes: { builds: true, seconds: 1 }, shop: { builds: false, seconds: 1, error: 'x' } },
	...over,
});

describe('the Markless app guard', () => {
	it('counts a page only when it builds, has no refusal and Dragon exports its styles', () => {
		const counted = pagesReport(
			[
				screen('/'),
				screen('/a', { styled: 'Dragon refused: z-index' }),
				screen('/b', { styled: null }),
				screen('/c', {
					builds: false,
					refusals: [{ code: 'X', message: 'no view', file: null, line: null }],
					styled: undefined,
				}),
			],
			2,
		);
		expect(counted).toEqual({
			count: 1,
			of: 4,
			seconds: 2,
			notCounted: [
				{ route: '/a', why: 'Dragon refused: z-index' },
				{ route: '/b', why: 'no style export (the page has no styles)' },
				{ route: '/c', why: 'X: no view' },
			],
		});
	});

	it('passes at the record, and names a rise as a record to raise', () => {
		expect(checkReports(record, [report()])).toMatchObject({ failures: [], raises: [] });
		const better = checkReports(record, [
			report({ whole: { notes: { builds: true, seconds: 1 }, shop: { builds: true, seconds: 1 } } }),
		]);
		expect(better.failures).toEqual([]);
		expect(better.raises).toEqual(['shop: the whole-app build now passes (recorded: fails)']);
	});

	it('fails on fewer compiling pages, or a whole-app build that passed and now fails', () => {
		const worse = checkReports(record, [
			report({
				pages: {
					notes: { count: 4, of: 6, seconds: 1, notCounted: [{ route: '/', why: 'unstable paint' }] },
					shop: { count: 7, of: 7, seconds: 1, notCounted: [] },
				},
				whole: { notes: { builds: false, seconds: 1, error: 'the app has no ios build' }, shop: { builds: false, seconds: 1, error: 'x' } },
			}),
		]);
		expect(worse.failures).toEqual([
			'notes: 4 of 6 pages compile, the record is 6 (/: unstable paint)',
			'notes: the whole-app build fails, the record is that it builds (the app has no ios build)',
		]);
	});

	it('reads reports split across jobs, and fails an app the reports leave out or measure twice', () => {
		const { pages, whole } = report();
		expect(
			checkReports(record, [
				report({ pages: { notes: pages.notes! }, whole: {} }),
				report({ pages: { shop: pages.shop! }, whole }),
			]).failures,
		).toEqual([]);
		expect(checkReports(record, [report({ pages: { notes: pages.notes! } })]).failures).toEqual([
			'shop: no report counted its pages',
		]);
		expect(checkReports(record, [report(), report({ pages: {}, whole: { shop: whole.shop! } })]).failures).toEqual([
			'shop: two reports built the whole app',
		]);
	});
});
