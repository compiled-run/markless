import { expect, test } from 'vitest';
import { transformTsrxModule } from '../src/transform.ts';
import { PropFlowRegistry, type ModulePropFlow } from '../src/prop-flow.ts';

const caption = '/app/components/caption.tsrx';
const gloss = '/app/components/gloss.tsrx';
const icon = '/app/components/icon.tsrx';

// Caption renders Gloss only in its @if (word) arm, and Icon outside any branch.
const captionFlow: ModulePropFlow = {
	components: [{ name: 'Caption', exportNames: ['default'] }],
	decided: [],
	edges: [
		{
			id: 'component-edge:0',
			parentComponentName: 'Caption',
			childComponentName: 'Gloss',
			importSource: './gloss.tsrx',
			props: { word: { kind: 'forwarded', props: ['word'], source: 'word' } },
			childCount: 0,
			branchArms: [{ branchSiteId: 'branch-site:0', arm: 0 }],
		},
		{
			id: 'component-edge:1',
			parentComponentName: 'Caption',
			childComponentName: 'Icon',
			importSource: './icon.tsrx',
			props: {},
			childCount: 0,
		},
	],
	branches: [
		{
			id: 'branch-site:0',
			componentName: 'Caption',
			kind: 'if',
			armCount: 2,
			propTest: { kind: 'prop', path: ['word'] },
		},
	],
};

function page(props: ModulePropFlow['edges'][number]['props']): ModulePropFlow {
	return {
		components: [{ name: 'Page', exportNames: ['default'] }],
		decided: [],
		edges: [
			{
				id: 'component-edge:0',
				parentComponentName: 'Page',
				childComponentName: 'Caption',
				importSource: '../components/caption.tsrx',
				props,
				childCount: 0,
			},
		],
	};
}

function registry(pages: Record<string, ModulePropFlow>) {
	const flows = new PropFlowRegistry();
	flows.record(
		caption,
		captionFlow,
		new Map([
			['component-edge:0', gloss],
			['component-edge:1', icon],
		]),
	);
	for (const [file, flow] of Object.entries(pages))
		flows.record(file, flow, new Map([['component-edge:0', caption]]));
	return flows;
}

const textOnly = page({ text: { kind: 'fixed', value: { value: 'plain' } } });
const withWord = page({ word: { kind: 'fixed', value: { value: 'state' } } });

function unreachable(
	flows: PropFlowRegistry,
	files: string[],
	{ roots = files.filter((file) => file.includes('/pages/')), importers = {} } = {} as {
		roots?: string[];
		importers?: Record<string, string[]>;
	},
) {
	const result = flows.unreachableChildren(
		new Set([caption, gloss, icon, ...files]),
		new Set(roots),
		new Map(Object.entries(importers).map(([file, from]) => [file, new Set(from)])),
	);
	return Object.fromEntries([...result].map(([file, children]) => [file, [...children]]));
}

test('a route whose every Caption caller passes only text never reaches Gloss, and still reaches Icon', () => {
	const flows = registry({ '/app/pages/a.tsrx': textOnly, '/app/pages/b.tsrx': textOnly });
	expect(unreachable(flows, ['/app/pages/a.tsrx', '/app/pages/b.tsrx'])).toEqual({
		[caption]: [gloss],
	});
});

test('one caller on the route that passes the word keeps Gloss', () => {
	const flows = registry({ '/app/pages/a.tsrx': textOnly, '/app/pages/b.tsrx': withWord });
	expect(unreachable(flows, ['/app/pages/a.tsrx', '/app/pages/b.tsrx'])).toEqual({});
	// A caller on another route does not count.
	expect(unreachable(flows, ['/app/pages/a.tsrx'])).toEqual({ [caption]: [gloss] });
});

test.each([
	['state', { kind: 'changing', source: 'shown' }],
	['a value the build cannot see', { kind: 'unknown', source: 'pick()' }],
	['a fixed callback with no value', { kind: 'fixed' }],
] as const)('a caller passing the word %s keeps Gloss', (_, word) => {
	const flows = registry({ '/app/pages/a.tsrx': page({ word }) });
	expect(unreachable(flows, ['/app/pages/a.tsrx'])).toEqual({});
});

test('projected children decide a children test, not a children attribute beside them', () => {
	const flows = new PropFlowRegistry();
	flows.record(
		caption,
		{
			...captionFlow,
			branches: [
				{ ...captionFlow.branches![0]!, propTest: { kind: 'prop', path: ['children'] } },
			],
		},
		new Map([
			['component-edge:0', gloss],
			['component-edge:1', icon],
		]),
	);
	const caller = (childCount: number) =>
		page({ children: { kind: 'fixed', value: { value: undefined } } }).edges.map((edge) => ({
			...edge,
			childCount,
		}));
	flows.record(
		'/app/pages/a.tsrx',
		{ ...textOnly, edges: caller(1) },
		new Map([['component-edge:0', caption]]),
	);
	expect(unreachable(flows, ['/app/pages/a.tsrx'])).toEqual({});
	flows.record(
		'/app/pages/a.tsrx',
		{ ...textOnly, edges: caller(0) },
		new Map([['component-edge:0', caption]]),
	);
	expect(unreachable(flows, ['/app/pages/a.tsrx'])).toEqual({ [caption]: [gloss] });
});

test('a caller spreading props keeps Gloss', () => {
	const flows = registry({
		'/app/pages/a.tsrx': {
			...textOnly,
			edges: [{ ...textOnly.edges[0]!, spread: { kind: 'changing', source: 'rest' } }],
		},
	});
	expect(unreachable(flows, ['/app/pages/a.tsrx'])).toEqual({});
});

test('Caption keeps every arm when a file the registry has no record of imports it', () => {
	const flows = registry({ '/app/pages/a.tsrx': textOnly });
	expect(
		unreachable(flows, ['/app/pages/a.tsrx', '/app/lib/barrel.ts'], {
			importers: { [caption]: ['/app/pages/a.tsrx', '/app/lib/barrel.ts'] },
		}),
	).toEqual({});
	expect(
		unreachable(flows, ['/app/pages/a.tsrx'], {
			importers: { [caption]: ['/app/pages/a.tsrx'] },
		}),
	).toEqual({ [caption]: [gloss] });
});

test('Caption keeps every arm with no recorded caller on the route, or as a route root itself', () => {
	const flows = registry({});
	expect(unreachable(flows, [])).toEqual({});
	const called = registry({ '/app/pages/a.tsrx': textOnly });
	expect(unreachable(called, ['/app/pages/a.tsrx'], { roots: [caption] })).toEqual({});
});

test('an MDX page recorded with its literal props decides the arm as a TSRX caller does', () => {
	const flows = registry({});
	flows.recordLiteralInstances('/app/pages/notes.mdx', [
		{ childSource: caption, props: { text: 'plain' } },
	]);
	expect(unreachable(flows, ['/app/pages/notes.mdx'])).toEqual({ [caption]: [gloss] });
	flows.recordLiteralInstances('/app/pages/notes.mdx', [
		{ childSource: caption, props: { text: 'plain', word: 'state' } },
	]);
	expect(unreachable(flows, ['/app/pages/notes.mdx'])).toEqual({});
	// A literal caller passes nothing that changes, so no prop-decided refusal names it.
	expect(flows.refusals()).toEqual([]);
});

test.each([
	['its own name', 'export function Panel', '', "import { Panel } from './panel.tsrx';", '<Panel open={shown} />'],
	['a namespace import', 'export function Panel', '', "import * as ui from './panel.tsrx';", '<ui.Panel open={shown} />'],
	['another exported name', 'function Panel', 'export { Panel as Sheet };', "import { Sheet } from './panel.tsrx';", '<Sheet open={shown} />'],
	['a second exported name', 'export function Panel', 'export { Panel as Sheet };', "import { Sheet as Shown } from './panel.tsrx';", '<Shown open={shown} />'],
	['a default export written after it', 'function Panel', 'export default Panel;', "import Any from './panel.tsrx';", '<Any open={shown} />'],
])('a caller that changes a prop is found through %s', async (_, declared, exported, imports, use) => {
	const panel = '/app/panel.tsrx';
	const main = '/app/main.tsrx';
	const flows = new PropFlowRegistry();
	const record = async (filename: string, source: string) => {
		const { propFlow } = await transformTsrxModule({ filename, source, environment: 'client' });
		flows.record(filename, propFlow!, new Map(propFlow!.edges.map(({ id, importSource }) => [id, importSource ? panel : filename])));
	};
	await record(
		panel,
		`import { state } from '@markless/core';

function Counter() @{
	let count = state(0);
	<button onClick={() => count++}>{count}</button>
}

${declared}({ open }: { readonly open: boolean }) @{
	<section>
		@if (open) {
			<Counter />
		}
	</section>
}
${exported}
`,
	);
	await record(
		main,
		`import { state } from '@markless/core';
${imports}

export function Main() @{
	let shown = state(false);
	<main><button onClick={() => (shown = !shown)}>flip</button>${use}</main>
}
`,
	);
	expect(flows.decidedRefusals().map(({ source, sources }) => ({ source, sources: [...sources].sort() }))).toEqual([
		{ source: panel, sources: [main, panel] },
	]);
});

test('a prop never changes only while every caller, up to one nobody renders, passes it a fixed value', () => {
	const middle: ModulePropFlow = {
		components: [{ name: 'Page', exportNames: ['default'] }],
		decided: [],
		edges: [{ ...withWord.edges[0]!, props: { word: { kind: 'forwarded', props: ['term'], source: 'term' } } }],
	};
	const never = (pages: Record<string, ModulePropFlow>) => registry(pages).neverChanges(caption, 'Caption', ['word']);
	expect(never({ '/app/pages/a.tsrx': withWord })).toBe(true);
	expect(never({ '/app/pages/a.tsrx': withWord, '/app/pages/b.tsrx': textOnly })).toBe(true);
	expect(never({})).toBe(false);
	expect(never({ '/app/pages/a.tsrx': middle })).toBe(false);
	for (const kind of ['changing', 'unknown'] as const)
		expect(never({ '/app/pages/a.tsrx': withWord, '/app/pages/b.tsrx': page({ word: { kind, source: 'w' } }) })).toBe(false);
});
