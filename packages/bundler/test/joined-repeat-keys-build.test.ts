import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { createBuilder, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';
import { MARKLESS_BUILD_PREFIX, MARKLESS_BYTE_ATTRIBUTION } from '../src/build/chunking.ts';
import { marklessBuildManifestPath } from '../src/build/build-manifests.ts';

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

const picks = `import { state } from '@markless/core';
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
			<Note />
		}
	</main>
}
`;

async function build(
	key: string,
	source = page(key),
	flag = '__MARKLESS_JOINED_KEYS__',
	write = false,
) {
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
	await writeFile(join(root, 'src/picks.tsrx'), picksFamily);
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
		build: { write },
	});
	await builder.buildApp();
	return write ? { builds, unaccounted: await unaccountedScripts(join(root, 'dist')) } : builds;
}

// The browser scripts the written output holds that the final build's byte attribution does not list.
async function unaccountedScripts(outDir: string): Promise<string[]> {
	const attribution = JSON.parse(
		await readFile(marklessBuildManifestPath(outDir, MARKLESS_BYTE_ATTRIBUTION), 'utf8'),
	) as { readonly chunks: Readonly<Record<string, unknown>> };
	const written = (await readdir(outDir, { recursive: true }))
		.map((file) => relative(outDir, join(outDir, file)).replaceAll('\\', '/'))
		.filter((file) => file.endsWith('.js'));
	return written.filter(
		(file) =>
			!((file.startsWith(MARKLESS_BUILD_PREFIX) ? file.slice(MARKLESS_BUILD_PREFIX.length) : file) in
			attribution.chunks),
	);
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

test('an app with a shared() seed and a component in an arm builds its client again with the fresh seed read', async () => {
	expect(await build('', picks, '__MARKLESS_FRESH_SHARED_SEEDS__')).toEqual(['false', 'true']);
});

test('a client built twice writes only the scripts the final build lists', async () => {
	expect(await build('', picks, '__MARKLESS_FRESH_SHARED_SEEDS__', true)).toEqual({
		builds: ['false', 'true'],
		unaccounted: [],
	});
	expect(await build('`${seat.row}${seat.n}`', undefined, undefined, true)).toEqual({
		builds: ['false', 'true'],
		unaccounted: [],
	});
});

