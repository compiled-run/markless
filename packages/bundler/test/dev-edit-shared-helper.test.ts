import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { createServer, type HotPayload, type ViteDevServer } from 'vite';
import { MARKLESS_DEV_ERROR_EVENT } from '../src/dev-error/index.ts';
import { markless } from '../src/vite/index.ts';
import { fixtureSsrHost } from '../fixtures/vite-ssr/src/dev-server.ts';
import { marklessSourceAliases } from './helpers.ts';

// A dev server start, two SSR renders and an HMR pass took up to 6.8 s at load average 90.
vi.setConfig({ testTimeout: 30_000 });

const repo = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
const startedServers: Promise<ViteDevServer>[] = [];
afterEach(async () => {
	await Promise.all(
		startedServers.splice(0).map((started) =>
			started.then(
				(server) => server.close(),
				() => undefined,
			),
		),
	);
	await Promise.all(
		cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })),
	);
});

const keyHandler =
	"\n\t\t\tonKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.form?.requestSubmit(); }}";

// Calls a shared() helper from another .tsrx module, which the compiler only understands through that module's analysis.
function composerSource(revision: number, withKeyHandler: boolean) {
	return (
		"import { state } from '@markless/core';\nimport { chat } from './chat.tsrx';\n\n" +
		'export function Composer() @{\n\tconst box = chat();\n\tlet draft = state(\'\');\n\n' +
		'\t<form data-composer onSubmit={(event) => { event.preventDefault(); box.send(); }}>\n' +
		`\t\t<p data-revision>revision ${revision}</p>\n` +
		'\t\t<textarea\n\t\t\tvalue={draft}\n\t\t\tonInput={(event) => (draft = event.currentTarget.value)}' +
		(withKeyHandler ? keyHandler : '') +
		'\n\t\t/>\n' +
		"\t\t<button type=\"submit\" disabled={box.sending || draft === ''}>{box.sent}</button>\n" +
		'\t</form>\n}\n'
	);
}

test('removing a handler from a component that calls an imported shared helper serves the edit', async () => {
	const fixture = await createFixture();
	const server = await startServer(fixture.root, fixture.entry);
	const send = vi.spyOn(server.environments.client.hot, 'send');
	const first = await requestHtml(server);
	expect(first.status).toBe(200);
	expect(first.body).toContain('revision 1<');

	await writeFile(fixture.composer, composerSource(2, false));
	server.watcher.emit('change', fixture.composer);
	await vi.waitFor(() => expect(handledSaves(send, fixture.composer)).toBeGreaterThan(0));

	expect(devErrors(send)).toEqual([]);
	const html = await requestHtml(server);
	expect(html.body).not.toContain('MARKLESS_RESOLVER_CLAIMS_DIVERGED');
	expect(html.status).toBe(200);
	expect(html.body).toContain('revision 2<');
});

async function createFixture() {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-edit-shared-helper-')));
	cleanupRoots.push(root);
	const src = join(root, 'src');
	await mkdir(src, { recursive: true });
	await writeFile(join(root, 'index.html'), '<html><head></head><body></body></html>');
	await writeFile(
		join(src, 'chat.tsrx'),
		"import { shared, state } from '@markless/core';\n\n" +
			'export const chat = shared(() => {\n' +
			'\tconst box = state({ sending: false, sent: 0 });\n' +
			'\treturn {\n\t\t...box,\n\t\tsend() {\n\t\t\tbox.sent = box.sent + 1;\n\t\t},\n\t};\n});\n',
	);
	const composer = join(src, 'composer.tsrx');
	await writeFile(composer, composerSource(1, true));
	const entry = join(src, 'root.tsrx');
	await writeFile(
		entry,
		"import { Composer } from './composer.tsrx';\n\n" +
			'export function App() @{\n\t<main>\n\t\t<Composer />\n\t</main>\n}\n',
	);
	return { composer, entry, root };
}

function startServer(root: string, entry: string) {
	const started = createServer({
		configFile: false,
		mode: 'ssr',
		root,
		environments: { ssr: { build: { rolldownOptions: { input: entry } } } },
		plugins: [...markless(), fixtureSsrHost()],
		resolve: { alias: marklessSourceAliases(repo) },
		server: { hmr: true, middlewareMode: true, ws: false, watch: null },
	});
	startedServers.push(started);
	return started;
}

async function requestHtml(server: ViteDevServer) {
	const response = await server.environments.ssr.dispatchFetch(
		new Request('http://markless.test/', { headers: { accept: 'text/html' } }),
	);
	return { status: response.status, body: await response.text() };
}

function hotPayloads(send: ReturnType<typeof vi.spyOn>) {
	return send.mock.calls.map(([payload]) => payload as HotPayload);
}

// One save is handled once it reloaded the page or reported a compile error for the file.
function handledSaves(send: ReturnType<typeof vi.spyOn>, file: string) {
	return hotPayloads(send).filter(
		(message) =>
			(message.type === 'full-reload' && message.triggeredBy === file) ||
			(message.type === 'custom' && message.event === MARKLESS_DEV_ERROR_EVENT),
	).length;
}

function devErrors(send: ReturnType<typeof vi.spyOn>) {
	return hotPayloads(send).flatMap((message) =>
		message.type === 'custom' && message.event === MARKLESS_DEV_ERROR_EVENT
			? [message.data]
			: [],
	);
}
