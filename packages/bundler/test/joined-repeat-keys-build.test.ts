import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { parseSync } from 'rolldown/experimental';
import { build as viteBuild, createBuilder, createLogger, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import type { RuntimePart } from '../src/build/runtime-parts.ts';
import { marklessSourceAliases } from './helpers.ts';
import { MARKLESS_BUILD_PREFIX, MARKLESS_BYTE_ATTRIBUTION } from '../src/build/chunking.ts';
import { marklessBuildManifestPath } from '../src/build/build-manifests.ts';

// A client build decides which optional runtime parts its app needs before it reads the runtime, so it builds once and
// ships what a build told the parts up front ships.
const repoRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
afterAll(async () => {
	await Promise.all(roots.map((path) => rm(path, { force: true, recursive: true })));
});

const attached = `import { state } from '@markless/core';

export function App() @{
	let seats = state([{ id: 1 }, { id: 2 }]);
	<main>
		<button onClick={() => (seats = [...seats, { id: seats.length + 1 }])}>add</button>
		<ol>
			@for (const seat of seats; key seat.id) {
				<li attach={(element) => { element.title = 'on'; }}>{seat.id}</li>
			}
		</ol>
	</main>
}
`;

const page = (key: string) => `import { state } from '@markless/core';

export function App() @{
	let seats = state([{ row: 'b', n: 2 }, { row: 'a', n: 1 }]);
	<main>
		<button onClick={() => (seats = [...seats].reverse())}>flip</button>
		<ol>
			@for (const seat of seats; key ${key}) {
				<li>{seat.row}</li>
			}
		</ol>
	</main>
}
`;

const board = `import { state } from '@markless/core';

export function App() @{
	let lanes = state([{ key: 'todo' }]);
	let cards = state([{ id: 1, lane: 'todo' }]);
	<main>
		<button onClick={() => (cards = [...cards, { id: 2, lane: 'todo' }])}>add</button>
		@for (const lane of lanes; key lane.key) {
			<section>
				<ol>
					@for (const card of cards.filter((each) => each.lane === lane.key); key card.id) {
						<li>{card.id}</li>
					}
				</ol>
			</section>
		}
	</main>
}
`;

const picksFamily = `import { shared, state } from '@markless/core';

export const picksState = shared(
	() => {
		const picks = state({ chosen: [] as string[] });

		return { ...picks };
	},
	{ scope: 'subtree' },
);

export function PicksRoot({ chosen = [], children }: { readonly chosen?: string[]; readonly children?: unknown }) @{
	const picks = picksState();
	picks.chosen = chosen;

	<div>{children}</div>
}

export function PicksItem({ value }: { readonly value: string }) @{
	const picks = picksState();

	<span>{picks.chosen.includes(value) ? 'on' : 'off'}</span>
}
`;

const picks = (arm: string) => `import { state } from '@markless/core';
import { PicksItem, PicksRoot } from './picks.tsrx';

function Note() @{
	<p>shown</p>
}

export function App() @{
	let shown = state(false);

	<main>
		<button onClick={() => (shown = true)}>show</button>
		<PicksRoot chosen={['one']}>
			<PicksItem value="one" />
		</PicksRoot>
		@if (shown) {
			${arm}
		}
	</main>
}
`;

const panel = (arm: string) => `import { shared, state } from '@markless/core';

const tally = shared(() => {
	const own = state({ count: 0 });
	return { ...own };
}, { scope: 'subtree' });

function TallyRoot({ children }) @{
	const own = tally();
	<div data-count={own.count}>{children}</div>
}

function TallyButton() @{
	const own = tally();
	<button onClick={() => (own.count = own.count + 1)}>{own.count}</button>
}

function Tally() @{
	<TallyRoot><TallyButton /></TallyRoot>
}

function Plain() @{
	let hits = state(0);
	<button onClick={() => hits++}>{hits}</button>
}

export function App() @{
	let open = state(false);
	<main>
		<button onClick={() => (open = !open)}>open</button>
		<Tally />
		@if (open) { <${arm} /> }
	</main>
}
`;

// The same @if in a component of its own, handed `note` by its caller.
const notedPanel = (arm: string, note: string) =>
	panel('Plain').replace('export function App()', `function Panel({ note }) @{
	let open = state(false);
	<section>
		<button onClick={() => (open = !open)}>{note}</button>
		@if (open) { <${arm} /> }
	</section>
}

export function App()`).replace('@if (open) { <Plain /> }', `<Panel note={${note}} />`);

// The same @if in a component of its own, whose caller decides it.
const passedPanel = (open: string) =>
	panel('Plain').replace('export function App()', `function Holder({ shown }) @{
	<section>@if (shown) { <Tally /> }</section>
}

export function App()`).replace('@if (open) { <Plain /> }', `<Holder shown={${open}} />`);

// A component beside a nested list with an @empty block in one row: the browser can move and drop these rows, never build one.
const unbuildable = `import { state } from '@markless/core';

function Seat({ row }) @{ <b>{row}</b> }

export function App() @{
	let seats = state([{ row: 'b', meals: ['tea'] }, { row: 'a', meals: [] }]);
	<main>
		<button onClick={() => (seats = [...seats, { row: 'c', meals: [] }])}>add</button>
		<ol>
			@for (const seat of seats; key seat.row) {
				<li><Seat row={seat.row} /><p>@for (const meal of seat.meals; key meal) { <i>{meal}</i> } @empty { <i>no meal</i> }</p><button onClick={() => (seats = seats.filter((each) => each.row !== seat.row))}>drop</button></li>
			}
		</ol>
	</main>
}
`;

// The runtime as it reads with every branch on the skip flag cut out of the source.
const withoutRowSkip = (cuts: string[]): Plugin => ({
	name: 'without-row-skip',
	enforce: 'pre',
	transform(code, id) {
		if (!id.endsWith('/resume-keyed-repeats.ts')) return;
		const spans: [number, number][] = [];
		const names = (node: unknown): boolean =>
			!!node &&
			typeof node === 'object' &&
			((node as { name?: unknown }).name === '__MARKLESS_UNBUILT_ROWS__' || Object.values(node).some(names));
		const visit = (node: unknown): void => {
			if (!node || typeof node !== 'object') return;
			const syntax = node as { type?: string; test?: unknown; start: number; end: number };
			if (syntax.type === 'IfStatement' && names(syntax.test)) spans.push([syntax.start, syntax.end]);
			else Object.values(node).forEach(visit);
		};
		visit(parseSync(id, code).program);
		for (const [start, end] of spans.reverse()) {
			cuts.push(code.slice(start, end));
			code = code.slice(0, start) + code.slice(end);
		}
		return { code, map: null };
	},
});

async function writeApp(...sources: readonly string[]): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-joined-keys-')));
	roots.push(root);
	await mkdir(join(root, 'src'), { recursive: true });
	await writeFile(
		join(root, 'index.html'),
		'<html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
	);
	await writeFile(
		join(root, 'src/main.ts'),
		`import { render } from '@markless/core';\n${sources
			.map((_, app) => `import { App as App${app} } from './root${app || ''}.tsrx';\nawait render(App${app}, { target: document.querySelector('#app')! });\n`)
			.join('')}`,
	);
	await Promise.all(sources.map((source, app) => writeFile(join(root, `src/root${app || ''}.tsrx`), source)));
	await writeFile(join(root, 'src/picks.tsrx'), picksFamily);
	return root;
}

async function build(
	source: string | readonly string[],
	{ root, plugins = [], write = false, oneBuild = false, told }: { readonly root?: string; readonly plugins?: Plugin[]; readonly write?: boolean; readonly oneBuild?: boolean; readonly told?: readonly RuntimePart[] } = {},
) {
	const folder = root ?? (await writeApp(...[source].flat()));
	let builds = 0;
	const shipped = new Map<string, string>();
	const watch: Plugin = {
		name: 'client-builds',
		enforce: 'post',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		buildStart: () => void builds++,
		generateBundle(_, bundle) {
			shipped.clear();
			for (const file of Object.values(bundle)) if (file.type === 'chunk') shipped.set(file.fileName, file.code);
		},
	};
	const builder = await createBuilder({
		configFile: false,
		root: folder,
		logLevel: 'silent',
		plugins: [...plugins, markless({ executionLog: 'never', ...Object.fromEntries((told ?? []).map((part) => [part, true])) }), watch],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write },
	});
	await (oneBuild || told ? builder.build(builder.environments.client!) : builder.buildApp());
	return {
		root: folder,
		/** What the final client build shipped, by file name. */
		shipped,
		/** How often the client was built. */
		builds,
		unaccounted: write ? await unaccountedScripts(join(folder, 'dist')) : [],
	};
}

// The browser scripts the written output holds that the final build's byte attribution does not list.
async function unaccountedScripts(outDir: string): Promise<string[]> {
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(outDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as { readonly chunks: Readonly<Record<string, unknown>> };
	const written = (await readdir(outDir, { recursive: true }))
		.map((file) => relative(outDir, join(outDir, file)).replaceAll('\\', '/'))
		.filter((file) => file.endsWith('.js'));
	expect(written).not.toEqual([]);
	return written.filter(
		(file) =>
			!((file.startsWith(MARKLESS_BUILD_PREFIX) ? file.slice(MARKLESS_BUILD_PREFIX.length) : file) in
			attribution.chunks),
	);
}

// Each app is built once, before the tests' clocks start: a busy machine needs longer for a build than for a test.
// A build that fails is reported by the tests that read it.
const builds: (() => Promise<unknown>)[] = [];
function builtOnce<T>(run: () => Promise<T>): () => Promise<T> {
	let result: Promise<T> | undefined;
	const read = () => (result ??= run());
	builds.push(read);
	return read;
}
beforeAll(async () => {
	for (const read of builds) await read().catch(() => {});
}, 240_000);

const plainApp = builtOnce(() => build(page('seat.row')));
const cuts: string[] = [];
// One folder for both builds: the names chunks export to each other come from file paths.
const plainAppWithoutRowSkip = builtOnce(async () =>
	build(page('seat.row'), { root: (await plainApp()).root, plugins: [withoutRowSkip(cuts)] }),
);
const joined = page('`${seat.row}${seat.n}`');
const seeded = picks('<PicksRoot chosen={[]}><PicksItem value="one" /></PicksRoot>');
// Each app beside a build of the same folder told up front which parts to ship, and one told none where that build is allowed.
const decidedAndTold = (source: string, parts: readonly RuntimePart[]) =>
	builtOnce(async () => {
		const decided = await build(source, { write: true });
		return { decided, told: await build(source, { root: decided.root, told: parts }) };
	});
const joinedKeysApp = decidedAndTold(joined, ['joinedRepeatKeys']);
const boardApp = decidedAndTold(board, ['nestedRowCollections']);
const seededApp = decidedAndTold(seeded, ['freshSharedSeeds']);
const attachedApp = decidedAndTold(attached, ['rowBehaviors']);
const unbuildableApp = decidedAndTold(unbuildable, ['unbuiltRows']);
const followedPanelApp = decidedAndTold(notedPanel('Tally', 'open'), ['armWidgets']);
const unbuildableUntold = builtOnce(async () => build(unbuildable, { root: (await unbuildableApp()).decided.root, told: [] }));
// A chunk a plugin adds once the runtime is already compiled: too late for the parts this build decided.
const lateChunk = (root: () => string): Plugin => {
	let added = false;
	return {
		name: 'late-chunk',
		buildStart: () => void (added = false),
		moduleParsed(module) {
			if (added || !module.id.endsWith('/resume-keyed-repeats.ts')) return;
			added = true;
			this.emitFile({ type: 'chunk', id: join(root(), 'src/late.ts') });
		},
	};
};
const lateChunkApp = builtOnce(async () => {
	const root = await writeApp(page('seat.row'));
	await writeFile(join(root, 'src/late.tsrx'), unbuildable);
	await writeFile(join(root, 'src/late.ts'), `import { render } from '@markless/core';\nimport { App } from './late.tsrx';\nrender(App, { target: document.body });\n`);
	const plugins = [lateChunk(() => root)];
	return { decided: await build([], { root, plugins }), told: await build([], { root, plugins, told: ['unbuiltRows'] }) };
});
const brokenScript = builtOnce(async () => {
	const root = await writeApp(unbuildable);
	await writeFile(join(root, 'src/picks.ts'), 'const = ;');
	await writeFile(join(root, 'src/main.ts'), `import './picks.ts';\n${await readFile(join(root, 'src/main.ts'), 'utf8')}`);
	return build([], { root }).then(() => 'built', (error: Error) => error.message);
});
const externalScript = builtOnce(async () => {
	const root = await writeApp(joined);
	await writeFile(join(root, 'src/main.ts'), `import 'https://example.test/x.js';\n${await readFile(join(root, 'src/main.ts'), 'utf8')}`);
	return { decided: await build([], { root }), told: await build([], { root, told: ['joinedRepeatKeys'] }) };
});
const warningsOfOneBuild = builtOnce(async () => {
	const warnings: string[] = [];
	const customLogger = createLogger('silent');
	customLogger.warn = (message) => void warnings.push(message);
	await viteBuild({
		configFile: false,
		root: await writeApp(unbuildable),
		customLogger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false },
	});
	return warnings;
});
// A flag any one of these apps needed would be 'true' for all of them.
const onceApps = builtOnce(() =>
	build([
		picks('<Note />'),
		notedPanel('Plain', 'open'),
		panel('Plain'),
		panel('Tally'),
		notedPanel('Tally', "'fixed'"),
		passedPanel('true'),
	]),
);
const followedPanelInOneBuild = builtOnce(() => build(notedPanel('Tally', 'open'), { oneBuild: true }));
const otherPanelsInOneBuild = builtOnce(() => build([notedPanel('Plain', 'open'), panel('Tally')], { oneBuild: true }));
const changedPropApp = builtOnce(() => build(passedPanel('open')));
const changedPropInOneBuild = builtOnce(() => build(passedPanel('open'), { oneBuild: true }));

type Pair = { readonly decided: Awaited<ReturnType<typeof build>>; readonly told: Awaited<ReturnType<typeof build>> };
const shipsWhatItWasTold = ({ decided, told }: Pair) => {
	expect(decided.shipped.size).toBeGreaterThan(0);
	expect(decided.shipped).toEqual(told.shipped);
};

test.each([
	['a @for keyed by fields joined into a string', joinedKeysApp],
	['a nested @for over an expression of its enclosing rows', boardApp],
	['an arm holding a component that seeds shared() state', seededApp],
	['attach on an element in a @for row', attachedApp],
	['a list that cannot build a new row', unbuildableApp],
	['an @if holding a component with shared() state, whose owner is handed a value it follows', followedPanelApp],
])('an app with %s builds its client once, with the runtime part for it and no other', async (_shape, app) => {
	const pair = await app();
	expect(pair.decided.builds).toBe(1);
	shipsWhatItWasTold(pair);
	expect(pair.decided.unaccounted).toEqual([]);
});

test('a runtime part changes what ships, so an app shipping it differs from one without it', async () => {
	expect((await unbuildableApp()).decided.shipped).not.toEqual((await unbuildableUntold()).shipped);
});

test('an app that needs no runtime part builds once and ships none', async () => {
	for (const app of [plainApp, onceApps]) {
		const { root, shipped, builds } = await app();
		expect(builds).toBe(1);
		expect(shipped).toEqual((await build([], { root, told: [] })).shipped);
	}
}, 60_000);

test('a chunk a plugin adds after the parts are decided builds the client again, with the part it needs', async () => {
	const pair = await lateChunkApp();
	expect(pair.decided.builds).toBe(2);
	shipsWhatItWasTold(pair);
});

test('a script with a syntax error fails the build with that error instead of waiting for the script', async () => {
	expect(await brokenScript()).toContain('picks.ts');
});

test('an import the build leaves external does not keep the runtime waiting', async () => {
	const pair = await externalScript();
	expect(pair.decided.builds).toBe(1);
	shipsWhatItWasTold(pair);
});

test('an app whose lists can all build their rows ships the same bytes as a runtime without the row skip', async () => {
	const { shipped } = await plainApp();
	const without = await plainAppWithoutRowSkip();
	expect(cuts).not.toEqual([]);
	expect(shipped.size).toBeGreaterThan(0);
	expect(shipped).toEqual(without.shipped);
});

test('an app with a list that cannot build a new row ships no development message', async () => {
	expect([...(await unbuildableApp()).decided.shipped.values()].join('\n')).not.toContain('is not on the page');
});

test('a build that cannot run its client again warns about such a list and still finishes', async () => {
	expect((await warningsOfOneBuild()).join('\n')).toContain('MARKLESS_ROW_SKIP_REBUILD_UNAVAILABLE');
});

test('a single client build refuses an @if holding a component with shared() state in a component handed a value it follows, and takes any other', async () => {
	await expect(followedPanelInOneBuild()).rejects.toThrow('MARKLESS_ARM_WIDGETS_REBUILD_UNAVAILABLE');
	expect((await otherPanelsInOneBuild()).builds).toBe(1);
});

test('an @if a prop decides builds the client again once a caller changes the prop, and a single build refuses it', async () => {
	expect((await changedPropApp()).builds).toBe(2);
	await expect(changedPropInOneBuild()).rejects.toThrow('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
});
