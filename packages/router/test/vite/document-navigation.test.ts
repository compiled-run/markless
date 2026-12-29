import { createServer } from 'node:http';
import { chromium } from '@playwright/test';
import type { Plugin } from 'vite';
import { describe, expect, test } from 'vitest';
import {
	documentHandlerError,
	documentHeadCarriesText,
	documentNavigationFor,
	documentStorageWarning,
} from '../../src/vite/document-navigation.ts';
import { router } from '../../src/vite/index.ts';
import { createServerEntry } from '../../src/vite/runtime/create-server-entry.ts';
import { launchBrowser } from '../../../../scripts/test-utils/browser.ts';

describe('document head text detection', () => {
	const head = (inside: string) =>
		`export default function Document({ children }) @{ <Html><head>${inside}</head><body>{children}<script>{BODY}</script></body></Html> }`;
	const long = 'x'.repeat(120);
	const cases: ReadonlyArray<readonly [string, string | undefined, boolean]> = [
		['no document file', undefined, false],
		['no head text', head('<title>T</title><link rel="stylesheet" href={css} /><script src="/a.js"></script>'), false],
		['a script shorter than its name', head('<script>window.a=1;</script>'), false],
		['a long literal script', head(`<script>window.a="${long}";</script>`), true],
		['a script from a value', head('<script>{BOOT}</script>'), true],
		['a style from a value', head('<style>{STYLE}</style>'), true],
		['a script on one branch', head('@if (on) { <script>{BOOT}</script> }'), true],
		['a script whose text is an attribute', head('<script innerHTML={BOOT}></script>'), true],
		['a component that may hold one', head('<SiteHead />'), true],
		['a head another component writes', 'export default function Document() @{ <Shell /> }', true],
		['a file that does not parse', 'export default function (', true],
	];
	test.each(cases)('%s', (_name, source, expected) => {
		expect(documentHeadCarriesText(source)).toBe(expected);
	});
});

describe('document navigation detection', () => {
	const cases: ReadonlyArray<readonly [string, string | undefined, 'client' | 'document']> = [
		['no document file', undefined, 'client'],
		[
			'children-only destructuring',
			'export default function Document({ children }) @{ <html><body>{children}</body></html> }',
			'client',
		],
		[
			'renamed children binding',
			'export default function Shell({ children: body }) @{ <html><body>{body}</body></html> }',
			'client',
		],
		['no props', 'export default function Page() @{ <html><body /></html> }', 'client'],
		[
			'arrow default export by name',
			'const Frame = ({ children }) => children;\nexport default Frame;',
			'client',
		],
		[
			'reads url',
			'export default function Document({ url, children }) @{ <html><title>{url.pathname}</title><body>{children}</body></html> }',
			'document',
		],
		[
			'reads params',
			'export default function Layout({ children, params }) @{ <html><body data-id={params.id}>{children}</body></html> }',
			'document',
		],
		[
			'whole props object',
			'export default function Document(props) @{ <html><body>{props.children}</body></html> }',
			'document',
		],
		[
			'rest props',
			'export default function Document({ children, ...rest }) @{ <html><body>{children}</body></html> }',
			'document',
		],
		[
			'html attribute hook',
			'export const __marklessRouterHtmlAttributes = (props) => ({ lang: props.url.pathname });\nexport default function Document({ children }) @{ <html><body>{children}</body></html> }',
			'document',
		],
		['no default export', 'export const x = 1;', 'document'],
		['unparseable source', 'export default function (', 'document'],
	];

	for (const [name, source, expected] of cases) {
		test(name, () => {
			expect(documentNavigationFor(source)).toBe(expected);
		});
	}

	test('the options module reports the document mode to the server and client entries', async () => {
		const plugins = router({ nitro: false }).flat(Infinity) as Plugin[];
		const plugin = plugins.find((item) => item.name === 'markless-router:routes')!;
		const load = typeof plugin.load === 'function' ? plugin.load : plugin.load!.handler;
		const serverSource = await load.call(
			{} as never,
			'\0virtual:markless-router/server-entry',
		);
		const optionsSource = await load.call({} as never, '\0virtual:markless-router/options');
		expect(serverSource).toContain('documentNavigation,');
		expect(optionsSource).toContain('export const documentNavigation = "client";');
	});
});

describe('document handler detection', () => {
	test('names a handler written on the document', () => {
		const source = `import { Html } from '@markless/router';
export default function Document({ children }) @{
	<Html><head></head><body onClick={(event) => event.target.setAttribute('data-clicked', 'yes')}>{children}</body></Html>
}`;
		expect(documentHandlerError(source, '/app/document.tsui')).toMatch(
			/^MARKLESS_ROUTER_DOCUMENT_HANDLERS_UNSUPPORTED: \/app\/document\.tsui sets onClick on <body>/,
		);
		expect(
			documentHandlerError(
				source.replace('<body onClick', '<body><div onKeyDown').replace('{children}</body>', '{children}</div></body>'),
				'/app/document.tsui',
			),
		).toContain('sets onKeyDown on <div>');
	});

	test('passes a document without handlers', () => {
		expect(
			documentHandlerError(
				'export default function Document({ children }) @{ <html><body class="x">{children}</body></html> }',
				'/app/document.tsui',
			),
		).toBeUndefined();
		expect(documentHandlerError(undefined, '/app/document.tsui')).toBeUndefined();
	});
});

describe('storage() in the document', () => {
	const source = (head: string, value: string) => `${head}
export default function Document({ children }) @{
	let theme = ${value};
	<html class={theme}><body>{children}</body></html>
}`;

	test('is named with its place and the way out', () => {
		expect(
			documentStorageWarning(
				source(`import { storage } from '@markless/core';`, `storage('site-theme', 'light')`),
				'document.tsui',
			),
		).toMatch(
			/^MARKLESS_ROUTER_DOCUMENT_STORAGE_UNSUPPORTED document\.tsui:3:14: [^\n]+ 500 [^\n]+\n  Call storage\(\) in a component [^\n]+\n  https:\/\/markless\.dev\/errors\//,
		);
		expect(
			documentStorageWarning(
				source(`import { storage as saved } from '@markless/core';`, `saved('t', 'a')`),
				'document.tsui',
			),
		).toContain('document.tsui:3:14');
	});

	test('is not seen where it is only imported, or is another function of that name', () => {
		const passes = [
			undefined,
			source(`import { storage } from '@markless/core';`, `'light'`),
			source(`import { storage } from './own.ts';`, `storage('site-theme')`),
		];
		for (const each of passes)
			expect(documentStorageWarning(each, 'document.tsui')).toBeUndefined();
	});
});

describe('Link clicks under a URL-dependent document', () => {
	async function serve(documentNavigation: 'client' | 'document') {
		const fetched: string[] = [];
		const entry = createServerEntry({
			documentNavigation,
			navigationEntryPath: '/navigation.js',
			documentModuleLoader: undefined,
			routeSsrModulePreloads: {
				'pages/index.tsui': ['/index-ssr.js'],
				'pages/next.tsui': ['/next-ssr.js'],
			},
			routeModulePreloads: {
				'pages/index.tsui': ['/index-nav.js'],
				'pages/next.tsui': ['/next-nav.js'],
			},
			pageModuleLoaders: {
				'pages/index.tsui': async () => ({
					default: {
						renderSsr: () => ({
							html: '<a href="/next" data-markless-router-link>Next</a>',
						}),
					},
				}),
				'pages/next.tsui': async () => ({
					default: { renderSsr: () => ({ html: '<h1>Next page</h1>' }) },
				}),
			},
			routeFileIds: ['/pages/index.tsui', '/pages/next.tsui'],
		});
		const server = createServer(async (request, response) => {
			const path = request.url ?? '/';
			const bridge = entry.linkBridgeModules?.find((module) => module.path === path);
			if (bridge) {
				response.setHeader('content-type', 'text/javascript');
				response.end(bridge.source);
				return;
			}
			if (path.endsWith('.js')) {
				fetched.push(path);
				response.setHeader('content-type', 'text/javascript');
				response.end(
					path === '/navigation.js'
						? 'export async function navigateMarklessRouterLink(input) { history.pushState(null, "", input.href); document.body.dataset.clientNavigated = "1"; }'
						: '',
				);
				return;
			}
			response.setHeader('content-type', 'text/html');
			response.end(await (await entry.fetch(new Request(`https://docs.test${path}`))).text());
		});
		await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
		return {
			fetched,
			origin: `http://127.0.0.1:${(server.address() as { port: number }).port}`,
			close: () => new Promise<void>((resolve) => server.close(() => resolve())),
		};
	}

	test('a URL-dependent document turns Link clicks into full document loads', async () => {
		const app = await serve('document');
		const browser = await launchBrowser(chromium);
		try {
			const page = await browser.newPage();
			await page.goto(`${app.origin}/`);
			await page.evaluate(() => {
				(window as { beforeClick?: boolean }).beforeClick = true;
			});
			await page.getByText('Next').hover();
			await expect.poll(() => app.fetched).toContain('/next-ssr.js');
			expect(app.fetched).not.toContain('/next-nav.js');
			await page.getByText('Next').click();
			await page.getByText('Next page').waitFor();
			expect(
				await page.evaluate(() => (window as { beforeClick?: boolean }).beforeClick),
			).toBeUndefined();
			expect(app.fetched).not.toContain('/navigation.js');
		} finally {
			await browser.close();
			await app.close();
		}
	});

	test('a route-invariant document keeps Link clicks on client navigation', async () => {
		const app = await serve('client');
		const browser = await launchBrowser(chromium);
		try {
			const page = await browser.newPage();
			await page.goto(`${app.origin}/`);
			await page.getByText('Next').hover();
			await expect.poll(() => app.fetched).toContain('/next-nav.js');
			await page.getByText('Next').click();
			await expect
				.poll(() => page.evaluate(() => document.body.dataset.clientNavigated))
				.toBe('1');
			expect(new URL(page.url()).pathname).toBe('/next');
			expect(app.fetched).toContain('/navigation.js');
		} finally {
			await browser.close();
			await app.close();
		}
	});
});
