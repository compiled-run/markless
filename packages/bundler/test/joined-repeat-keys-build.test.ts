import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { parseSync } from 'rolldown/experimental';
import { build as viteBuild, createBuilder, createLogger, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

// A client build that compiles a @for keyed by fields joined into a string, or a nested @for over an expression of
// its enclosing rows, runs once more with that runtime; an app with neither builds once, with those branches folded away.
const repoRoot = resolve(import.meta.dirname, '../../..');
const roots: string[] = [];
afterEach(async () => {
	await Promise.all(roots.splice(0).map((path) => rm(path, { force: true, recursive: true })));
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

// Two components and a handler in one row: the browser can move and drop these rows, never build one.
const unbuildable = `import { state } from '@markless/core';

function Seat({ row }) @{ <b>{row}</b> }
function Fare({ row }) @{ <i>{row}</i> }

export function App() @{
	let seats = state([{ row: 'b' }, { row: 'a' }]);
	<main>
		<button onClick={() => (seats = [...seats, { row: 'c' }])}>add</button>
		<ol>
			@for (const seat of seats; key seat.row) {
				<li><Seat row={seat.row} /><Fare row={seat.row} /><button onClick={() => (seats = seats.filter((each) => each.row !== seat.row))}>drop</button></li>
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

async function appRoot(): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-joined-keys-')));
	roots.push(root);
	return root;
}

async function build(
	key: string,
	source = page(key),
	flag = '__MARKLESS_JOINED_KEYS__',
	shipped = new Map<string, string>(),
	{ root, plugins = [] }: { readonly root?: string; readonly plugins?: Plugin[] } = {},
) {
	root ??= await appRoot();
	await mkdir(join(root, 'src'), { recursive: true });
	await writeFile(
		join(root, 'index.html'),
		'<html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
	);
	await writeFile(
		join(root, 'src/main.ts'),
		"import { render } from '@markless/core';\nimport { App } from './root.tsrx';\nawait render(App, { target: document.querySelector('#app')! });\n",
	);
	await writeFile(join(root, 'src/root.tsrx'), source);
	// What each client build defined the flag the key-joining branches fold on.
	const builds: unknown[] = [];
	const watch: Plugin = {
		name: 'client-builds',
		enforce: 'post',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		options: {
			order: 'post',
			handler(options) {
				builds.push(
					(options as { transform?: { define?: Record<string, string> } }).transform?.define
						?.[flag],
				);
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
		build: { write: false },
	});
	await builder.buildApp();
	return builds;
}

test('an app whose @for keys are paths on the item builds its client once, without the key-joining runtime', async () => {
	expect(await build('seat.row')).toEqual(['false']);
});

test('an app with a @for keyed by fields joined into a string builds its client again with the key-joining runtime', async () => {
	expect(await build('`${seat.row}${seat.n}`')).toEqual(['false', 'true']);
});

test('an app with no nested @for over an expression builds its client once, without that runtime', async () => {
	expect(await build('seat.row', page('seat.row'), '__MARKLESS_ROW_COLLECTIONS__')).toEqual(['false']);
});

test('an app with a nested @for over an expression of its enclosing rows builds its client again with that runtime', async () => {
	expect(await build('', board, '__MARKLESS_ROW_COLLECTIONS__')).toEqual(['false', 'true']);
});

test('an app whose lists can all build their rows ships the same bytes as a runtime without the row skip', async () => {
	const shipped = new Map<string, string>(),
		without = new Map<string, string>(),
		cuts: string[] = [];
	// One folder for both builds: the names chunks export to each other come from file paths.
	const root = await appRoot();
	expect(await build('seat.row', undefined, '__MARKLESS_UNBUILT_ROWS__', shipped, { root })).toEqual(['false']);
	await build('seat.row', undefined, undefined, without, { root, plugins: [withoutRowSkip(cuts)] });
	expect(cuts).not.toEqual([]);
	expect(shipped).toEqual(without);
});

test('an app with a list that cannot build a new row builds its client again with the row skip, and no development message', async () => {
	const shipped = new Map<string, string>();
	expect(await build('', unbuildable, '__MARKLESS_UNBUILT_ROWS__', shipped)).toEqual(['false', 'true']);
	expect([...shipped.values()].join('\n')).not.toContain('is not on the page');
});

test('a build that cannot run its client again warns about such a list and still finishes', async () => {
	const root = await appRoot();
	await build('', unbuildable, undefined, undefined, { root });
	const warnings: string[] = [];
	const customLogger = createLogger('silent');
	customLogger.warn = (message) => void warnings.push(message);
	await viteBuild({
		configFile: false,
		root,
		customLogger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false },
	});
	expect(warnings.join('\n')).toContain('MARKLESS_ROW_SKIP_REBUILD_UNAVAILABLE');
});
