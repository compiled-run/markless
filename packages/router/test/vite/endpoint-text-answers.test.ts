import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit } from '@playwright/test';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An endpoint's answer has the content type the Response standard gives its body, on hosts that read the answer's
// headers themselves as well as on a Node server.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const STAND_IN = resolve(import.meta.dirname, '../support/host-stand-in.mjs');
const REFUSAL = 'Café closed';
const hasBun = spawnSync('bun', ['--version']).status === 0;

const FILES: Record<string, string> = {
	'pages/index.tsui': `export default function Home() @{
	<main>
		@try {
			<form method="post" action="/api/refuse"><button>Send</button></form>
		} @catch (error) {
			<p>{error.message}</p>
		}
	</main>
}
`,
	'middleware/header.ts': `export default function header(http: import('@markless/router').MiddlewareHttpContext) {
	if (http.url.searchParams.has('header')) http.response.headers.set('x-app', '1');
}
`,
	'api/refuse.post.ts': `export default () => new Response('${REFUSAL}', { status: 401 });\n`,
	'api/text.get.ts': "export default () => new Response('Café');\n",
	'api/returned.get.ts': "export default () => 'Café';\n",
	'api/named.get.ts':
		"export default () => new Response('a', { headers: { 'content-type': 'text/csv' } });\n",
	'api/fields.get.ts': "export default () => new Response(new URLSearchParams('a=1'));\n",
	'api/picture.get.ts':
		"export default () => new Response(new Blob(['x'], { type: 'image/png' }));\n",
	'api/stream.get.ts':
		'export default () => new Response(new ReadableStream({ start: (stream) => stream.close() }));\n',
	'api/empty.get.ts': 'export default () => new Response(null, { status: 204 });\n',
	'api/feed.xml.get.ts': "export default () => new Response('<feed/>');\n",
};

const TEXT = 'text/plain;charset=utf-8';
const TYPES: Record<string, string | null> = {
	'/api/text': TEXT,
	'/api/text?header': TEXT,
	'/api/returned': TEXT,
	'/api/returned?header': TEXT,
	'/api/named?header': 'text/csv',
	'/api/fields': 'application/x-www-form-urlencoded;charset=utf-8',
	'/api/picture': 'image/png',
	'/api/stream': null,
	'/api/empty': null,
};

const HOSTS = [
	['vercel', '.vercel/output/static', '.vercel/output/functions/__server.func/index.mjs'],
	['netlify', 'dist', '.netlify/v1/functions/server/server.mjs'],
	['node', undefined, '.output/server/index.mjs'],
	...(hasBun ? [['bun', undefined, '.output/server/index.mjs'] as const] : []),
] as const;

async function startBun(entry: string) {
	const { TEST: _test, ...env } = process.env;
	const child: ChildProcess = spawn('bun', [entry], {
		env: { ...env, PORT: '0', HOST: '127.0.0.1' },
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	const closed = new Promise<void>((done) => child.once('close', () => done()));
	const origin = await new Promise<string>((ready, fail) => {
		let output = '';
		const read = (chunk: Buffer) => {
			output += chunk;
			const url = /http:\/\/\S+?:\d+/.exec(output);
			if (url) ready(url[0]);
		};
		child.stdout!.on('data', read);
		child.stderr!.on('data', read);
		child.once('error', fail);
		child.once('exit', () => fail(new Error(output)));
	});
	return {
		origin,
		close: () => {
			child.kill();
			return closed;
		},
	};
}

describe.each(HOSTS)('%s', (preset, publicDir, entry) => {
	let folder: string;
	let root: string;
	let server: { readonly origin: string; close(): Promise<void> };

	beforeAll(async () => {
		folder = await mkdtemp(join(tmpdir(), 'markless-endpoint-text-'));
		// The app is reached through a link, as any folder in macOS's own temporary folder is.
		root = join(folder, 'link');
		await mkdir(join(folder, 'app'));
		await symlink(join(folder, 'app'), root, 'dir');
		for (const [file, source] of Object.entries(FILES)) {
			await mkdir(dirname(join(root, file)), { recursive: true });
			await writeFile(join(root, file), source);
		}
		await cp(
			resolve(import.meta.dirname, '../fixtures/prerender-app/document.tsui'),
			join(root, 'document.tsui'),
		);
		await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
		for (const pkg of ['core', 'router'])
			await symlink(
				join(packagesRoot, pkg),
				join(root, 'node_modules/@markless', pkg),
				'dir',
			);
		await buildFixture({
			root,
			nitro: {
				preset,
				compatibilityDate: '2026-10-01',
				routeRules: { '/api/feed.xml': { prerender: true } },
			},
		});
		if (preset === 'bun') server = await startBun(join(root, entry));
		else {
			let start = join(root, entry);
			if (publicDir) {
				start = join(root, 'start-host.mjs');
				const args = ['fetch', join(root, publicDir), join(root, entry)];
				await writeFile(
					start,
					`process.argv.push(...${JSON.stringify(args)});\nawait import(${JSON.stringify(STAND_IN)});\n`,
				);
			}
			server = await startBuiltServer(start, {
				env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
			});
		}
	}, 240_000);
	afterAll(async () => {
		await server?.close();
		if (folder) await rm(folder, { recursive: true, force: true });
	});

	test('an answer has the type of its body, and a type the endpoint names is kept', async () => {
		for (const [address, type] of Object.entries(TYPES)) {
			const answer = await fetch(server.origin + address);
			const sent = answer.headers.get('content-type');
			expect(sent?.toLowerCase() ?? null, address).toBe(type);
			if (type === TEXT) expect(await answer.text(), address).toBe('Café');
		}
	});

	test.runIf(preset === 'vercel')(
		'a file written at build time keeps the type of its name',
		async () => {
			const config = await readFile(join(root, '.vercel/output/config.json'), 'utf8');
			expect(config).not.toContain('text/plain');
		},
	);

	test.runIf(preset === 'netlify')('the build leaves no folder of its own in the app', async () => {
		expect(await readdir(root)).not.toContain('markless');
		expect(await readdir(join(root, '.output/markless/build'))).toContain('compiled-records.json');
	});

	for (const type of [chromium, webkit])
		test(`${type.name()}: a refused form shows the endpoint's own words, and a text answer opens as a page`, async () => {
			const browser = await launchBrowser(type);
			try {
				const page = await browser.newPage();
				await page.goto(server.origin);
				await page.getByRole('button').click();
				await expect.poll(() => page.locator('main p').textContent()).toBe(REFUSAL);
				await page.goto(`${server.origin}/api/text?header`);
				expect(await page.locator('body').textContent()).toBe('Café');
			} finally {
				await browser.close();
			}
		}, 30_000);
});
