import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { chromium, webkit } from '@playwright/test';
import { afterAll, describe, expect, test } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { buildFixtureOutput } from '../support/fixture-build.ts';

// A static host has the build's files and nothing else, so the build writes its 404 page and names the pages it could not write.

const packagesRoot = resolve(import.meta.dirname, '../../..');
const page = (title: string, body = '') =>
	`export default function Page() @{ <main><h1>${title}</h1>${body}</main> }\n`;
const DOCUMENT = `import type { Children } from '@markless/core';
import { Html } from '@markless/router';
export default function Document({ children }: { readonly children?: Children }) @{
	<Html><head><meta charset="utf-8" /></head><body>{children}</body></Html>
}
`;
const NOT_FOUND = `import { state } from '@markless/core';
export default function NotFound() @{
	let count = state(0);
	<main>
		<h1>Nothing here</h1>
		<button type="button" onClick={() => count++}>{count}</button>
		<a href="/help">Help</a>
	</main>
}
`;

const roots: string[] = [];
const servers: Server[] = [];
afterAll(async () => {
	for (const server of servers) server.close();
	for (const root of roots) await rm(root, { recursive: true, force: true });
});

async function staticBuild(files: Record<string, string>, nitro: Record<string, unknown> = {}) {
	const root = await mkdtemp(join(tmpdir(), 'markless-static-build-'));
	roots.push(root);
	for (const [file, source] of Object.entries({ 'document.tsui': DOCUMENT, ...files })) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	const output = await buildFixtureOutput({
		root,
		logLevel: 'info',
		nitro: { preset: 'static', compatibilityDate: '2026-10-01', ...nitro },
	});
	const publicDir = join(root, '.output/public');
	return {
		publicDir,
		output,
		left: output
			.split('\n')
			.filter((line) => line.includes('- pages/'))
			.map((line) => line.trim()),
	};
}

/** A file server that knows a folder and its 404 file. */
async function serve(folder: string): Promise<string> {
	const types: Record<string, string> = {
		js: 'text/javascript',
		html: 'text/html',
		css: 'text/css',
	};
	const server = createServer(async (request, response) => {
		const path = join(folder, new URL(request.url!, 'http://host').pathname);
		for (const file of [path, join(path, 'index.html')]) {
			const body =
				(await stat(file).catch(() => undefined))?.isFile() && (await readFile(file));
			if (!body) continue;
			response.setHeader('content-type', types[file.split('.').at(-1)!] ?? 'text/plain');
			response.end(body);
			return;
		}
		response.writeHead(404, { 'content-type': 'text/html' });
		response.end(await readFile(join(folder, '404.html')));
	});
	servers.push(server);
	await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
	const address = server.address();
	if (!address || typeof address === 'string') throw new Error('no port');
	return `http://127.0.0.1:${address.port}`;
}

describe('a static build', () => {
	let origin = '';

	test('writes the 404 page and names each page it left out, with the reason', async () => {
		const links = ['/products/mug', '/account', '/broken', '/closed']
			.map((href) => `<a href="${href}">${href}</a>`)
			.join('');
		const { publicDir, output, left } = await staticBuild({
			'pages/index.tsui': page('Home', links),
			'pages/404.tsui': NOT_FOUND,
			'pages/[slug].tsui': page('An article'),
			'pages/help.tsui': page('Help'),
			'pages/hidden.tsui': page('Hidden'),
			'pages/account.tsui': page('Account'),
			'pages/broken.tsui':
				"export default function Broken() @{\n\tthrow new Error('no data');\n\t<p>Broken</p>\n}\n",
			'pages/closed.tsui':
				"import type { PageProps } from '@markless/router';\nexport default function Closed({ http }: PageProps) @{\n\thttp.response.status = 401;\n\t<p>Closed</p>\n}\n",
			'pages/orders/[id].tsui': page('Order'),
			'pages/products/[name].tsui': page('Product'),
			'middleware/account.ts':
				"export default function account(http: import('@markless/router').MiddlewareHttpContext) {\n\tif (http.url.pathname === '/account') return Response.redirect(new URL('/', http.url), 302);\n}\n",
		});
		expect(left, output).toEqual([
			'- pages/account.tsui: /account answered without a page, as a redirect does',
			'- pages/broken.tsui: /broken answered 500',
			'- pages/closed.tsui: /closed answered 401',
			'- pages/hidden.tsui: no page links to /hidden',
			'- pages/orders/[id].tsui: no page links to an address of /orders/[id]',
			'- pages/[slug].tsui: no page links to an address of /[slug]',
		]);
		expect(await stat(join(publicDir, 'account')).catch(() => undefined)).toBeUndefined();
		for (const file of ['index.html', 'help/index.html', 'products/mug/index.html'])
			expect((await stat(join(publicDir, file))).size, file).toBeGreaterThan(0);
		origin = await serve(publicDir);
	}, 120_000);

	for (const type of [chromium, webkit])
		test(`${type.name()}: the 404 page works at an address that has no file`, async () => {
			const browser = await launchBrowser(type);
			try {
				const tab = await browser.newPage();
				const response = await tab.goto(`${origin}/no/such/page`);
				expect(response?.status()).toBe(404);
				expect(await tab.locator('h1').textContent()).toBe('Nothing here');
				await tab.locator('button').click();
				await expect.poll(() => tab.locator('button').textContent()).toBe('1');
			} finally {
				await browser.close();
			}
		}, 30_000);

	test("keeps the app's own 404.html, and says nothing when every page is written", async () => {
		const { publicDir, left, output } = await staticBuild(
			{
				'pages/index.tsui': page('Home'),
				'pages/hidden.tsui': page('Hidden'),
				'pages/404.tsui': NOT_FOUND,
				'pages/help.tsui': page('Help'),
				'public/404.html': 'my own',
			},
			{ prerender: { routes: ['/', '/hidden', '/help'] } },
		);
		expect(await readFile(join(publicDir, '404.html'), 'utf8')).toBe('my own');
		expect(left, output).toEqual([]);
		expect(output).not.toContain('left out');
	}, 120_000);
});
