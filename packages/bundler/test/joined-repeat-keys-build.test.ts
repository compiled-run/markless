import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { parseSync } from 'rolldown/experimental';
import { build as viteBuild, createBuilder, createLogger, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';
import { MARKLESS_BUILD_PREFIX, MARKLESS_BYTE_ATTRIBUTION } from '../src/build/chunking.ts';
import { marklessBuildManifestPath } from '../src/build/build-manifests.ts';

// A client build that compiles a @for keyed by fields joined into a string, or a nested @for over an expression of
// its enclosing rows, runs once more with that runtime; an app with neither builds once, with those branches folded away.
const repoRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
afterAll(async () => {
	await Promise.all(roots.map((path) => rm(path, { force: true, recursive: true })));
});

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

type Flag =
	| '__MARKLESS_JOINED_KEYS__'
	| '__MARKLESS_ROW_COLLECTIONS__'
	| '__MARKLESS_FRESH_SHARED_SEEDS__'
	| '__MARKLESS_UNBUILT_ROWS__'
	| '__MARKLESS_ARM_WIDGETS__';

async function build(
	source: string | readonly string[],
	{ root, plugins = [], write = false, oneBuild = false }: { readonly root?: string; readonly plugins?: Plugin[]; readonly write?: boolean; readonly oneBuild?: boolean } = {},
) {
	root ??= await writeApp(...[source].flat());
	const defines: (Record<string, string> | undefined)[] = [];
	const shipped = new Map<string, string>();
	const watch: Plugin = {
		name: 'client-builds',
		enforce: 'post',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		options: {
			order: 'post',
			handler(options) {
				defines.push((options as { transform?: { define?: Record<string, string> } }).transform?.define);
			},
		},
		generateBundle(_, bundle) {
			shipped.clear();
			for (const file of Object.values(bundle)) if (file.type === 'chunk') shipped.set(file.fileName, file.code);
		},
	};
	const builder = await createBuilder({
		configFile: false,
		root,
		logLevel: 'silent',
		plugins: [...plugins, markless({ executionLog: 'never' }), watch],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write },
	});
	await (oneBuild ? builder.build(builder.environments.client!) : builder.buildApp());
	return {
		root,
		/** What the final client build shipped, by file name. */
		shipped,
		/** What each client build defined the flag a runtime's branches fold on. */
		defined: (flag: Flag) => defines.map((define) => define?.[flag]),
		unaccounted: write ? await unaccountedScripts(join(root, 'dist')) : [],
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
const joinedKeysApp = builtOnce(() => build(page('`${seat.row}${seat.n}`'), { write: true }));
const boardApp = builtOnce(() => build(board));
const seededApp = builtOnce(() => build(picks('<PicksRoot chosen={[]}><PicksItem value="one" /></PicksRoot>'), { write: true }));
const unbuildableApp = builtOnce(() => build(unbuildable));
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
const followedPanelApp = builtOnce(() => build(notedPanel('Tally', 'open')));
const followedPanelInOneBuild = builtOnce(() => build(notedPanel('Tally', 'open'), { oneBuild: true }));
const otherPanelsInOneBuild = builtOnce(() => build([notedPanel('Plain', 'open'), panel('Tally')], { oneBuild: true }));
const changedPropApp = builtOnce(() => build(passedPanel('open')));
const changedPropInOneBuild = builtOnce(() => build(passedPanel('open'), { oneBuild: true }));

test('an app whose @for keys are paths on the item builds its client once, without the key-joining runtime', async () => {
	expect((await plainApp()).defined('__MARKLESS_JOINED_KEYS__')).toEqual(['false']);
});

test('an app with a @for keyed by fields joined into a string builds its client again with the key-joining runtime', async () => {
	expect((await joinedKeysApp()).defined('__MARKLESS_JOINED_KEYS__')).toEqual(['false', 'true']);
});

test('an app with no nested @for over an expression builds its client once, without that runtime', async () => {
	expect((await plainApp()).defined('__MARKLESS_ROW_COLLECTIONS__')).toEqual(['false']);
});

test('an app with a nested @for over an expression of its enclosing rows builds its client again with that runtime', async () => {
	expect((await boardApp()).defined('__MARKLESS_ROW_COLLECTIONS__')).toEqual(['false', 'true']);
});

test('an app whose arm holds a component that seeds shared() state builds its client again with the fresh seed read', async () => {
	expect((await seededApp()).defined('__MARKLESS_FRESH_SHARED_SEEDS__')).toEqual(['false', 'true']);
});

test('an app with a shared() seed beside an arm holding another component builds its client once', async () => {
	expect((await onceApps()).defined('__MARKLESS_FRESH_SHARED_SEEDS__')).toEqual(['false']);
});

test('a client built twice writes only the scripts the final build lists', async () => {
	expect((await seededApp()).unaccounted).toEqual([]);
	expect((await joinedKeysApp()).unaccounted).toEqual([]);
});

test('an app whose lists can all build their rows ships the same bytes as a runtime without the row skip', async () => {
	const { shipped, defined } = await plainApp();
	expect(defined('__MARKLESS_UNBUILT_ROWS__')).toEqual(['false']);
	const without = await plainAppWithoutRowSkip();
	expect(cuts).not.toEqual([]);
	expect(shipped.size).toBeGreaterThan(0);
	expect(shipped).toEqual(without.shipped);
});

test('an app with a list that cannot build a new row builds its client again with the row skip, and no development message', async () => {
	const { shipped, defined } = await unbuildableApp();
	expect(defined('__MARKLESS_UNBUILT_ROWS__')).toEqual(['false', 'true']);
	expect([...shipped.values()].join('\n')).not.toContain('is not on the page');
});

test('a build that cannot run its client again warns about such a list and still finishes', async () => {
	expect((await warningsOfOneBuild()).join('\n')).toContain('MARKLESS_ROW_SKIP_REBUILD_UNAVAILABLE');
});

test('an app whose @if holds a component with no shared() state builds its client once, even beside one that has some', async () => {
	expect((await onceApps()).defined('__MARKLESS_ARM_WIDGETS__')).toEqual(['false']);
});

test('an app whose @if holds a component with shared() state, in a component whose caller hands it a value it follows, builds its client again with that state kept per instance', async () => {
	expect((await followedPanelApp()).defined('__MARKLESS_ARM_WIDGETS__')).toEqual(['false', 'true']);
});

test('an app whose @if holds a component with shared() state builds its client once when no caller hands its owner such a value', async () => {
	expect((await onceApps()).defined('__MARKLESS_ARM_WIDGETS__')).toEqual(['false']);
});

test('a single client build refuses such an @if, and takes any other', async () => {
	await expect(followedPanelInOneBuild()).rejects.toThrow('MARKLESS_ARM_WIDGETS_REBUILD_UNAVAILABLE');
	expect((await otherPanelsInOneBuild()).defined('__MARKLESS_ARM_WIDGETS__')).toEqual(['false']);
});

test('an @if a prop decides does the same once a caller changes the prop, and builds once when none does', async () => {
	const flag = '__MARKLESS_ARM_WIDGETS__';
	expect((await changedPropApp()).defined(flag)).toEqual(['false', 'true']);
	expect((await onceApps()).defined(flag)).toEqual(['false']);
	await expect(changedPropInOneBuild()).rejects.toThrow('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
});
