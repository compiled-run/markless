import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import {
	createServer,
	isRunnableDevEnvironment,
	type HotPayload,
	type PluginOption,
	type ViteDevServer,
} from 'vite';
import { markless } from '../src/vite/index.ts';
import { fixtureSsrHost } from '../fixtures/vite-ssr/src/dev-server.ts';

// With hot reload off nothing is pushed to the page, but the next request still gets the saved source.
vi.setConfig({ testTimeout: 30_000 });

const repo = resolve(import.meta.dirname, '../../..');
const ENTRY = '/src/root.tsrx';
const cleanups: Array<() => Promise<unknown>> = [];
afterEach(async () => {
	for (const clean of cleanups.splice(0).reverse()) await clean();
});

const greeting = (revision: number) =>
	"import { state } from '@markless/core';\nimport { word } from './word.ts';\n\n" +
	'export function Greeting() @{\n\tlet presses = state(0);\n' +
	`\t<button onClick={() => (presses += ${revision}000)}>revision ${revision} {word} {presses}</button>\n}\n`;
const word = "import { deep } from './deep.ts';\n\nexport const word = deep;\n";
const deep = (revision: number) => `export const deep = 'word ${revision}';\n`;

async function start(off: 'vite' | 'plugin', host: PluginOption = fixtureSsrHost()) {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-edit-no-hot-')));
	cleanups.push(() => rm(root, { force: true, recursive: true }));
	const src = join(root, 'src');
	await mkdir(src, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	await symlink(join(repo, 'packages/core'), join(root, 'node_modules/@markless/core'), 'dir');
	await writeFile(join(root, 'index.html'), '<html><head></head><body></body></html>');
	const files = { greeting: join(src, 'greeting.tsrx'), deep: join(src, 'deep.ts') };
	await writeFile(files.greeting, greeting(1));
	await writeFile(join(src, 'word.ts'), word);
	await writeFile(files.deep, deep(1));
	const entry = join(root, ENTRY);
	await writeFile(
		entry,
		"import { Greeting } from './greeting.tsrx';\n\nexport function App() @{\n\t<main>\n\t\t<Greeting />\n\t</main>\n}\n",
	);
	const server = await createServer({
		configFile: false,
		mode: 'ssr',
		root,
		environments: { ssr: { build: { rolldownOptions: { input: entry } } } },
		plugins: [...markless(off === 'plugin' ? { hmr: false } : {}), host],
		server: { hmr: off === 'plugin', middlewareMode: true, ws: false, watch: null },
	});
	cleanups.push(() => server.close());
	return { server, files };
}

async function html(server: ViteDevServer) {
	const response = await server.environments.ssr.dispatchFetch(
		new Request('http://markless.test/', { headers: { accept: 'text/html' } }),
	);
	return `${response.status} ${await response.text()}`;
}

// Every module of the app a browser reaches from the entry, as the server answers it now.
async function browserCode(server: ViteDevServer) {
	const { client } = server.environments;
	const seen = new Set<string>();
	const code: string[] = [];
	const visit = async (url: string): Promise<void> => {
		if (seen.has(url)) return;
		seen.add(url);
		const result = await client.transformRequest(url);
		const module = await client.moduleGraph.getModuleByUrl(url);
		if (!result || module?.id?.includes('/packages/') || module?.id?.includes('/node_modules/')) return;
		code.push(result.code);
		for (const next of module?.importedModules ?? []) await visit(next.url);
	};
	await visit(ENTRY);
	return code.join('\n');
}

for (const off of ['vite', 'plugin'] as const)
	test.each([
		['a component', 'greeting', greeting(2), 'revision 1', 'revision 2'],
		['a plain module two imports away', 'deep', deep(2), 'word 1', 'word 2'],
	] as const)(`hot reload off in the ${off} options: an edit of %s is in the next page and its browser code`, async (_, file, source, before, after) => {
		const { server, files } = await start(off);
		const send = vi.spyOn(server.environments.client.hot, 'send');
		expect(await html(server)).toContain(before);
		expect(await browserCode(server)).toContain(before);

		await writeFile(files[file], source);
		server.watcher.emit('change', files[file]);

		await expect.poll(() => html(server), { timeout: 10_000 }).toContain(after);
		const code = await browserCode(server);
		expect(code).toContain(after);
		expect(code).not.toContain(before);
		if (off === 'vite')
			expect(send.mock.calls.map(([payload]) => (payload as HotPayload).type)).not.toContain('full-reload');
	});

test('hot reload off in the vite options: a broken edit fails the next request, and the repaired file answers again', async () => {
	const { server, files } = await start('vite');
	expect(await html(server)).toContain('revision 1');
	const save = async (source: string) => {
		await writeFile(files.greeting, source);
		server.watcher.emit('change', files.greeting);
	};
	await save('export function Greeting() @{\n\t<button>\n}\n');
	await expect
		.poll(() => html(server).catch((error: unknown) => `failed: ${String(error)}`), { timeout: 10_000 })
		.not.toContain('revision 1');
	await save(greeting(3));
	await expect
		.poll(() => html(server).catch((error: unknown) => `failed: ${String(error)}`), { timeout: 10_000 })
		.toContain('revision 3');
});

test.each([
	['a component', 'greeting', greeting(2), 'revision 2'],
	['a plain module two imports away', 'deep', deep(2), 'word 2'],
] as const)("hot reload off in the vite options: an edit of %s reaches code run in the dev server's own process", async (_, file, source, after) => {
	const { server, files } = await start('vite', null);
	const { ssr } = server.environments;
	if (!isRunnableDevEnvironment(ssr)) throw new Error('the default server environment runs in this process');
	const { renderToString } = await ssr.runner.import('@markless/core');
	const rendered = async () => renderToString((await ssr.runner.import(ENTRY)).default);
	expect(await rendered()).toContain('revision 1');
	await writeFile(files[file], source);
	server.watcher.emit('change', files[file]);
	await expect.poll(rendered, { timeout: 5_000 }).toContain(after);
});
