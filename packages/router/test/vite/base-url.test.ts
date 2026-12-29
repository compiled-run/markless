import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { chromium } from '@playwright/test';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { buildFixture } from '../support/fixture-build.ts';

// An app whose `base` and `nitro.baseURL` are a folder of the site answers its pages, endpoints and files in that folder.
const packagesRoot = resolve(import.meta.dirname, '../../..');
const TEA_LINKS = ['black', 'black', 'green', 'mint', 'mint', 'red', 'white'].map((tea) => `/shop/teas/${tea}`);
const files: Record<string, string> = {
	'package.json': '{ "type": "module" }\n',
	'pages/index.tsui': `import { Link } from '@markless/router';
import { Teas } from '../components/teas.tsui';

export default function Home() @{
	<main>
		<h1>Home</h1>
		<Link href="/teas/white">White</Link>
		<Link href="/teas/red" children="Red" />
		<Teas teas={['black', 'mint']} />
		<a href="/shop/teas/green">Green</a>
	</main>
}
`,
	'components/teas.tsui': `import { Link } from '@markless/router';

export function Teas({ teas }: { readonly teas: readonly string[] }) @{
	<nav>
		@for (const tea of teas; key tea) {
			<p>
				<Link href={\`/teas/\${tea}\`}>Link {tea}</Link>
				<a href="/teas/[name]" params={{ name: tea }}>Params {tea}</a>
			</p>
		}
	</nav>
}
`,
	'pages/teas/[name].tsui': `import { state } from '@markless/core';
import type { PageProps } from '@markless/router';

export default function Tea({ params, url }: PageProps) @{
	let cups = state(0);
	<main>
		<h1>{params.name} at {url.pathname}</h1>
		<button type="button" onClick={() => cups++}>{cups} cups</button>
		<a href="/shop/">Home</a>
	</main>
}
`,
	'pages/404.tsui': 'export default function Missing() @{\n\t<h1>Nothing here</h1>\n}\n',
	'document.tsui': `import type { Children } from '@markless/core';
import { Html } from '@markless/router';

export default function Document({ children }: { readonly children?: Children }) @{
	<Html>
		<head>
			<meta charset="utf-8" />
		</head>
		<body>{children}</body>
	</Html>
}
`,
	'server/shelf.ts': `import { hostname } from 'node:os';

export async function shelf(search: string) {
	return { sort: new URLSearchParams(search).get('sort') ?? 'title', kept: hostname() !== '' };
}
`,
	'pages/shelf.tsui': `import { computed } from '@markless/core';
import { navigate, type PageProps } from '@markless/router';
import { shelf } from '../server/shelf.ts';

export default function Shelf({ url }: PageProps) @{
	const page = computed(async () => shelf(url.search));
	@try {
		<main>
			<p data-sort>{page.sort}</p>
			<button type="button" onClick={() => void navigate('/shop/shelf?sort=author')}>By author</button>
		</main>
	} @pending {
		<p>loading</p>
	}
}
`,
	'api/users/[id].get.ts':
		"import { defineHandler } from 'nitro';\n\nexport default defineHandler((event) => ({ id: event.context.params?.id }));\n",
};
let root = '';
let server: BuiltServer | undefined;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-base-url-'));
	for (const [path, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, path)), { recursive: true });
		await writeFile(join(root, path), source);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	await symlink(join(packagesRoot, 'router/node_modules/nitro'), join(root, 'node_modules/nitro'), 'dir');
	vi.stubEnv('NODE_ENV', 'production');
	await buildFixture({ root, base: '/shop/', nitro: { baseURL: '/shop/' } });
	vi.unstubAllEnvs();
	server = await startBuiltServer(join(root, '.output/server/index.mjs'), {
		env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
	});
}, 300_000);

afterAll(async () => {
	await server?.close();
	if (root) await rm(root, { recursive: true, force: true });
}, 60_000);

const answer = async (path: string) => {
	const response = await fetch(server!.origin + path, { redirect: 'manual' });
	const [, heading] = /<h1[^>]*>(.*?)<\/h1>/.exec(await response.text()) ?? [];
	return [response.status, heading?.replace(/<!--.*?-->/g, '')];
};

test('pages, their 404 page and endpoints answer under the base', async () => {
	expect(await answer('/shop')).toEqual([200, 'Home']);
	expect(await answer('/shop/')).toEqual([200, 'Home']);
	expect(await answer('/shop/teas/green')).toEqual([200, 'green at /shop/teas/green']);
	expect(await answer('/shop/teas')).toEqual([404, 'Nothing here']);
	expect(await answer('/shop/api/missing')).toEqual([404, undefined]);
	expect(await (await fetch(`${server!.origin}/shop/api/users/7`)).json()).toEqual({ id: '7' });
});

test('a link to a page under the base opens it in place, and the page works', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const page = await browser.newPage();
		const outside: string[] = [];
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (!pathname.startsWith('/shop')) outside.push(pathname);
		});
		await page.goto(`${server!.origin}/shop/`);
		await page.evaluate(() => Object.assign(window, { sameDocument: true }));
		await page.getByRole('link', { name: 'Green' }).click();
		await page.getByRole('heading', { name: 'green at /shop/teas/green' }).waitFor();
		await page.getByRole('button').click();
		await page.getByRole('button', { name: '1 cups' }).waitFor();
		await page.getByRole('link', { name: 'Home' }).click();
		await page.getByRole('heading', { name: 'Home' }).waitFor();
		expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true);
		// The build wrote the links of a page the browser draws itself.
		const hrefs = await page.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')));
		expect(hrefs.sort()).toEqual(TEA_LINKS);
		// A host that gives the app only its folder answers nothing else.
		expect(outside.filter((path) => path !== '/favicon.ico')).toEqual([]);
	} finally {
		await browser.close();
	}
}, 60_000);

test('a Link and a link with params lead into the base', async () => {
	const html = await (await fetch(`${server!.origin}/shop/`)).text();
	const hrefs = [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map(([, href]) => href);
	expect(hrefs.sort()).toEqual(TEA_LINKS);
});

test('a page asks for its loaded values below the base', async () => {
	const browser = await launchBrowser(chromium);
	try {
		const page = await browser.newPage();
		const asked: string[] = [];
		page.on('request', (request) => {
			const { pathname } = new URL(request.url());
			if (pathname.includes('/_markless/values/')) asked.push(pathname);
		});
		await page.goto(`${server!.origin}/shop/shelf`);
		await page.getByRole('button', { name: 'By author' }).click();
		await expect.poll(() => page.locator('[data-sort]').textContent()).toBe('author');
		expect(asked).toHaveLength(1);
		expect(asked[0]).toMatch(/^\/shop\/_markless\/values\/[^/]+\/shop\/shelf$/);
	} finally {
		await browser.close();
	}
}, 60_000);
