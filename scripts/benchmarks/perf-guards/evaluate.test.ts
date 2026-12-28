import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, test } from 'vitest';
import { accept } from './cli.mjs';
import { BUDGETS } from './config.mjs';
import { evaluate } from './evaluate.mjs';
import { criticalPathRounds, routeHtml, scrollWeight, splitLoadFiles } from './measure.mjs';
import { compareCells } from './timing-guard.mjs';

type Json = Record<string, any>;

function measurement(): Json {
	return {
		sites: {
			bench: {
				routes: {
					'/records': {
						preload: {
							files: ['/build/a.js', '/build/b.js'],
							gzipBytes: 50_000,
							rounds: 1,
							chain: [],
							notPreloaded: [],
							missingFiles: [],
							attribution: { runtime: 30_000, glue: 8_000, author: 12_000 },
						},
						payPerUse: {
							pageMaps: ['pages/records.tsui'],
							shipped: 12,
							demandedFeatures: ['web/resume-keyed-repeats'],
							undemanded: [],
						},
						controls: [{ key: 'sort-score', kind: 'click', inputJs: [], errors: [] }],
						waste: {
							gzipBytes: 20_000,
							files: [
								{ file: '/build/a.js', gzipBytes: 40_000, neverGzipBytes: 20_000 },
							],
						},
					},
				},
				compileHints: { hinted: ['/build/a.js'], hintedNotPreloaded: [] },
				runtimeModules: { 'web/resume-branches': 4_000, 'web/resume-runtime': 9_000 },
				runtimeFeatures: { 'web/resume-branches': ['branch records'] },
				lean: {
					'/': {
						'click@counter-increment': 'scalar',
						'click@toggle-button': 'full-resume',
					},
				},
				execution: {
					counter: {
						caseId: 'overview-counter-first',
						route: '/',
						executedChars: 20_000,
						functions: 100,
						modules: 10,
						inputJs: [],
						scripts: [
							{
								url: '/build/a.js',
								executedChars: 20_000,
								functions: 100,
								modules: 10,
								initialized: [],
							},
						],
					},
				},
				sameTask: [
					{
						route: '/',
						name: 'toggle again',
						event: 'click',
						sawEvent: true,
						sameTask: true,
						responded: true,
					},
				],
				navigation: [
					{
						from: '/',
						to: '/records',
						link: 'nav-records',
						rounds: 1,
						documents: 0,
						errors: [],
						fetched: [{ file: '/build/r.js', named: true, round: 1, via: [] }],
					},
				],
			},
		},
		constructGlue: {
			'event handler': { bytesPerInstance: 2_900, oneInstance: 15_000 },
			'keyed @for': { bytesPerInstance: 5_300, oneInstance: 16_000 },
		},
		resumeRows: {
			'keyed rows': {
				rows: 10,
				bytesPerRow: 300,
				gzipBytesPerRow: 40,
				recordsPerRow: 8,
				resumeBytes: 9_000,
			},
		},
		hiddenContent: {
			short: { shippedBytes: 330_000, executedChars: 55_000, answered: true, errors: [] },
			long: { shippedBytes: 355_000, executedChars: 55_001, answered: true, errors: [] },
		},
		staticPropArms: {
			short: {
				routes: {
					tsrx: { executedChars: 3_820, jsGzipBytes: 20_686 },
					mdx: { executedChars: 1_891, jsGzipBytes: 2_106 },
					shown: { executedChars: 3_820, jsGzipBytes: 19_439 },
				},
				answered: true,
				pressJs: [],
			},
			long: {
				routes: {
					tsrx: { executedChars: 3_820, jsGzipBytes: 20_686 },
					mdx: { executedChars: 1_891, jsGzipBytes: 2_106 },
					shown: { executedChars: 3_820, jsGzipBytes: 22_929 },
				},
				answered: true,
				pressJs: [],
			},
		},
		serverStylesheets: {
			small: {
				workerBytes: 498_145,
				clientCssBytes: 939,
				copies: { prerendered: 0, runtime: 1, document: 1 },
			},
			large: {
				workerBytes: 498_146,
				clientCssBytes: 358_845,
				copies: { prerendered: 0, runtime: 1, document: 1 },
			},
		},
	};
}

const anchors = (): Json => ({
	version: 2,
	runtimeModules: { 'web/resume-branches': 4_000, 'web/resume-runtime': 9_000 },
	constructGlue: { 'event handler': 2_900, 'keyed @for': 5_300 },
	resumeRows: { 'keyed rows': 300 },
	execution: { counter: { executedChars: 20_000, functions: 100, modules: 10 } },
	lean: { '/': ['click@counter-increment'] },
	allowFullResume: [],
	knownViolations: [],
	history: [],
});

const failures = (m: Json, a: Json = anchors()) =>
	evaluate(m, a).failures.map((f: Json) => `[${f.guard}] ${f.message}`);

describe('performance guards', () => {
	test('the anchored measurement holds every guard', () => {
		expect(failures(measurement())).toEqual([]);
	});

	test('app size never fails: 5 KB more author code only changes the informational G1/G6 lines', () => {
		const m = measurement();
		const route = m.sites.bench.routes['/records'];
		route.preload.gzipBytes += 5 * 1024;
		route.preload.attribution.author += 5 * 1024;
		route.waste.gzipBytes += 5 * 1024;
		const result = evaluate(m, anchors());
		expect(result.failures).toEqual([]);
		expect(result.notes.map((n: Json) => n.message)).toContainEqual(
			expect.stringContaining(
				'bench /records: critical path 53.8 KB gzip in 2 files (runtime 29.3 KB, glue 7.8 KB, author 16.7 KB)',
			),
		);
	});

	test('G1 fails a second serial fetch round on the boot path', () => {
		const m = measurement();
		Object.assign(m.sites.bench.routes['/records'].preload, {
			rounds: 2,
			chain: ['/build/a.js', '/build/c.js'],
			notPreloaded: ['/build/c.js'],
		});
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G1] bench /records: boot needs 2 serial fetch rounds (anchor: 1). Chain: /build/a.js -> /build/c.js',
			),
		]);
	});

	test('G2 names the control whose first use fetched JS', () => {
		const m = measurement();
		m.sites.bench.routes['/records'].controls[0].inputJs = ['/build/late.js'];
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G2] bench /records: first click on "sort-score" fetched 1 JS file(s) after the input: /build/late.js',
			),
		]);
	});

	test('G3 fails execution growth over 25% and names the action and anchor', () => {
		const within = measurement();
		within.sites.bench.execution.counter.executedChars = 24_000;
		expect(failures(within)).toEqual([]);

		const over = measurement();
		over.sites.bench.execution.counter.executedChars = 30_000;
		const [message] = failures(over);
		expect(message).toContain('[G3] counter (overview-counter-first on /)');
		expect(message).toContain('anchor 19.5 KB / 100 / 10 (+50% source)');
		expect(message).toContain('pnpm perf:guard:accept execution "counter"');
	});

	test('G4 fails a lean action that moved to full resume unless it is allowed with a reason', () => {
		const m = measurement();
		m.sites.bench.lean['/']['click@counter-increment'] = 'full-resume';
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G4] bench /: action "click@counter-increment" moved from a lean dispatch path to full resume',
			),
		]);
		const allowed = {
			...anchors(),
			allowFullResume: [{ route: '/', action: 'click@counter-increment', reason: 'x' }],
		};
		expect(failures(m, allowed)).toEqual([]);
	});

	test('G5 fails a handler that ran after a task hop', () => {
		const m = measurement();
		m.sites.bench.sameTask[0].sameTask = false;
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G5] bench /: after the runtime started, "toggle again" (click) changed the DOM only after another task ran',
			),
		]);
	});

	test('G7 fails the compile hint on a file no route preloads', () => {
		const m = measurement();
		m.sites.bench.compileHints = {
			hinted: ['/build/a.js', '/build/lazy.js'],
			hintedNotPreloaded: ['/build/lazy.js'],
		};
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G7] bench: the eager compile hint is on files no route preloads: /build/lazy.js',
			),
		]);
	});

	test('G9 fails a chunk that names the hashed file of a chunk several pages load', () => {
		const m = measurement();
		m.sites.bench.chunkNameReferences = [{ file: '/build/a.js', names: ['/build/b.js'] }];
		expect(failures(m)).toEqual([]);
		m.sites.bench.routes['/other'] = {
			...m.sites.bench.routes['/records'],
			preload: {
				...m.sites.bench.routes['/records'].preload,
				files: ['/build/b.js', '/build/c.js'],
			},
		};
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G9] bench: /build/a.js names /build/b.js, which several pages load.',
			),
		]);
		m.sites.bench.chunkNameReferences = [];
		expect(failures(m)).toEqual([]);
	});

	test('G8 fails a chained navigation fetch, and a recorded known violation only reports it', () => {
		const m = measurement();
		Object.assign(m.sites.bench.navigation[0], {
			rounds: 2,
			fetched: [
				{ file: '/build/r.js', named: true, round: 1, via: [] },
				{ file: '/build/late.js', named: false, round: 2, via: ['/build/r.js'] },
			],
		});
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G8] bench / -> /records: navigation fetched JS in 2 serial rounds (anchor: 1): /build/late.js (round 2, imported by /build/r.js)',
			),
		]);
		const known = {
			...anchors(),
			knownViolations: [
				{ guard: 'G8', subject: 'bench / -> /records', reason: 'pre-existing' },
			],
		};
		expect(failures(m, known)).toEqual([]);
	});

	test('G10 fails a runtime module that grew past its per-feature budget and names the feature', () => {
		const small = measurement();
		small.sites.bench.runtimeModules['web/resume-branches'] += 100;
		expect(failures(small)).toEqual([]);

		const large = measurement();
		large.sites.bench.runtimeModules['web/resume-branches'] += 200;
		expect(failures(large)).toEqual([
			expect.stringContaining(
				'[G10] bench: runtime feature module web/resume-branches (demanded by branch records) got heavier: 4000 -> 4200 B (+200 B rendered, budget +128 B)',
			),
		]);
		expect(failures(large)[0]).toContain(
			'pnpm perf:guard:accept runtime "web/resume-branches"',
		);
	});

	test('G10 fails a runtime module that ships without an anchor', () => {
		const m = measurement();
		m.sites.bench.runtimeModules['web/new-helper'] = 300;
		expect(failures(m)).toEqual([
			expect.stringContaining(
				'[G10] bench: new runtime module web/new-helper (framework infrastructure no compiled record names) ships 300 B',
			),
		]);
	});

	test('G11 fails a runtime feature module on a page whose own demand never names it', () => {
		const m = measurement();
		m.sites.bench.routes['/records'].payPerUse.undemanded = ['web/resume-behaviors'];
		expect(failures(m)).toEqual([
			expect.stringContaining(
				"[G11] bench /records: runtime feature module web/resume-behaviors ships in the page's download, but no compiled demand of the page's own modules (pages/records.tsui) names it",
			),
		]);
	});

	test('G12 fails emitted glue per construct past its budget and names the construct', () => {
		const within = measurement();
		within.constructGlue['event handler'].bytesPerInstance += 24;
		expect(failures(within)).toEqual([]);

		const over = measurement();
		over.constructGlue['event handler'].bytesPerInstance += 64;
		expect(failures(over)).toEqual([
			expect.stringContaining(
				'[G12] event handler: the compiler emits 2964 B of glue per instance on the minimal fixture, anchor 2900 B: +64 B per event handler (budget +24 B)',
			),
		]);
	});

	test('G13 fails resume data per list row past its budget and names the list shape', () => {
		const within = measurement();
		within.resumeRows['keyed rows'].bytesPerRow += 16;
		expect(failures(within)).toEqual([]);

		const over = measurement();
		over.resumeRows['keyed rows'].bytesPerRow += 150;
		expect(failures(over)).toEqual([
			expect.stringContaining(
				'[G13] keyed rows: each row adds 450 B of resume data (40 B gzip, 8 records), anchor 300 B: +150 B per row (budget +16 B)',
			),
		]);
		const next = accept(
			anchors(),
			over,
			'resume',
			'keyed rows',
			'rows carry a new record',
			'2026-10-19',
		);
		expect(next.resumeRows).toEqual({ 'keyed rows': 450 });
		expect(failures(over, next)).toEqual([]);
	});

	test('G14 fails code run at load that grows with content the page has not shown', () => {
		const over = measurement();
		over.hiddenContent.long.executedChars += 25_000;
		expect(failures(over)).toEqual([
			expect.stringContaining(
				'[G14] an onIdle start runs 55000 chars at load with the short hidden help panel and 80001 with the long one, which ships 24.4 KB more code: +25001 chars run at load for content nobody opened (budget +512)',
			),
		]);

		const toothless = measurement();
		toothless.hiddenContent.long.shippedBytes = toothless.hiddenContent.short.shippedBytes;
		expect(failures(toothless)).toEqual([
			expect.stringContaining('the long panel must ship at least 8.0 KB more code'),
		]);

		const broken = measurement();
		broken.hiddenContent.long.errors = ['boom'];
		expect(failures(broken)).toEqual([
			expect.stringContaining(
				'[G14] the hidden-panel fixture did not answer its date panel or help button: boom',
			),
		]);
	});

	test('G18 fails a page that loads code for an arm its literal props rule out', () => {
		expect(failures(measurement())).toEqual([]);

		const leaking = measurement();
		leaking.staticPropArms.long.routes.tsrx.jsGzipBytes += 3_677;
		expect(failures(leaking)).toEqual([
			expect.stringContaining(
				'[G18] a page passing Caption only text loads 20.2 KB of JS and runs 3820 chars at load with the short Gloss, 23.8 KB and 3820 with the long one: +3677 B and +0 chars for a Gloss its literal props never show (budget +512 B, +512 chars)',
			),
		]);

		const running = measurement();
		running.staticPropArms.long.routes.mdx.executedChars += 1_500;
		expect(failures(running)).toEqual([
			expect.stringContaining('[G18] an MDX page passing Caption only text'),
		]);

		const toothless = measurement();
		toothless.staticPropArms.long.routes.shown.jsGzipBytes =
			toothless.staticPropArms.short.routes.shown.jsGzipBytes;
		expect(failures(toothless)).toEqual([
			expect.stringContaining('it must load at least 2.0 KB more'),
		]);

		const broken = measurement();
		broken.staticPropArms.long.answered = false;
		expect(failures(broken)).toEqual([
			expect.stringContaining("[G18] the static-prop fixture's /glossary did not open its Gloss"),
		]);
	});

	test('G2 fails a button inside an @if on a prop whose first press fetches code', () => {
		const late = measurement();
		for (const variant of ['short', 'long'] as const) late.staticPropArms[variant].pressJs = ['/build/late.js'];
		expect(failures(late)).toEqual([
			expect.stringContaining('[G2] the first press of a button inside an @if on a prop fetched /build/late.js'),
		]);
	});

	test('G17 fails a Worker that carries the stylesheet text of a prerendered page, or a sheet twice', () => {
		const over = measurement();
		over.serverStylesheets.large.workerBytes += 178_376;
		expect(failures(over)).toEqual([
			expect.stringContaining(
				"[G17] the inline-CSS fixture's Worker is 486.5 KB with its prerendered page's stylesheet small and 660.7 KB with it 349.5 KB bigger: +174.2 KB of Worker for CSS only a prerendered page uses (budget +1.0 KB)",
			),
		]);

		const carried = measurement();
		carried.serverStylesheets.small.copies.prerendered = 1;
		expect(failures(carried)).toEqual([
			expect.stringContaining(
				"the small Worker carries the prerendered page's stylesheet text 1 times, the runtime page's 1 times and the document's 1 times",
			),
		]);

		const twice = measurement();
		twice.serverStylesheets.large.copies.runtime = 2;
		expect(failures(twice)).toEqual([expect.stringContaining("the runtime page's 2 times")]);

		const toothless = measurement();
		toothless.serverStylesheets.large.clientCssBytes = 939;
		expect(failures(toothless)).toEqual([
			expect.stringContaining('the large build must ship at least 64.0 KB more CSS'),
		]);
	});

	test('accept re-anchors one subject and records the reason', () => {
		const m = measurement();
		m.sites.bench.runtimeModules['web/resume-branches'] = 4_400;
		const next = accept(
			anchors(),
			m,
			'runtime',
			'web/resume-branches',
			'branches learn nested arms',
			'2026-09-24',
		);
		expect(next.runtimeModules['web/resume-branches']).toBe(4_400);
		expect(next.runtimeModules['web/resume-runtime']).toBe(9_000);
		expect(next.history).toEqual([
			{
				date: '2026-09-24',
				guard: 'runtime',
				subject: 'web/resume-branches',
				from: 4_000,
				to: 4_400,
				reason: 'branches learn nested arms',
			},
		]);
		expect(() => accept(anchors(), m, 'runtime', 'web/resume-branches', '')).toThrow(
			'--reason',
		);

		m.constructGlue['keyed @for'].bytesPerInstance = 5_500;
		const glue = accept(
			anchors(),
			m,
			'construct',
			'keyed @for',
			'rows carry keys',
			'2026-09-24',
		);
		expect(glue.constructGlue).toEqual({ 'event handler': 2_900, 'keyed @for': 5_500 });
	});

	test('accepting a lean regression records an allowlist entry with the reason', () => {
		const m = measurement();
		m.sites.bench.lean['/']['click@counter-increment'] = 'full-resume';
		const next = accept(anchors(), m, 'lean', '/', 'counter now reads a handle', '2026-09-23');
		expect(next.allowFullResume).toEqual([
			{ route: '/', action: 'click@counter-increment', reason: 'counter now reads a handle' },
		]);
		expect(failures(m, next)).toEqual([]);
	});
});

describe('critical path rounds', () => {
	const graph: Record<string, string[]> = { '/a.js': ['/b.js'], '/b.js': ['/c.js'], '/c.js': [] };
	const imports = (path: string) => graph[path] ?? [];

	test('a fully preloaded import closure is one round', () => {
		expect(criticalPathRounds(['/a.js'], ['/a.js', '/b.js', '/c.js'], imports).rounds).toBe(1);
	});

	test('each unpreloaded link in a static chain adds a round', () => {
		expect(criticalPathRounds(['/a.js'], ['/a.js'], imports)).toEqual({
			rounds: 3,
			chain: ['/a.js', '/b.js', '/c.js'],
			notPreloaded: ['/b.js', '/c.js'],
		});
	});
});

describe('timing guard comparison', () => {
	const cell = (variant: string, median: number, successes = 10) => ({
		variant,
		caseId: 'records-search',
		phase: 'early',
		visits: 10,
		successes,
		metrics: { inputToResponseMs: { median } },
	});

	test('only a slowdown past both the ratio and the absolute floor is a regression', () => {
		expect(
			compareCells([cell('baseline', 100), cell('current', 120)], {
				ratio: 0.25,
				minMs: 30,
			})[0].regression,
		).toBe(false);
		expect(
			compareCells([cell('baseline', 100), cell('current', 140)], {
				ratio: 0.25,
				minMs: 30,
			})[0].regression,
		).toBe(true);
		expect(
			compareCells([cell('baseline', 100), cell('current', 100, 8)], {
				ratio: 0.25,
				minMs: 30,
			})[0].regression,
		).toBe(true);
	});
});

describe('measured routes', () => {
	test('a route that does not serve its page stops the measurement', async () => {
		const server = createServer((request, response) => {
			const real = request.url === '/real';
			response.statusCode = real ? 200 : 404;
			response.end(real ? '<p>real</p>' : '<p>not found</p>');
		});
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
		try {
			expect(await routeHtml(origin, '/real')).toBe('<p>real</p>');
			await expect(routeHtml(origin, '/gone')).rejects.toThrow(/\/gone answered 404/);
		} finally {
			await new Promise((resolve) => server.close(resolve));
		}
	});
});

describe('G16 load weight', () => {
	const withLoad = (load: Json) => {
		const m = measurement();
		m.sites.bench.routes['/records'].load = { files: ['/build/a.js'], ...load };
		return m;
	};
	const platform = `${process.platform}-${process.arch}`;
	const anchors = (extra: Json = {}) => ({
		loadWeight: {
			[platform]: { 'bench /records': { executedChars: 10_000, jsGzipBytes: 80_000 } },
		},
		...extra,
	});
	const g16 = (m: Json, a: Json) =>
		evaluate(m, a as never).failures.filter((f: Json) => f.guard === 'G16');

	test('a page that runs no more than the measured swing and downloads no more passes', () => {
		expect(g16(withLoad({ executedChars: 10_200, jsGzipBytes: 80_000 }), anchors())).toEqual(
			[],
		);
		expect(g16(withLoad({ executedChars: 9_000, jsGzipBytes: 70_000 }), anchors())).toEqual([]);
	});

	test('running more than the swing at load fails, even with no more bytes downloaded', () => {
		expect(
			g16(withLoad({ executedChars: 10_400, jsGzipBytes: 80_000 }), anchors()),
		).toHaveLength(1);
		const swing = BUDGETS.loadExecutionSwingChars;
		expect(
			g16(withLoad({ executedChars: 10_000 + swing, jsGzipBytes: 80_000 }), anchors()),
		).toEqual([]);
		expect(
			g16(withLoad({ executedChars: 10_000 + swing + 1, jsGzipBytes: 80_000 }), anchors()),
		).toHaveLength(1);
	});

	test('two accepted changes whose gzip does not add up pass within the composition allowance, and one byte past it fails', () => {
		const composed = anchors({});
		composed.loadWeight[platform]['bench /records'].jsGzipBytes += 43 + 88;
		const tree = (extra: number) =>
			withLoad({ executedChars: 10_000, jsGzipBytes: 80_000 + 43 + 88 + extra });
		expect(g16(tree(7), composed)).toEqual([]);
		expect(g16(tree(BUDGETS.loadDownloadCompositionBytes), composed)).toEqual([]);
		const over = g16(tree(BUDGETS.loadDownloadCompositionBytes + 1), composed);
		expect(over).toHaveLength(1);
		expect(over[0].message).toContain(`+${BUDGETS.loadDownloadCompositionBytes + 1} B gzip`);
	});

	test('the allowance is measured against the anchor, so unaccepted growth across pull requests adds up and fails', () => {
		const step = Math.ceil(BUDGETS.loadDownloadCompositionBytes / 2) + 1;
		expect(
			g16(withLoad({ executedChars: 10_000, jsGzipBytes: 80_000 + step }), anchors()),
		).toEqual([]);
		expect(
			g16(withLoad({ executedChars: 10_000, jsGzipBytes: 80_000 + 2 * step }), anchors()),
		).toHaveLength(1);
	});

	test('the composition allowance does not cover code run at load', () => {
		const swing = BUDGETS.loadExecutionSwingChars;
		expect(
			g16(
				withLoad({ executedChars: 10_000 + swing + 1, jsGzipBytes: 80_000 + 1 }),
				anchors(),
			),
		).toHaveLength(1);
	});

	test('a page without an anchor fails until one is accepted, and accept records both values', () => {
		expect(g16(withLoad({ executedChars: 1, jsGzipBytes: 1 }), {})).toHaveLength(1);
		const next = accept(
			{},
			withLoad({ executedChars: 1_234, jsGzipBytes: 5_678 }),
			'load',
			'bench /records',
			'test',
			'2026-10-28',
		);
		expect(next.loadWeight).toEqual({
			[platform]: { 'bench /records': { executedChars: 1_234, jsGzipBytes: 5_678 } },
		});
	});
});

describe('G16 on a page with a <Code> playground', () => {
	const platform = `${process.platform}-${process.arch}`;
	const page = { executedChars: 10_000, jsGzipBytes: 150_000 };
	const prefetch = { jsGzipBytes: 1_300_000 };
	const withPlayground = (pageBytes: number, playgroundBytes: number) => {
		const m = measurement();
		m.sites.bench.routes['/records'].load = {
			executedChars: page.executedChars,
			jsGzipBytes: pageBytes,
			files: ['/build/page.js'],
			playground: { jsGzipBytes: playgroundBytes, files: ['/assets/compile-worker.js'] },
		};
		return m;
	};
	const anchors = {
		loadWeight: {
			[platform]: { 'bench /records': page, 'bench /records playground': prefetch },
		},
	};
	const g16 = (m: Json, a: Json = anchors) =>
		evaluate(m, a as never).failures.filter((f: Json) => f.guard === 'G16');

	test("a compiler change that grows only the playground's prefetch leaves the page's own figure alone", () => {
		expect(g16(withPlayground(page.jsGzipBytes, prefetch.jsGzipBytes + 1_285))).toEqual([]);
	});

	test("the page's own code still fails one byte past the composition allowance, whatever the playground does", () => {
		const over = page.jsGzipBytes + BUDGETS.loadDownloadCompositionBytes + 1;
		const failures = g16(withPlayground(over, prefetch.jsGzipBytes - 5_000));
		expect(failures).toHaveLength(1);
		expect(failures[0].message).toMatch(/^bench \/records \(/);
	});

	test('the playground fails past its own allowance, and without an anchor', () => {
		const limit = prefetch.jsGzipBytes + BUDGETS.loadPlaygroundGrowthBytes;
		expect(g16(withPlayground(page.jsGzipBytes, limit))).toEqual([]);
		const over = g16(withPlayground(page.jsGzipBytes, limit + 1));
		expect(over).toHaveLength(1);
		expect(over[0].message).toContain('bench /records playground');
		const unanchored = structuredClone(anchors);
		delete unanchored.loadWeight[platform]['bench /records playground'];
		expect(g16(withPlayground(page.jsGzipBytes, prefetch.jsGzipBytes), unanchored)).toHaveLength(1);
	});

	test('accept records the page and its playground as two anchors', () => {
		const next = accept({}, withPlayground(150_010, 1_300_200), 'load', '*', 'test', '2026-11-17');
		expect(next.loadWeight[platform]).toEqual({
			'bench /records': { executedChars: page.executedChars, jsGzipBytes: 150_010 },
			'bench /records playground': { jsGzipBytes: 1_300_200 },
		});
		const only = accept({}, withPlayground(1, 1_300_300), 'load', 'bench /records playground', 'test');
		expect(only.loadWeight[platform]).toEqual({
			'bench /records playground': { jsGzipBytes: 1_300_300 },
		});
	});
});

describe('G16 on what scrolling to the controls downloads', () => {
	const platform = `${process.platform}-${process.arch}`;
	const page = { executedChars: 10_000, jsGzipBytes: 150_000 };
	const scrolled = (jsGzipBytes: number, files = ['/assets/editor.js']) => {
		const m = measurement();
		m.sites.bench.routes['/records'].load = { ...page, files: ['/build/page.js'], scroll: { jsGzipBytes, files } };
		return m;
	};
	const anchored = { loadWeight: { [platform]: { 'bench /records': page, 'bench /records scroll': { jsGzipBytes: 600_000 } } } };
	const unanchored = { loadWeight: { [platform]: { 'bench /records': page } } };
	const g16 = (m: Json, a: Json) => evaluate(m, a as never).failures.filter((f: Json) => f.guard === 'G16');

	test('growth past the allowance fails', () => {
		const limit = 600_000 + BUDGETS.loadPlaygroundGrowthBytes;
		expect(g16(scrolled(limit), anchored)).toEqual([]);
		const over = g16(scrolled(limit + 1), anchored);
		expect(over).toHaveLength(1);
		expect(over[0].message).toContain('bench /records scroll');
	});

	test('a page that starts to fetch on scroll fails without an anchor, and one that fetches nothing needs none', () => {
		expect(g16(scrolled(1), unanchored)).toHaveLength(1);
		expect(g16(scrolled(0, []), unanchored)).toEqual([]);
	});

	test('accept records it beside the page, and only for a page that fetches on scroll', () => {
		expect(accept({}, scrolled(600_100), 'load', '*', 'test').loadWeight[platform]).toEqual({
			'bench /records': page,
			'bench /records scroll': { jsGzipBytes: 600_100 },
		});
		expect(accept({}, scrolled(0, []), 'load', '*', 'test').loadWeight[platform]).toEqual({ 'bench /records': page });
	});

	test('a file several controls bring on screen is weighed once', () => {
		const controls = [{ scrollJs: ['/b.js', '/a.js'] }, { scrollJs: ['/a.js'] }, { scrollJs: [] }];
		expect(scrollWeight(controls, () => ({ gzipBytes: 10 }))).toEqual({ jsGzipBytes: 20, files: ['/a.js', '/b.js'] });
	});
});

describe('splitting what a page fetches at load', () => {
	const playground = new Set(['/assets/compile-worker.js', '/build/frame.js', '/build/shared.js']);
	const loaded = ['/assets/compile-worker.js', '/build/frame.js', '/build/page.js', '/build/shared.js'];

	test("a file counts as the playground's only when nothing but its prefetch asked for it", () => {
		expect(splitLoadFiles(loaded, { playground, own: new Set(['/build/page.js', '/build/shared.js']) })).toEqual({
			page: ['/build/page.js', '/build/shared.js'],
			playground: ['/assets/compile-worker.js', '/build/frame.js'],
		});
	});

	test("a file the playground lists is the page's when the page asked for it too, as the router's preload does", () => {
		const own = new Set(['/build/frame.js', '/build/page.js']);
		expect(splitLoadFiles(loaded, { playground, own }).page).toEqual(['/build/frame.js', '/build/page.js']);
	});

	test('a file only a prefetch the playground does not list asked for fails the measurement', () => {
		expect(() => splitLoadFiles([...loaded, '/build/stray.js'], { playground, own: new Set(['/build/page.js']) })).toThrow(
			'/build/stray.js',
		);
	});

	test('a site without a playground keeps every file as its own', () => {
		expect(splitLoadFiles(loaded, { playground: undefined, own: new Set() })).toEqual({
			page: loaded,
			playground: undefined,
		});
	});
});
