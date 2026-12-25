import { createServer } from 'node:http';
import { chromium } from '@playwright/test';
import type { Plugin } from 'vite';
import { describe, expect, test } from 'vitest';
import { documentHandlerError, documentHeadCarriesText, documentNavigationFor } from '../../src/vite/document-navigation.ts';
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
		const serverSource = load.call(
			{} as never,
			'\0virtual:markless-router/server-entry',
		) as string;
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
		expect(documentHandlerError(source, '/app/document.tsrx')).toMatch(
			/^MARKLESS_ROUTER_DOCUMENT_HANDLERS_UNSUPPORTED: \/app\/document\.tsrx sets onClick on <body>/,
		);
		expect(
			documentHandlerError(
				source.replace('<body onClick', '<body><div onKeyDown').replace('{children}</body>', '{children}</div></body>'),
				'/app/document.tsrx',
			),
		).toContain('sets onKeyDown on <div>');
	});

	test('passes a document without handlers', () => {
		expect(
			documentHandlerError(
				'export default function Document({ children }) @{ <html><body class="x">{children}</body></html> }',
				'/app/document.tsrx',
			),
		).toBeUndefined();
		expect(documentHandlerError(undefined, '/app/document.tsrx')).toBeUndefined();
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
				'pages/index.tsrx': ['/index-ssr.js'],
				'pages/next.tsrx': ['/next-ssr.js'],
			},
			routeModulePreloads: {
				'pages/index.tsrx': ['/index-nav.js'],
				'pages/next.tsrx': ['/next-nav.js'],
			},
			pageModuleLoaders: {
				'pages/index.tsrx': async () => ({
					default: {
						renderSsr: () => ({
							html: '<a href="/next" data-markless-router-link>Next</a>',
						}),
					},
				}),
				'pages/next.tsrx': async () => ({
					default: { renderSsr: () => ({ html: '<h1>Next page</h1>' }) },
				}),
			},
			routeFileIds: ['/pages/index.tsrx', '/pages/next.tsrx'],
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
