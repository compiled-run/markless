import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { siteBase } from '../../../website/site-base.ts';
import { CODE_PREFETCH_FILE } from '../../../website/tooling/code-client.ts';

export const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
export const GUARD_DIR = join(ROOT_DIR, 'scripts/benchmarks/perf-guards');
export const ANCHORS_PATH = join(GUARD_DIR, 'anchors.json');
export const BENCH_APP_DIR = join(ROOT_DIR, 'demos/interaction-benchmark/apps/markless');
export const WEBSITE_DIR = join(ROOT_DIR, 'website');
export const MDX_APP_DIR = join(ROOT_DIR, 'packages/router/fixtures/router');
export const RUNNER_DIR = join(ROOT_DIR, 'demos/interaction-benchmark/runner');

const [benchPort, docsPort, mdxPort = docsPort + 1] = (
	process.env.MARKLESS_PERF_GUARD_PORTS ?? '4221,4222'
)
	.split(',')
	.map(Number);
export const PORTS = { bench: benchPort, docs: docsPort, mdx: mdxPort };

// Constrained-profile cost model fitted by the interaction-benchmark granularity sweep.
export const COST_MODEL = {
	msPerSerialRound: 162,
	msPerGzipKB: 2,
};

// App size is never gated. Framework overhead is: per runtime module (rendered bytes before
// minification, independent of what shares its chunk) and per compiled construct.
// Loads per route for G16; the lowest of them is the page's weight.
export const LOAD_WEIGHT_RUNS = 3;
// Unthrottled, Linux CI's load event beat the bench pages' last modulepreload in 22 of 24 loads of / and /settings, so a 107-char
// branch of the link bridge ran or not; at 4x it came after it in 36 of 36. Rarer, not gone: a slow network or disk still loses it.
export const LOAD_WEIGHT_CPU_SLOWDOWN = 4;
// A load whose load event fired before every head modulepreload arrived is discarded; past this many per page G16 fails.
export const LOAD_WEIGHT_PRELOAD_RACE_RERUNS = 6;

export const BUDGETS = {
	// One build's lowest of three loads: bench pages 0 chars apart over 11 CI runs, docs pages 33 (2026-11-20); kept at 256 for now, tightening is a follow-up.
	loadExecutionSwingChars: 256,
	// Gzip is not additive: a PR's download growth measured up to 48 B more in the merge queue than on its own run (42 queue runs, 2026-10-30 to 11-11).
	loadDownloadCompositionBytes: 48,
	// The <Code> playground's prefetch moves with every compiler, bundler and runtime change: 24 open PRs on 2026-11-17 moved docs / by -71 to +1,713 B each, about 6 KB together.
	// What scrolling a docs page downloads is the same playground's code, so it has the same room.
	loadPlaygroundGrowthBytes: 16 * 1024,
	runtimeModuleGrowthBytes: 128,
	constructGlueGrowthBytes: 24,
	resumeRowGrowthBytes: 16,
	// The two builds run the same code; V8 reports the odd character of difference between runs.
	hiddenContentLoadChars: 512,
	// Below this the long panel no longer ships more code, and G14 would compare two equal pages.
	hiddenContentMinShippedGrowth: 8 * 1024,
	// The two pages run the same code at load; only the route table they ship differs.
	routeTableLoadChars: 512,
	// Below this the many-link page no longer ships a bigger route table, and G15 would compare two equal pages.
	routeTableMinHtmlGrowth: 4 * 1024,
	// Pages passing Caption only text loaded the same bytes with the short and long Gloss; on main the long one leaked 3.7 KB into them.
	staticPropArmLoadBytes: 512,
	staticPropArmLoadChars: 512,
	// Below this the long Gloss no longer loads more where it shows, and G18 would compare two equal builds.
	staticPropArmMinShownGrowth: 2 * 1024,
	// The two Workers differ only in a prerendered page's stylesheet; they measured 1 B apart.
	serverStylesheetGrowthBytes: 1024,
	// Below this the large build no longer ships a bigger prerendered stylesheet, and G17 would compare two equal builds.
	serverStylesheetMinCssGrowth: 64 * 1024,
	executionGrowth: 0.25,
	executionMinChars: 2048,
	initializerMinExtra: 2,
};

export const SITES = {
	bench: {
		label: 'interaction benchmark app',
		base: '/',
		routes: ['/', '/records', '/settings'],
	},
	docs: {
		label: 'docs site',
		base: siteBase,
		routes: [siteBase, `${siteBase}concepts/state`, `${siteBase}ui/accordion`],
		// The build's list of what a <Code> block downloads before a reader opens it; G16 weighs it apart from the page's own code.
		playgroundPrefetch: CODE_PREFETCH_FILE,
	},
	// Every docs page loads the page runtime for its navbar; this page has one counter, so runtime code that lands early shows.
	mdx: {
		label: 'small app with an MDX page',
		base: '/',
		routes: ['/docs/getting-started'],
	},
};

export const BENCH_ROUTE_SOURCES = {
	'/': 'pages/index.tsui',
	'/records': 'pages/records.tsui',
	'/settings': 'pages/settings.tsui',
};

// First-use actions measured for execution cost: runner contract case ids (runner/cases.mjs).
export const EXECUTION_ACTIONS = {
	counter: 'overview-counter-first',
	toggle: 'overview-toggle',
	tab: 'overview-tab',
	search: 'records-search',
	dialog: 'records-dialog-open',
	settings: 'settings-derived',
};

// Same-task dispatch: `start` boots the full runtime, then each follower is probed on the same page.
// A follower's `before` steps run unprobed; `until` names the DOM change that must land in the input's task.
const tid = (id) => ({ selector: `[data-testid="${id}"]` });
const shown = (id, suffix = '') => ({ selector: `[data-testid="${id}"]${suffix}`, present: true });
export const SAME_TASK_PROBES = [
	{
		route: '/',
		start: [{ click: tid('toggle-button') }],
		followers: [
			{ name: 'toggle again', event: 'click', step: { click: tid('toggle-button') } },
			{ name: 'counter', event: 'click', step: { click: tid('counter-increment') } },
			{ name: 'stepper', event: 'click', step: { click: tid('stepper-increment') } },
			{ name: 'tab', event: 'click', step: { click: tid('tab-activity') } },
			{
				name: 'filter empty state first shown',
				event: 'input',
				before: [{ focus: tid('filter-input') }],
				step: { insertText: 'zzz' },
				until: shown('filter-empty'),
			},
		],
	},
	{
		route: '/records',
		start: [{ click: tid('sort-score') }],
		followers: [
			{ name: 'sort name', event: 'click', step: { click: tid('sort-name') } },
			{ name: 'row select', event: 'change', step: { click: tid('record-select') } },
			{
				name: 'dialog first open',
				event: 'click',
				step: { click: tid('record-edit') },
				until: shown('edit-dialog', '[open]'),
			},
			{
				name: 'records @empty first shown',
				event: 'input',
				before: [{ click: tid('edit-cancel') }, { focus: tid('records-search') }],
				step: { insertText: 'zzzz' },
				until: shown('records-empty'),
			},
		],
	},
	{
		route: '/settings',
		start: [{ click: tid('settings-quantity') }, { insertText: '1' }],
		followers: [{ name: 'quantity input', event: 'input', step: { insertText: '2' } }],
	},
	{
		route: '/settings',
		start: [{ focus: tid('settings-name') }],
		followers: [
			{
				name: 'total first refreshed',
				event: 'input',
				before: [{ focus: tid('settings-unit-price') }],
				step: { insertText: '1' },
				until: { textChanges: '[data-testid="settings-total"]' },
			},
		],
	},
];

// Client navigations checked for a single fetch round: hover (intent) then click the link.
export const NAVIGATIONS = [
	{ from: '/', to: '/records', link: 'nav-records' },
	{ from: '/', to: '/settings', link: 'nav-settings' },
	{ from: '/records', to: '/', link: 'nav-overview' },
];

export const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;
export const msForGzipBytes = (bytes) => (bytes / 1024) * COST_MODEL.msPerGzipKB;
