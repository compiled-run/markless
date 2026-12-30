import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { parseSync } from 'rolldown/utils';
import { afterAll, beforeAll, expect } from 'vitest';
import { createBuilder, type Plugin } from 'vite';
import { marklessBuildManifestPath } from '../../src/build/build-manifests.ts';
import { MARKLESS_BUILD_PREFIX, MARKLESS_BYTE_ATTRIBUTION } from '../../src/build/chunking.ts';
import type { RuntimePart } from '../../src/build/runtime-parts.ts';
import { markless } from '../../src/vite/index.ts';
import { marklessSourceAliases } from '../helpers.ts';

// Small apps that each need one of the runtime's optional parts, or none, and the build that shows what they ship.
// Their builds are spread over test files: a process keeps the memory of every build it ran.
export const repoRoot = resolve(import.meta.dirname, '../../../..');
const roots: string[] = [];
afterAll(async () => {
	await Promise.all(roots.map((path) => rm(path, { force: true, recursive: true })));
});

export const attached = `import { state } from '@markless/core';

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

export const cancelling = `import { state } from '@markless/core';

export function App() @{
	let open = state(false);
	<main>
		<button onClick={() => (open = true)}>open</button>
		@if (open) { <form action="/seat" onSubmit={(event) => event.preventDefault()}><button>take</button></form> }
	</main>
}
`;

export const closedLists = `import { state } from '@markless/core';

function Note() @{
	let read = state(false);
	<button onClick={() => (read = true)}>{read ? 'read' : 'new'}</button>
}

function Order({ id }: { readonly id: string }) @{
	let sizes = state<readonly string[]>([]);
	<section>
		<button onClick={() => (sizes = ['small'])}>{id}</button>
		@if (sizes.length > 0) {
			<div>
				<Note />
				<ul>@for (const size of sizes; key size) { <li>{size}</li> }</ul>
			</div>
		}
	</section>
}

export function App() @{
	let orders = state(['fig']);
	<main>
		@for (const id of orders; key id) {
			<Order id={id} />
		}
		<button onClick={() => (orders = [...orders, 'pear'])}>add</button>
	</main>
}
`;

const press = `import type { PropsOf } from '@markless/core';

export function Press({ children, ...rest }: PropsOf<'button'>) @{
	<button {...rest}>{children}</button>
}
`;

export const lateRest = `import { state } from '@markless/core';
import type { PropsOf } from '@markless/core';
import { Press } from './press.tsui';

function Fold({ ...rest }: PropsOf<'button'>) @{
	let open = state(false);
	<section>
		<button onClick={() => (open = !open)}>more</button>
		@if (open) { <Press {...rest}>send</Press> }
	</section>
}

export function App() @{
	let sent = state(0);
	<main><Fold title="send" onClick={() => (sent += 1)} /><output>{sent}</output></main>
}
`;

export const mixedRows = `import { state } from '@markless/core';

export function App() @{
	let tasks = state([{ id: 1, some: false }]);
	<main>
		<button onClick={() => (tasks[0].some = true)}>some</button>
		<ul>@for (const task of tasks; key task.id) { <li><input type="checkbox" indeterminate={task.some} /></li> }</ul>
	</main>
}
`;

export const page = (key: string) => `import { state } from '@markless/core';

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

export const board = `import { state } from '@markless/core';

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

export const pickedRow = `import { state } from '@markless/core';

function Seat({ on }: { on: boolean }) @{
	<li>{on ? 'taken' : 'free'}</li>
}

export function App() @{
	let seats = state([{ id: 1 }, { id: 2 }]);
	let picked = state(1);
	<main>
		<button onClick={() => (picked = 2)}>pick</button>
		<ol>
			@for (const seat of seats; key seat.id) {
				<Seat on={picked === seat.id} />
			}
		</ol>
	</main>
}
`;

export const relayedCallback = `import { state } from '@markless/core';

function Note({ onPick }: { onPick?: () => void }) @{
	<p>
		@if (onPick) { <button onClick={() => onPick?.()}>pick</button> } @else { <i>none</i> }
	</p>
}

function Notes({ ...rest }: { onPick?: () => void }) @{
	<section><Note {...rest} /></section>
}

export function App() @{
	let picked = state(0);
	<main><Notes onPick={() => (picked += 1)} /><Notes /><output>{picked}</output></main>
}
`;

export const heldRows = `import { element, state } from '@markless/core';

export function App() @{
	let open = state(true);
	let tags = state(['x', 'y']);
	let count = state(0);
	const rows = element<HTMLElement[]>();
	<main>
		@if (open) { <ul>@for (const tag of tags; key tag) { <li el={rows}>{tag}</li> }</ul> }
		<button onClick={() => (count = rows.length)}>count</button>
		<button onClick={() => (open = !open)}>{count}</button>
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

export const picks = (arm: string) => `import { state } from '@markless/core';
import { PicksItem, PicksRoot } from './picks.tsui';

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

export const panel = (arm: string) => `import { shared, state } from '@markless/core';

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
export const notedPanel = (arm: string, note: string) =>
	panel('Plain').replace('export function App()', `function Panel({ note }) @{
	let open = state(false);
	<section>
		<button onClick={() => (open = !open)}>{note}</button>
		@if (open) { <${arm} /> }
	</section>
}

export function App()`).replace('@if (open) { <Plain /> }', `<Panel note={${note}} />`);

// The same @if in a component of its own, whose caller decides it.
export const passedPanel = (open: string) =>
	panel('Plain').replace('export function App()', `function Holder({ shown }) @{
	<section>@if (shown) { <Tally /> }</section>
}

export function App()`).replace('@if (open) { <Plain /> }', `<Holder shown={${open}} />`);

// A component beside a nested list with an @empty block in one row: the browser can move and drop these rows, never build one.
export const unbuildable = `import { state } from '@markless/core';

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
export const withoutRowSkip = (cuts: string[]): Plugin => ({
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

export async function writeApp(...sources: readonly string[]): Promise<string> {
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
			.map((_, app) => `import { App as App${app} } from './root${app || ''}.tsui';\nawait render(App${app}, { target: document.querySelector('#app')! });\n`)
			.join('')}`,
	);
	await Promise.all(sources.map((source, app) => writeFile(join(root, `src/root${app || ''}.tsui`), source)));
	await writeFile(join(root, 'src/picks.tsui'), picksFamily);
	await writeFile(join(root, 'src/press.tsui'), press);
	return root;
}

export async function build(
	source: string | readonly string[],
	{ root, plugins = [], after = [], write = false, oneBuild = false, told }: { readonly root?: string; readonly plugins?: Plugin[]; readonly after?: Plugin[]; readonly write?: boolean; readonly oneBuild?: boolean; readonly told?: readonly RuntimePart[] } = {},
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
		plugins: [...plugins, markless({ executionLog: 'never', ...Object.fromEntries((told ?? []).map((part) => [part, true])) }), ...after, watch],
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
export function builtOnce<T>(run: () => Promise<T>): () => Promise<T> {
	let result: Promise<T> | undefined;
	const read = () => (result ??= run());
	builds.push(read);
	return read;
}
beforeAll(async () => {
	for (const read of builds) await read().catch(() => {});
}, 240_000);

type Pair = { readonly decided: Awaited<ReturnType<typeof build>>; readonly told: Awaited<ReturnType<typeof build>> };
export const shipsWhatItWasTold = ({ decided, told }: Pair) => {
	expect(decided.shipped.size).toBeGreaterThan(0);
	expect(decided.shipped).toEqual(told.shipped);
};
