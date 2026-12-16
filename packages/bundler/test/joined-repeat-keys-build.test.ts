import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { build as viteBuild, createBuilder, type Plugin } from 'vite';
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

const attachRows = `import { state } from '@markless/core';

function stamp(host) {
	host.dataset.stamped = 'yes';
}

export function App() @{
	let rows = state([{ id: 'a' }]);
	<main>
		<button onClick={() => (rows = [...rows, { id: 'b' }])}>add</button>
		<ul>
			@for (const row of rows; key row.id) {
				<li attach={stamp}>{row.id}</li>
			}
		</ul>
	</main>
}
`;

const FLAGS = ['__MARKLESS_JOINED_KEYS__', '__MARKLESS_ROW_COLLECTIONS__', '__MARKLESS_ROW_BEHAVIORS__'] as const;
type Flag = (typeof FLAGS)[number];

async function app(source: string) {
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
	return root;
}

// Each client build: what it defined each flag the runtime's row branches fold on.
function watchClientBuilds(builds: Array<Record<Flag, unknown>>): Plugin {
	return {
		name: 'client-builds',
		enforce: 'post',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		options: {
			order: 'post',
			handler(options) {
				const define = (options as { transform?: { define?: Record<string, string> } }).transform?.define;
				builds.push(Object.fromEntries(FLAGS.map((flag) => [flag, define?.[flag]])) as Record<Flag, unknown>);
			},
		},
	};
}

async function buildApp(source: string, options: { readonly debugInfo?: true } = {}) {
	const root = await app(source);
	const builds: Array<Record<Flag, unknown>> = [];
	const warnings: string[] = [];
	const builder = await createBuilder({
		configFile: false,
		root,
		logLevel: 'silent',
		plugins: [markless({ executionLog: 'never' }), watchClientBuilds(builds)],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: {
			write: false,
			...(options.debugInfo && {
				rolldownOptions: {
					experimental: { attachDebugInfo: 'simple' },
					onwarn: (warning: { message: string }) => void warnings.push(warning.message),
				},
			}),
		},
	});
	// What the builder was asked to build, counted where the build driver asks it.
	const passes: string[] = [];
	const build = builder.build.bind(builder);
	builder.build = (environment) => {
		passes.push(environment.name);
		return build(environment);
	};
	await builder.buildApp();
	return { builds, passes, warnings };
}

async function build(key: string, source = page(key), flag: Flag = '__MARKLESS_JOINED_KEYS__') {
	return (await buildApp(source)).builds.map((each) => each[flag]);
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

const CONSTRUCTS = [
	{ name: 'a @for keyed by fields joined into a string', source: page('`${seat.row}${seat.n}`'), flag: '__MARKLESS_JOINED_KEYS__' },
	{ name: "a nested @for over an expression of its enclosing rows", source: board, flag: '__MARKLESS_ROW_COLLECTIONS__' },
	{ name: 'attach on an element of a @for row', source: attachRows, flag: '__MARKLESS_ROW_BEHAVIORS__' },
] as const;

for (const each of CONSTRUCTS)
	test.fails(`an app with ${each.name} builds its client once, with that runtime from the start`, async () => {
		const { builds, passes } = await buildApp(each.source);
		expect(passes.filter((name) => name === 'client')).toEqual(['client']);
		expect(builds).toEqual([
			Object.fromEntries(FLAGS.map((flag) => [flag, String(flag === each.flag)])),
		]);
	});

test('an app with none of them builds its client once, with every one of those runtimes folded away', async () => {
	const { builds, passes } = await buildApp(page('seat.row'));
	expect(passes.filter((name) => name === 'client')).toEqual(['client']);
	expect(builds).toEqual([Object.fromEntries(FLAGS.map((flag) => [flag, 'false']))]);
});

test.fails('a build warning of an app with a joined @for key is printed once', async () => {
	const { warnings } = await buildApp(page('`${seat.row}${seat.n}`'), { debugInfo: true });
	expect(warnings.filter((message) => message.includes('attachDebugInfo'))).toHaveLength(1);
});

// Vite's single-environment build() has no builder to run a second client build with.
for (const each of CONSTRUCTS)
	test.fails(`a plain build() of an app with ${each.name} builds, with that runtime`, async () => {
		const root = await app(each.source);
		const builds: Array<Record<Flag, unknown>> = [];
		await viteBuild({
			configFile: false,
			root,
			logLevel: 'silent',
			plugins: [markless({ executionLog: 'never' }), watchClientBuilds(builds)],
			resolve: { alias: marklessSourceAliases(repoRoot) },
			build: { write: false },
		});
		expect(builds.map((define) => define[each.flag])).toEqual(['true']);
	});
