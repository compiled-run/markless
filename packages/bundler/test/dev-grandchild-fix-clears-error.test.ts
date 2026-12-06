import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

// A dev server start plus a prerender took up to 6.8 s under load in sibling dev tests.
vi.setConfig({ testTimeout: 30_000 });

const root = resolve(import.meta.dirname, '../../..');
const cleanupRoots: string[] = [];
const servers: ViteDevServer[] = [];
afterEach(async () => {
	await Promise.all(servers.splice(0).map((server) => server.close()));
	await Promise.all(
		cleanupRoots.splice(0).map((path) => rm(path, { force: true, recursive: true })),
	);
});

const rows = `@for (const mark of marks; key mark.key) {
			@if (mark.code) { <code>{mark.text}</code> } @else { <>{mark.text}</> }
		}`;

// The middle file's compile fails only because of what the leaf file says about Marks.
const leaf = (root: 'fragment' | 'span') => `export function Marks({ marks }) @{
	${root === 'span' ? '<span>' : '<>'}
		${rows}
	${root === 'span' ? '</span>' : '</>'}
}

export default function Term({ word }) @{
	<abbr>{word}</abbr>
}
`;

const pieces = `export function pieces(text: string) {
	return [
		{ key: 'a', text, term: true, marks: undefined },
		{ key: 'b', text, term: false, marks: [{ key: 'm', code: true, text: 'c' }, { key: 'n', code: false, text: 't' }] },
		{ key: 'c', text, term: false, marks: undefined },
	];
}
`;

const middle = `import Term, { Marks } from './term.tsrx';
import { pieces } from './pieces.ts';

export default function Subtitle({ text, terms }: { readonly text?: string; readonly terms?: string }) @{
	const parts = pieces(text ?? '');
	<>
	@if (terms) {
		<div role="paragraph">
			@for (const piece of parts; key piece.key) {
				@if (piece.term) {
					<Term word={piece.text} />
				} @else if (piece.marks) {
					<Marks marks={piece.marks} />
				} @else {
					<>{piece.text}</>
				}
			}
		</div>
	} @else {
		<p>{text}</p>
	}
	</>
}
`;

const page = `import Subtitle from './subtitle.tsrx';

export function App() @{
	<main>
		<Subtitle text="fixed" terms="fixed" />
	</main>
}
`;

test("fixing a grandchild clears the middle file's error on the next server render, without touching the middle file", async () => {
	const fixtureRoot = await realpath(
		await mkdtemp(join(tmpdir(), 'markless-dev-grandchild-fix-')),
	);
	cleanupRoots.push(fixtureRoot);
	const src = join(fixtureRoot, 'src');
	await mkdir(src, { recursive: true });
	await writeFile(join(fixtureRoot, 'index.html'), '<html><head></head><body></body></html>');
	const leafFile = join(src, 'term.tsrx');
	await writeFile(leafFile, leaf('fragment'));
	await writeFile(join(src, 'pieces.ts'), pieces);
	await writeFile(join(src, 'subtitle.tsrx'), middle);
	const entry = join(src, 'root.tsrx');
	await writeFile(entry, page);
	vi.stubEnv('MARKLESS_PRERENDER', '1');
	const server = await createServer({
		configFile: false,
		root: fixtureRoot,
		logLevel: 'silent',
		environments: {
			ssr: {
				consumer: 'server',
				build: { rolldownOptions: { input: { prerender: entry } } },
			},
		},
		plugins: [markless({ executionLog: 'never' })],
		resolve: { alias: marklessSourceAliases(root) },
		server: { hmr: true, middlewareMode: true, ws: false, watch: null },
	});
	vi.unstubAllEnvs();
	servers.push(server);
	const send = vi.spyOn(server.environments.client.hot, 'send');
	const render = () =>
		server.transformIndexHtml(
			'/',
			'<html><head></head><body><div id="app"></div></body></html>',
		);

	expect(await render()).toContain('MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT');

	const sent = send.mock.calls.length;
	await writeFile(leafFile, leaf('span'));
	server.watcher.emit('change', leafFile);
	await vi.waitFor(() => expect(send.mock.calls.length).toBeGreaterThan(sent));

	const html = await render();
	expect(html).not.toContain('MARKLESS_CHILD_REPEAT_WITHOUT_ELEMENT');
	expect(html).toContain('<code>c</code>');
	await expect(server.environments.ssr.transformRequest('/src/root.tsrx')).resolves.toBeTruthy();
});
