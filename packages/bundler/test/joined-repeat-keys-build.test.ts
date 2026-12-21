import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { createBuilder, type Plugin } from 'vite';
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

async function build(key: string, source = page(key), flag = '__MARKLESS_JOINED_KEYS__', oneBuild = false) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-joined-keys-')));
	roots.push(root);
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
	};
	const builder = await createBuilder({
		configFile: false,
		root,
		logLevel: 'silent',
		plugins: [markless({ executionLog: 'never' }), watch],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false },
	});
	await (oneBuild ? builder.build(builder.environments.client!) : builder.buildApp());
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

test('an app whose @if holds a component with no shared() state builds its client once, even beside one that has some', async () => {
	expect(await build('', panel('Plain'), '__MARKLESS_ARM_WIDGETS__')).toEqual(['false']);
});

test('an app whose @if holds a component with shared() state builds its client again with that state kept per instance', async () => {
	expect(await build('', panel('Tally'), '__MARKLESS_ARM_WIDGETS__')).toEqual(['false', 'true']);
});

test('a single client build refuses an @if holding a component with shared() state, and takes any other', async () => {
	const flag = '__MARKLESS_ARM_WIDGETS__';
	await expect(build('', panel('Tally'), flag, true)).rejects.toThrow('MARKLESS_ARM_WIDGETS_REBUILD_UNAVAILABLE');
	expect(await build('', panel('Plain'), flag, true)).toEqual(['false']);
});
