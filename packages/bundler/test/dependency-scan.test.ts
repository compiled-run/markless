import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { rolldown } from 'rolldown';
import { createServer, type UserConfig, type ViteDevServer } from 'vite';
import { afterEach, expect, test, vi } from 'vitest';
import { compileTsrxModule } from '@markless/compiler';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

// In dev, the packages an app's source files use are bundled before the browser asks for a page.

vi.mock('rolldown', async (original) => {
	const actual = await original<typeof import('rolldown')>();
	return { ...actual, rolldown: vi.fn(actual.rolldown) };
});
vi.mock('@markless/compiler', async (original) => {
	const actual = await original<typeof import('@markless/compiler')>();
	return { ...actual, compileTsrxModule: vi.fn(actual.compileTsrxModule) };
});

// A dev server start takes several seconds on a loaded machine.
vi.setConfig({ testTimeout: 30_000 });

const roots: string[] = [];
const servers: ViteDevServer[] = [];
afterEach(async () => {
	for (const server of servers.splice(0)) {
		const { metadata } = server.environments.client.depsOptimizer!;
		// Vite writes the bundled packages after its scan, also into a folder that is already gone.
		await Promise.all(metadata.depInfoList.map(({ processing }) => processing));
		await server.close();
	}
	await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const installed = (name: string, code = `export const ${name} = () => '${name}';\n`) => ({
	[`node_modules/${name}/package.json`]: `{"name":"${name}","version":"1.0.0","type":"module","exports":"./index.js"}`,
	[`node_modules/${name}/index.js`]: code,
});

const page = (
	imports: string,
	onClick: string,
	value = "async () => 'ready'",
) => `import { computed, state } from '@markless/core';
${imports}

export default function Page() @{
	const said = computed(${value});
	let got = state('none');
	<main>
		@try { <p>{said}</p> } @pending { <p>Loading</p> }
		<button type="button" onClick={() => (got = ${onClick})}>{got}</button>
	</main>
}
`;

async function write(root: string, files: Record<string, string | Uint8Array>) {
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
}

async function dev(
	files: Record<string, string | Uint8Array>,
	{ optimizeDeps, ...config }: UserConfig = {},
	app = '',
) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-dependency-scan-')));
	roots.push(root);
	await write(root, files);
	const server = await createServer({
		root: join(root, app),
		configFile: false,
		logLevel: 'silent',
		appType: 'custom',
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(resolve(import.meta.dirname, '../../..')) },
		server: { middlewareMode: true, ws: false, watch: null, preTransformRequests: false },
		optimizeDeps: { holdUntilCrawlEnd: false, ...optimizeDeps },
		...config,
	});
	servers.push(server);
	const { client } = server.environments;
	await client.depsOptimizer!.scanProcessing;
	const known = () => {
		const { discovered, optimized } = client.depsOptimizer!.metadata;
		return Object.keys({ ...discovered, ...optimized });
	};
	return { root, client, known };
}

test('packages of pages nobody opened are found, directly and through a module of the app', async () => {
	const { known } = await dev({
		...installed('near'),
		...installed('far'),
		'lib/far.ts': "import { far } from 'far';\nexport const useFar = () => far();\n",
		'pages/one.tsui': page("import { near } from 'near';", 'near()'),
		'pages/deep/two.tsui': page("import { useFar } from '../../lib/far.ts';", 'useFar()'),
	});
	expect(known()).toEqual(expect.arrayContaining(['near', 'far']));
});

test('a package that ships Markless source is left to the compile, though its manifest does not say so', async () => {
	const { known } = await dev({
		...installed('near'),
		...installed('cards', "export { Card } from './card.tsui';\n"),
		'node_modules/cards/card.tsui':
			'export function Card({ title }: { title: string }) @{\n\t<b>{title}</b>\n}\n',
		'pages/one.tsui': page(
			"import { Card } from 'cards';\nimport { near } from 'near';",
			'near()',
		).replace('<main>', '<main>\n\t\t<Card title="One" />'),
	});
	expect(known()).toContain('near');
	expect(known()).not.toContain('cards');
});

test('a component is followed into a package of the workspace, by a path the page also imports a value from', async () => {
	const { known } = await dev(
		{
			...installed('inner'),
			'shared/index.ts':
				"export { Card } from './card.tsui';\nexport const title = () => 'Card';\n",
			'shared/card.tsui': `import { state } from '@markless/core';
import { inner } from 'inner';

export function Card() @{
	let got = state('none');
	<button type="button" onClick={() => (got = inner())}>{got}</button>
}
`,
			'app/pages/one.tsui': page(
				"import { Card, title } from '../../shared/index.ts';",
				'title()',
			).replace('<main>', '<main>\n\t\t<Card />'),
		},
		{},
		'app',
	);
	expect(known()).toContain('inner');
});

test.each([
	[
		'an import',
		"import { AsyncLocalStorage } from 'node:async_hooks';\nexport const host = () => String(new AsyncLocalStorage());\n",
	],
	[
		'a require',
		"const { AsyncLocalStorage } = require('async_hooks');\nexports.host = () => String(new AsyncLocalStorage());\n",
	],
])(
	'a package that needs Node, by %s, or that only a type uses is not bundled for the browser',
	async (_, code) => {
		const { known } = await dev({
			...installed('near'),
			...installed('shape'),
			...installed('host', "export { host } from './lib.cjs';\n"),
			'node_modules/host/lib.cjs': code,
			'server/ask.ts':
				"import { host } from 'host';\nexport const ask = async () => host();\n",
			'pages/one.tsui': page(
				"import { near } from 'near';\nimport type { Shape } from 'shape';\nimport { ask } from '../server/ask.ts';",
				'near() as Shape',
				'async () => ask()',
			),
		});
		expect(known()).toContain('near');
		expect(known()).not.toContain('host');
		expect(known()).not.toContain('shape');
	},
);

test('a page with a missing package or a mistake does not keep the others from being ready', async () => {
	const { known } = await dev({
		...installed('near'),
		'pages/broken.tsui': 'export default function Page() @{\n\t<main>\n}\n',
		'pages/missing.tsui': page("import { gone } from 'not-installed';", 'gone()'),
		'pages/one.tsui': page("import { near } from 'near';", 'near()'),
	});
	expect(known()).toContain('near');
	expect(known()).not.toContain('not-installed');
});

test('a page added while the server runs queues its packages when it is drawn, before a click', async () => {
	const { root, client, known } = await dev({
		...installed('late'),
		'pages/one.tsui': page('', "'one'"),
	});
	expect(known()).not.toContain('late');
	await write(root, { 'pages/two.tsui': page("import { late } from 'late';", 'late()') });
	await client.transformRequest('/pages/two.tsui');
	await expect.poll(known).toContain('late');
});

const startFiles = {
	...installed('starter'),
	...installed('near'),
	'src/main.ts': "import { starter } from 'starter';\nstarter();\n",
	'pages/one.tsui': page("import { near } from 'near';", 'near()'),
};

test('an HTML page the app starts from is still scanned', async () => {
	const { known } = await dev({
		...startFiles,
		'index.html': '<script type="module" src="/src/main.ts"></script>',
	});
	expect(known()).toEqual(expect.arrayContaining(['starter', 'near']));
});

test.each(['/src/main.ts', 'src/main.ts', './src/main.ts'])(
	'a build input the app starts from is still scanned: %s',
	async (input) => {
		const { known } = await dev(startFiles, { build: { rolldownOptions: { input } } });
		expect(known()).toEqual(expect.arrayContaining(['starter', 'near']));
	},
);

test("the app's own scan entries are kept", async () => {
	const { known } = await dev(startFiles, { optimizeDeps: { entries: ['src/main.ts'] } });
	expect(known()).toEqual(expect.arrayContaining(['starter', 'near']));
});

test('the scan compiles no file, and reads them together, not in a bundler run each, even beside one that is not text', async () => {
	const pages = Object.fromEntries(
		Array.from({ length: 40 }, (_, at) => [
			`pages/page${at}.tsui`,
			page("import { near } from 'near';", 'near()'),
		]),
	);
	vi.mocked(rolldown).mockClear();
	vi.mocked(compileTsrxModule).mockClear();
	const { known, client } = await dev({
		...installed('near'),
		...pages,
		'pages/latin.tsui': new Uint8Array([0xe9]),
	});
	expect(known()).toContain('near');
	expect(vi.mocked(rolldown).mock.calls.length).toBeLessThan(25);
	expect(compileTsrxModule).not.toHaveBeenCalled();
	await client.transformRequest('/pages/page0.tsui');
	expect(compileTsrxModule).toHaveBeenCalled();
});
