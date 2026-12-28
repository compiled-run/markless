import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import { createBuilder, createLogger, createServer, type Logger } from 'vite';
import { markless } from '../src/vite/index.ts';
import { formatCompilerWarnings } from '../src/compiler-warnings.ts';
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
		"import { render } from '@markless/core';\nimport { App } from './root.tsui';\nawait render(App, { target: document.querySelector('#app')! });\n",
	);
	await writeFile(join(root, 'src/root.tsui'), ROOT_SOURCE);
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

describe('a production build', () => {
	const { logger, warnings } = capturingLogger();

	// The first build loads the compiler too.
	beforeAll(async () => {
		const root = await createFixture();
		const builder = await createBuilder({
			configFile: false,
			root,
			customLogger: logger,
			plugins: [markless({ executionLog: 'never' })],
			resolve: { alias: marklessSourceAliases(repoRoot) },
			build: { write: false },
		});
		await builder.buildApp();
	}, 60_000);

	test('prints each compiler warning once, at its file and line', () => {
		const printed = keyedByIndex(warnings);
		expect(printed).toHaveLength(1);
		expect(printed[0]).toContain('MARKLESS_REPEAT_KEY_IS_INDEX src/root.tsui:8:');
		expect(printed[0]).toContain('key i identifies each row of rows by its position');
		expect(printed[0]).toContain('https://markless.dev/errors/MARKLESS_REPEAT_KEY_IS_INDEX');
	});
});

const FIELDS_SOURCE = `import { state } from '@markless/core';

export function Fields() @{
	let names = state(['a']);
	let ages = state([1]);
	<section>
		@for (const name of names; index i; key i) {
			<p>{name}</p>
		}
		@for (const age of ages; index i; key i) {
			<p>{age}</p>
		}
		<button onClick={() => { names.push('z'); ages.push(2); }}>add</button>
	</section>
}
`;

const withFields = (source: string) =>
	source
		.replace("'@markless/core';\n", "'@markless/core';\nimport { Fields } from './fields.tsui';\n")
		.replace('<main>', '<main>\n\t\t<Fields />');

test('a production build prints one warning for a kind, with every place it was found under it', async () => {
	const root = await createFixture();
	await writeFile(join(root, 'src/fields.tsui'), FIELDS_SOURCE);
	await writeFile(join(root, 'src/root.tsui'), withFields(ROOT_SOURCE));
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
	expect(printed[0]).toContain('MARKLESS_REPEAT_KEY_IS_INDEX: Keying by index makes row identity follow the position (3 places)');
	for (const place of ['src/fields.tsui:7:3', 'src/fields.tsui:10:3', 'src/root.tsui:10:4'])
		expect(printed[0]!.split(place), place).toHaveLength(2);
	expect(printed[0]!.split('https://markless.dev/errors/')).toHaveLength(2);
});

test('a kind whose title names what each place holds says it beside the place', () => {
	const warning = (place: string, shown: string) => ({
		code: 'MARKLESS_EXAMPLE',
		title: `This @if renders ${shown}`,
		message: `${shown} starts fresh`,
		why: 'Running a component makes a new one.',
		suggestion: `Hide ${shown} instead.`,
		docsUrl: 'https://markless.dev/errors/MARKLESS_EXAMPLE',
		place,
	});
	expect(formatCompilerWarnings([warning('a.tsui:1:1', '<Lamp>'), warning('b.tsui:2:2', '<Rug>')])).toEqual([
		[
			'MARKLESS_EXAMPLE (2 places)',
			'a.tsui:1:1 This @if renders <Lamp>',
			'b.tsui:2:2 This @if renders <Rug>',
			'Running a component makes a new one.',
			'https://markless.dev/errors/MARKLESS_EXAMPLE',
		].join('\n  '),
	]);
	expect(formatCompilerWarnings([warning('a.tsui:1:1', '<Lamp>')])).toEqual([
		[
			'MARKLESS_EXAMPLE a.tsui:1:1: <Lamp> starts fresh',
			'Hide <Lamp> instead.',
			'https://markless.dev/errors/MARKLESS_EXAMPLE',
		].join('\n  '),
	]);
});

test('the dev server prints one warning for a kind in a file, with its places', async () => {
	const root = await createFixture();
	await writeFile(join(root, 'src/fields.tsui'), FIELDS_SOURCE);
	const { logger, warnings } = capturingLogger();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false, watch: null },
	});
	try {
		await server.environments.client.transformRequest('/src/fields.tsui');
	} finally {
		await server.close();
	}
	const printed = keyedByIndex(warnings);
	expect(printed).toHaveLength(1);
	expect(printed[0]).toContain('src/fields.tsui:7:3');
	expect(printed[0]).toContain('src/fields.tsui:10:3');
});

describe('a build that fails', () => {
	const { logger, warnings } = capturingLogger();
	let failure: unknown;

	// Builds a whole app.
	beforeAll(async () => {
		const root = await createFixture();
		const stop = {
			name: 'stop',
			moduleParsed({ id }: { id: string }) {
				if (id.endsWith('/src/root.tsui')) throw new Error('stopped on purpose');
			},
		};
		const builder = await createBuilder({
			configFile: false,
			root,
			customLogger: logger,
			plugins: [markless({ executionLog: 'never' }), stop],
			resolve: { alias: marklessSourceAliases(repoRoot) },
			build: { write: false },
		});
		failure = await builder.buildApp().then(
			() => undefined,
			(error: unknown) => error,
		);
	}, 60_000);

	test('still prints the warnings found before it', () => {
		expect(String(failure)).toContain('stopped on purpose');
		expect(keyedByIndex(warnings)).toHaveLength(1);
	});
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
				build: { rolldownOptions: { input: { prerender: join(root, 'src/root.tsui') } } },
			},
		},
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false, watch: null },
	});
	try {
		for (const environment of [server.environments.client, server.environments.ssr])
			await environment.transformRequest('/src/root.tsui');
		expect(keyedByIndex(warnings)).toHaveLength(1);
		expect(keyedByIndex(warnings)[0]).toContain('src/root.tsui:8:');

		await writeFile(join(root, 'src/root.tsui'), ROOT_SOURCE.replace("['a', 'b']", "['a']"));
		server.environments.client.moduleGraph.invalidateAll();
		await server.environments.client.transformRequest('/src/root.tsui');
		expect(keyedByIndex(warnings)).toHaveLength(2);

		await writeFile(join(root, 'src/root.tsui'), ROOT_SOURCE.replace('index i; key i', 'key row'));
		server.environments.client.moduleGraph.invalidateAll();
		await server.environments.client.transformRequest('/src/root.tsui');
		expect(keyedByIndex(warnings)).toHaveLength(2);

		await writeFile(join(root, 'src/root.tsui'), ROOT_SOURCE.replace("['a', 'b']", "['a']"));
		server.environments.client.moduleGraph.invalidateAll();
		await server.environments.client.transformRequest('/src/root.tsui');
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
	await writeFile(join(root, 'src/root.tsui'), PROP_DECIDED_SOURCE);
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
		server: { middlewareMode: true, ws: false, watch: null },
	});
	try {
		await server.environments.client.transformRequest('/src/root.tsui');
		expect([...new Set(propDecided(served.warnings))]).toEqual(['MARKLESS_BRANCH_ARM_RENDERS_IN_BROWSER']);
	} finally {
		await server.close();
	}
});

// The component that names the element cannot do anything about an id its caller changes, so its own file never says so.
const NAMED_FIELD_SOURCE = `import { element, state } from '@markless/core';

function Field({ ...rest }: { id?: string }) @{
	const input = element<HTMLInputElement | undefined>();
	<div><label for={input}>Name</label><input {...rest} el={input} /></div>
}

export function App() @{
	let which = state('first');
	<main onClick={() => (which = 'second')}>
		<Field id={which} />
	</main>
}
`;

test('a changing id is said at the caller in a build, and never at the component that reads it', async () => {
	const said = (warnings: ReadonlyArray<string>) =>
		warnings.filter((message) => message.includes('MARKLESS_ELEMENT_OWN_ID_CHANGES'));
	const root = await createFixture();
	await writeFile(join(root, 'src/root.tsui'), NAMED_FIELD_SOURCE);
	const built = capturingLogger();
	const served = capturingLogger();
	const config = (customLogger: Logger) => ({
		configFile: false as const,
		root,
		customLogger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
	});
	await (await createBuilder({ ...config(built.logger), build: { write: false } })).buildApp();
	expect(said(built.warnings).length).toBeGreaterThan(0);
	for (const message of said(built.warnings)) expect(message).toMatch(/<Field>.*which/s);

	const server = await createServer({ ...config(served.logger), server: { middlewareMode: true, ws: false, watch: null } });
	try {
		await server.environments.client.transformRequest('/src/root.tsui');
		expect(said(served.warnings)).toEqual([]);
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

const SHELF_SOURCE = `import { basket } from './basket.tsui';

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
	await writeFile(join(root, 'src/basket.tsui'), BASKET_SOURCE);
	await writeFile(join(root, 'src/shelf.tsui'), SHELF_SOURCE);
	const { logger, warnings } = capturingLogger();
	const server = await createServer({
		configFile: false,
		root,
		customLogger: logger,
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(repoRoot) },
		server: { middlewareMode: true, ws: false, watch: null },
	});
	try {
		await server.environments.client.transformRequest('/src/shelf.tsui?markless-route');
		expect(unresolvedWrites(warnings)).toEqual([]);

		await server.environments.client.transformRequest('/src/shelf.tsui');
		expect(unresolvedWrites(warnings)).toHaveLength(1);
		expect(unresolvedWrites(warnings)[0]).toContain('"document.title"');
	} finally {
		await server.close();
	}
});

// The router renders a page anew instead of changing its props, so a page reading into them is not stale.
const PAGE_SOURCE = (name: string) => `export default function ${name}({ params, url }) @{
	<main>
		<a href={params.hrefs[0](params.id) + url.pathname}>Edit</a>
		<p>{params.names[0](params.id)}</p>
	</main>
}
`;

// The places the one stale-read message lists.
const staleRead = (warnings: ReadonlyArray<string>) =>
	warnings
		.filter((message) => message.includes('MARKLESS_TEMPLATE_EXPRESSION_STATIC'))
		.flatMap((message) => message.match(/^ {2}src\/\S+:\d+:\d+$/gm) ?? [message]);

test('the dev server prints no stale-read warning for a page reading its own props, and still does for a component', async () => {
	const root = await createFixture();
	await mkdir(join(root, 'src/pages'), { recursive: true });
	await writeFile(join(root, 'src/pages/job.tsui'), PAGE_SOURCE('Job'));
	await writeFile(join(root, 'src/job-card.tsui'), PAGE_SOURCE('JobCard'));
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
		server: { middlewareMode: true, ws: false, watch: null },
	});
	try {
		await server.environments.client.transformRequest('/src/pages/job.tsui');
		expect(staleRead(warnings)).toEqual([]);
		await server.environments.client.transformRequest('/src/job-card.tsui');
		expect(staleRead(warnings)).toHaveLength(2);
		expect(staleRead(warnings).every((message) => message.includes('src/job-card.tsui'))).toBe(true);
	} finally {
		await server.close();
	}
});

const PAGE_CALLING_GLOBALS = (name: string) => `export default function ${name}({ params }) @{
	<main>
		<a href={params.hrefs[0](encodeURIComponent(params.id)) + '?page=' + (Number(params.page) + 1)}>Next</a>
		<p>{params.names[0](String(params.id).trim())}</p>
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

describe('a page calling a global on its own props', () => {
	const served = capturingLogger();
	const built = capturingLogger();

	// Starts a dev server, then builds the app.
	beforeAll(async () => {
		const root = await createFixture();
		await mkdir(join(root, 'src/pages'), { recursive: true });
		await writeFile(join(root, 'src/pages/next.tsui'), PAGE_CALLING_GLOBALS('Next'));
		await writeFile(join(root, 'src/pager.tsui'), PAGE_CALLING_GLOBALS('Pager'));

		const server = await createServer({
			configFile: false,
			root,
			customLogger: served.logger,
			plugins: routePlugins(),
			resolve: { alias: marklessSourceAliases(repoRoot) },
			server: { middlewareMode: true, ws: false, watch: null },
		});
		try {
			await server.environments.client.transformRequest('/src/pages/next.tsui');
			await server.environments.client.transformRequest('/src/pager.tsui');
		} finally {
			await server.close();
		}

		const builder = await createBuilder({
			configFile: false,
			root,
			customLogger: built.logger,
			plugins: routePlugins(),
			resolve: { alias: marklessSourceAliases(repoRoot) },
			build: {
				write: false,
				rolldownOptions: {
					input: { next: join(root, 'src/pages/next.tsui'), pager: join(root, 'src/pager.tsui') },
				},
			},
		});
		await builder.buildApp();
	}, 60_000);

	test('gets no stale-read warning from the dev server or a build, and a component still does', () => {
		expect(staleRead(served.warnings)).toHaveLength(2);
		expect(staleRead(served.warnings).every((message) => message.includes('src/pager.tsui'))).toBe(true);
		expect(staleRead(built.warnings)).toHaveLength(2);
		expect(staleRead(built.warnings).every((message) => message.includes('src/pager.tsui'))).toBe(true);
	});
});
