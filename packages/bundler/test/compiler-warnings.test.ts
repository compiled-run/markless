import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { createBuilder, createLogger, createServer, type Logger } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

const repoRoot = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
afterEach(async () => {
	await Promise.all(
		cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })),
	);
});

const ROOT_SOURCE = `import { state } from '@markless/core';

export function App() @{
	let rows = state(['a', 'b']);
	let other = state(['c']);
	<main>
		<ul>
			@for (const row of rows; index i; key i) {
				<li>{row}</li>
			}
		</ul>
		<ol>
			// markless-allow MARKLESS_REPEAT_KEY_IS_INDEX: the rows are positions on a fixed grid
			@for (const cell of other; index j; key j) {
				<li>{cell}</li>
			}
		</ol>
		<button onClick={() => rows.push('z')}>add</button>
	</main>
}
`;

async function createFixture() {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-compiler-warnings-')));
	cleanupRoots.push(root);
	await mkdir(join(root, 'src'), { recursive: true });
	await writeFile(
		join(root, 'index.html'),
		'<html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
	);
	await writeFile(
		join(root, 'src/main.ts'),
		"import { render } from '@markless/core';\nimport { App } from './root.tsrx';\nawait render(App, { target: document.querySelector('#app')! });\n",
	);
	await writeFile(join(root, 'src/root.tsrx'), ROOT_SOURCE);
	return root;
}

function capturingLogger(): { logger: Logger; warnings: string[] } {
	const warnings: string[] = [];
	const logger = createLogger('silent');
	logger.warn = (message) => void warnings.push(message);
	logger.warnOnce = (message) => void warnings.push(message);
	return { logger, warnings };
}

const keyedByIndex = (warnings: ReadonlyArray<string>) =>
	warnings.filter((message) => message.includes('MARKLESS_REPEAT_KEY_IS_INDEX'));

test('a production build prints each compiler warning once, at its file and line', async () => {
	const root = await createFixture();
	const { logger, warnings } = capturingLogger();
	const builder = await createBuilder({
		configFile: false,
		root,
		customLogger: logger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false },
	});
	await builder.buildApp();

	const printed = keyedByIndex(warnings);
	expect(printed).toHaveLength(1);
	expect(printed[0]).toContain('MARKLESS_REPEAT_KEY_IS_INDEX src/root.tsrx:8:');
	expect(printed[0]).toContain('key i identifies each row of rows by its position');
	expect(printed[0]).toContain('https://markless.dev/errors/MARKLESS_REPEAT_KEY_IS_INDEX');
});

// A server build that evaluates the app's config again makes a second markless() in the same build.
test('a build whose config is evaluated twice still prints each warning once', async () => {
	const root = await createFixture();
	const { logger, warnings } = capturingLogger();
	for (let pass = 0; pass < 2; pass++) {
		const builder = await createBuilder({
			configFile: false,
			root,
			customLogger: logger,
			plugins: [markless({ executionLog: 'never' })],
			resolve: { alias: marklessSourceAliases(repoRoot) },
			build: { write: false },
		});
		await builder.buildApp();
	}
	expect(keyedByIndex(warnings)).toHaveLength(1);
});

test('the dev server prints a warning once across environments, and again after each edit, even one back from a warning-free source', async () => {
	const root = await createFixture();
	const { logger, warnings } = capturingLogger();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger,
		environments: {
			ssr: {
				consumer: 'server',
				build: { rolldownOptions: { input: { prerender: join(root, 'src/root.tsrx') } } },
			},
		},
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false },
	});
	try {
		for (const environment of [server.environments.client, server.environments.ssr])
			await environment.transformRequest('/src/root.tsrx');
		expect(keyedByIndex(warnings)).toHaveLength(1);
		expect(keyedByIndex(warnings)[0]).toContain('src/root.tsrx:8:');

		await writeFile(join(root, 'src/root.tsrx'), ROOT_SOURCE.replace("['a', 'b']", "['a']"));
		server.environments.client.moduleGraph.invalidateAll();
		await server.environments.client.transformRequest('/src/root.tsrx');
		expect(keyedByIndex(warnings)).toHaveLength(2);

		await writeFile(join(root, 'src/root.tsrx'), ROOT_SOURCE.replace('index i; key i', 'key row'));
		server.environments.client.moduleGraph.invalidateAll();
		await server.environments.client.transformRequest('/src/root.tsrx');
		expect(keyedByIndex(warnings)).toHaveLength(2);

		await writeFile(join(root, 'src/root.tsrx'), ROOT_SOURCE.replace("['a', 'b']", "['a']"));
		server.environments.client.moduleGraph.invalidateAll();
		await server.environments.client.transformRequest('/src/root.tsrx');
		expect(keyedByIndex(warnings)).toHaveLength(3);
	} finally {
		await server.close();
	}
});

// The build follows `open` to every caller and ships a flip only for one that can change it; a dev server, which has not seen every caller, always does.
const PROP_DECIDED_SOURCE = `import { state } from '@markless/core';

function Counter() @{
	let count = state(0);
	<button type="button" onClick={() => count++}>{count}</button>
}

function Panel({ open }) @{
	<section>
		@if (open) {
			<Counter />
		}
	</section>
}

export function App() @{
	<main>
		<Panel open={true} />
	</main>
}
`;

const propDecided = (warnings: ReadonlyArray<string>) =>
	warnings.flatMap((message) => /MARKLESS_BRANCH_ARM_[A-Z_]+/.exec(message)?.[0] ?? []);

test('a build prints no warning about an @if no caller changes, and the dev server says it renders in the browser', async () => {
	const root = await createFixture();
	await writeFile(join(root, 'src/root.tsrx'), PROP_DECIDED_SOURCE);
	const built = capturingLogger();
	const builder = await createBuilder({
		configFile: false,
		root,
		customLogger: built.logger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: { write: false },
	});
	await builder.buildApp();
	expect(propDecided(built.warnings)).toEqual([]);

	const served = capturingLogger();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: served.logger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false },
	});
	try {
		await server.environments.client.transformRequest('/src/root.tsrx');
		expect([...new Set(propDecided(served.warnings))]).toEqual(['MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER']);
	} finally {
		await server.close();
	}
});

const BASKET_SOURCE = `import { shared, state } from '@markless/core';

export const basket = shared(() => {
	const chosen = state({ inks: [] as string[] });
	return chosen;
});
`;

const SHELF_SOURCE = `import { basket } from './basket.tsrx';

const titleNow = () => (typeof document === 'undefined' ? '' : document.title);

export function Shelf() @{
	<main>
		<button type="button" onClick={() => (basket.inks = [...basket.inks, 'red'])}>{basket.inks.length}</button>
		<button type="button" onClick={() => (document.title = 'red')}>pick</button>
		<p>{titleNow()}</p>
	</main>
}
`;

const unresolvedWrites = (warnings: ReadonlyArray<string>) =>
	warnings.filter((message) => message.includes('MARKLESS_STATE_UNRESOLVED_WRITE'));

// A route request compiles its page before the page's imports are linked, so it reports none of that compile's warnings.
test('a route request prints no warning about a write its unlinked compile could not resolve', async () => {
	const root = await createFixture();
	await writeFile(join(root, 'src/basket.tsrx'), BASKET_SOURCE);
	await writeFile(join(root, 'src/shelf.tsrx'), SHELF_SOURCE);
	const { logger, warnings } = capturingLogger();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false },
	});
	try {
		await server.environments.client.transformRequest('/src/shelf.tsrx?markless-route');
		expect(unresolvedWrites(warnings)).toEqual([]);

		await server.environments.client.transformRequest('/src/shelf.tsrx');
		expect(unresolvedWrites(warnings)).toHaveLength(1);
		expect(unresolvedWrites(warnings)[0]).toContain('"document.title"');
	} finally {
		await server.close();
	}
});

// The router renders a page anew instead of changing its props, so a page reading into them is not stale.
const PAGE_SOURCE = (name: string) => `export default function ${name}({ params, url }) @{
	<main>
		<a href={((id) => '/jobs/' + id + '/edit?')(params.id) + url.searchParams}>Edit</a>
		<p>{((id) => id.toUpperCase())(params.id)}</p>
	</main>
}
`;

const staleRead = (warnings: ReadonlyArray<string>) =>
	warnings.filter((message) => message.includes('MARKLESS_TEMPLATE_EXPRESSION_STATIC'));

test('the dev server prints no stale-read warning for a page reading its own props, and still does for a component', async () => {
	const root = await createFixture();
	await mkdir(join(root, 'src/pages'), { recursive: true });
	await writeFile(join(root, 'src/pages/job.tsrx'), PAGE_SOURCE('Job'));
	await writeFile(join(root, 'src/job-card.tsrx'), PAGE_SOURCE('JobCard'));
	const { logger, warnings } = capturingLogger();
	const plugins = [markless({ executionLog: 'never' })].flat();
	const api = plugins.find((plugin) => 'api' in plugin && plugin.api?.declareRouteModules) as
		| { api: { declareRouteModules(isRoute: (moduleId: string) => boolean): void } }
		| undefined;
	api!.api.declareRouteModules((moduleId) => moduleId.startsWith('src/pages/'));
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger,
		plugins,
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false },
	});
	try {
		await server.environments.client.transformRequest('/src/pages/job.tsrx');
		expect(staleRead(warnings)).toEqual([]);
		await server.environments.client.transformRequest('/src/job-card.tsrx');
		expect(staleRead(warnings)).toHaveLength(2);
		expect(staleRead(warnings).every((message) => message.includes('src/job-card.tsrx'))).toBe(true);
	} finally {
		await server.close();
	}
});

const PAGE_CALLING_GLOBALS = (name: string) => `export default function ${name}({ params }) @{
	<main>
		<a href={((id) => '/jobs/' + encodeURIComponent(id))(params.id) + '?page=' + (Number(params.page) + 1)}>Next</a>
		<p>{((id) => String(id).trim())(params.id)}</p>
	</main>
}
`;

const routePlugins = () => {
	const plugins = [markless({ executionLog: 'never' })].flat();
	const api = plugins.find((plugin) => 'api' in plugin && plugin.api?.declareRouteModules) as
		| { api: { declareRouteModules(isRoute: (moduleId: string) => boolean): void } }
		| undefined;
	api!.api.declareRouteModules((moduleId) => moduleId.startsWith('src/pages/'));
	return plugins;
};

test('a page calling a global on its own props gets no stale-read warning from the dev server or a build, and a component still does', async () => {
	const root = await createFixture();
	await mkdir(join(root, 'src/pages'), { recursive: true });
	await writeFile(join(root, 'src/pages/next.tsrx'), PAGE_CALLING_GLOBALS('Next'));
	await writeFile(join(root, 'src/pager.tsrx'), PAGE_CALLING_GLOBALS('Pager'));

	const served = capturingLogger();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: served.logger,
		plugins: routePlugins(),
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false },
	});
	try {
		await server.environments.client.transformRequest('/src/pages/next.tsrx');
		await server.environments.client.transformRequest('/src/pager.tsrx');
	} finally {
		await server.close();
	}
	expect(staleRead(served.warnings)).toHaveLength(2);
	expect(staleRead(served.warnings).every((message) => message.includes('src/pager.tsrx'))).toBe(true);

	const built = capturingLogger();
	const builder = await createBuilder({
		configFile: false,
		root,
		customLogger: built.logger,
		plugins: routePlugins(),
		resolve: { alias: marklessSourceAliases(repoRoot) },
		build: {
			write: false,
			rolldownOptions: {
				input: { next: join(root, 'src/pages/next.tsrx'), pager: join(root, 'src/pager.tsrx') },
			},
		},
	});
	await builder.buildApp();
	expect(staleRead(built.warnings)).toHaveLength(2);
	expect(staleRead(built.warnings).every((message) => message.includes('src/pager.tsrx'))).toBe(true);
});
