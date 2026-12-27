import { buildRouteManifestFromFileIds } from '../src/route-manifest.ts';
import { describe, expect, it, vi } from 'vitest';
import {
	__marklessRouterStartSpaNavigation,
	ensureNavigationRuntime,
	handleNavigateEvent,
	type MarklessRouterNavigationWindow,
} from '../src/spa-navigation.ts';
import { MARKLESS_ROUTER_ROUTE_EVENT } from '../src/route-state.ts';

describe('SPA navigation', () => {
	it('renders the next route from the client page module graph', async () => {
		const document = new EventTarget() as Document;
		let update: CustomEvent['detail'];
		document.addEventListener(MARKLESS_ROUTER_ROUTE_EVENT, (event) => {
			update = (event as CustomEvent).detail;
		});
		const context = {
			documentModuleLoader: async () => ({ default: component('document') }),
			manifest: {
				routes: [
					{
						file: 'pages/about.tsui',
						params: [],
						pathname: '/about',
						pattern: '/about',
					},
				],
				statusPages: {},
			},
			pageModuleLoaders: {
				'pages/about.tsui': async () => ({ default: component('about') }),
			},
			window: {
				document,
				location: { href: 'http://marklessrouter.test/' },
			},
		};
		const event = navigateEvent('http://marklessrouter.test/about', {
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(event, context as never)).toBe(true);
		await event.intercepted?.handler();

		expect(update?.route).toEqual({
			file: 'pages/about.tsui',
			params: {},
			status: 200,
			url: 'http://marklessrouter.test/about',
		});
		expect(update?.page.default()).toBe('about');
		expect(update?.document.default()).toBe('document');
	});

	it('loads the destination as a document when its page chunk does not load', async () => {
		const gone = new TypeError(
			'Failed to fetch dynamically imported module: http://marklessrouter.test/build/chunk-x.js',
		);
		const assign = vi.fn();
		const route = aboutRouteContext();
		const context = {
			...route,
			pageModuleLoaders: { 'pages/about.tsui': () => Promise.reject(gone) },
			window: { ...route.window, location: { href: 'http://marklessrouter.test/', assign } },
		};
		const event = navigateEvent('http://marklessrouter.test/about', {
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(event, context as never)).toBe(true);
		await expect(event.intercepted!.handler()).rejects.toBe(gone);
		expect(assign).toHaveBeenCalledExactlyOnceWith('http://marklessrouter.test/about');
	});

	it('does not intercept routes outside the page manifest', () => {
		const context = {
			manifest: { routes: [], statusPages: {} },
			pageModuleLoaders: {},
			window: {
				document: new EventTarget(),
				location: { href: 'http://marklessrouter.test/' },
			},
		};
		const event = navigateEvent('http://marklessrouter.test/file.pdf', {
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(event, context as never)).toBe(false);
		expect(event.intercepted).toBeUndefined();
	});

	it('does not intercept regular browser route navigations', () => {
		const context = {
			manifest: {
				routes: [
					{
						file: 'pages/about.tsui',
						params: [],
						pathname: '/about',
						pattern: '/about',
					},
				],
				statusPages: {},
			},
			pageModuleLoaders: {},
			window: {
				document: new EventTarget(),
				location: { href: 'http://marklessrouter.test/' },
			},
		};
		const event = navigateEvent('http://marklessrouter.test/about');

		expect(handleNavigateEvent(event, context as never)).toBe(false);
		expect(event.intercepted).toBeUndefined();
	});

	it('uses the Navigation API runtime once and wires route discovery', async () => {
		const listeners: Record<string, (event: NavigateEvent) => void> = {};
		const runtimeWindow = {
			addEventListener() {},
			document: new EventTarget(),
			location: { href: 'http://marklessrouter.test/' },
			navigation: {
				addEventListener(type: string, listener: (event: NavigateEvent) => void) {
					listeners[type] = listener;
				},
				navigate() {},
			},
		} as unknown as MarklessRouterNavigationWindow;

		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {
				'pages/index.tsui': async () => ({ default: component('home') }),
			},
			routeFileIds: ['/pages/index.tsui'],
			window: runtimeWindow,
		});
		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {},
			routeFileIds: [],
			window: runtimeWindow,
		});

		expect(listeners.navigate).toEqual(expect.any(Function));
	});

	it('prevents browser reloads for internal Link anchors', async () => {
		let clickListener: ((event: MouseEvent) => void) | undefined;
		let navigated:
			| {
					readonly url: string;
					readonly options: {
						readonly history?: string;
						readonly info?: Record<string, unknown>;
					};
			  }
			| undefined;
		const runtimeWindow = {
			addEventListener(type: string, listener: (event: MouseEvent) => void) {
				if (type === 'click') {
					clickListener = listener;
				}
			},
			document: new EventTarget(),
			location: { href: 'http://marklessrouter.test/' },
			navigation: {
				addEventListener() {},
				navigate(
					url: string,
					options: {
						readonly history?: string;
						readonly info?: Record<string, unknown>;
					},
				) {
					navigated = { url, options };
				},
			},
		} as unknown as MarklessRouterNavigationWindow;
		const anchor = testAnchor('http://marklessrouter.test/about', {
			link: true,
		});

		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {
				'pages/about.tsui': async () => ({ default: component('about') }),
			},
			routeFileIds: ['/pages/about.tsui'],
			window: runtimeWindow,
		});

		const event = clickEvent(anchor);
		clickListener?.(event as never);

		expect(event.prevented).toBe(true);
		expect(navigated).toEqual({
			url: 'http://marklessrouter.test/about',
			options: {
				history: 'push',
				info: {
					__marklessRouterLink: true,
					scroll: undefined,
				},
			},
		});
	});

	it('starts route modulepreload work before navigating internal Link anchors', async () => {
		const preloadedRoutes: string[] = [];
		const { clickListener, navigatedUrls, runtimeWindow } = clickNavigationRuntime();

		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {
				'pages/about.tsui': async () => ({ default: component('about') }),
			},
			preloadRouteModule(file) {
				preloadedRoutes.push(file);
			},
			routeFileIds: ['/pages/about.tsui'],
			window: runtimeWindow,
		});

		const event = clickEvent(
			testAnchor('http://marklessrouter.test/about', {
				link: true,
			}),
		);
		clickListener()?.(event as never);

		expect(preloadedRoutes).toEqual(['pages/about.tsui']);
		expect(navigatedUrls.map((navigation) => navigation.url)).toEqual([
			'http://marklessrouter.test/about',
		]);
	});

	it('leaves regular anchors to the browser', async () => {
		let clickListener: ((event: MouseEvent) => void) | undefined;
		let navigatedUrl: string | undefined;
		const runtimeWindow = {
			addEventListener(type: string, listener: (event: MouseEvent) => void) {
				if (type === 'click') {
					clickListener = listener;
				}
			},
			document: new EventTarget(),
			location: { href: 'http://marklessrouter.test/' },
			navigation: {
				addEventListener() {},
				navigate(url: string) {
					navigatedUrl = url;
				},
			},
		} as unknown as MarklessRouterNavigationWindow;
		const anchor = testAnchor('http://marklessrouter.test/about');

		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {
				'pages/about.tsui': async () => ({ default: component('about') }),
			},
			routeFileIds: ['/pages/about.tsui'],
			window: runtimeWindow,
		});

		const event = clickEvent(anchor);
		clickListener?.(event as never);

		expect(event.prevented).toBe(false);
		expect(navigatedUrl).toBeUndefined();
	});

	it('finds anchors when the click target is nested inside the link', async () => {
		let clickListener: ((event: MouseEvent) => void) | undefined;
		let navigatedUrl: string | undefined;
		const runtimeWindow = {
			addEventListener(type: string, listener: (event: MouseEvent) => void) {
				if (type === 'click') {
					clickListener = listener;
				}
			},
			document: new EventTarget(),
			location: { href: 'http://marklessrouter.test/' },
			navigation: {
				addEventListener() {},
				navigate(url: string) {
					navigatedUrl = url;
				},
			},
		} as unknown as MarklessRouterNavigationWindow;
		const anchor = testAnchor('http://marklessrouter.test/about', {
			link: true,
		});
		const textTarget = {
			parentElement: {
				closest: () => anchor,
			},
		};

		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {
				'pages/about.tsui': async () => ({ default: component('about') }),
			},
			routeFileIds: ['/pages/about.tsui'],
			window: runtimeWindow,
		});

		const event = clickEvent(textTarget);
		clickListener?.(event as never);

		expect(event.prevented).toBe(true);
		expect(navigatedUrl).toBe('http://marklessrouter.test/about');
	});

	it('leaves ineligible Link clicks to the browser', async () => {
		const cases: Array<{
			readonly anchor: ReturnType<typeof testAnchor>;
			readonly event?: ClickEventOptions;
			readonly name: string;
		}> = [
			{
				anchor: testAnchor('https://external.test/about', { link: true }),
				name: 'external origin',
			},
			{
				anchor: testAnchor('http://marklessrouter.test/about', {
					link: true,
					target: '_blank',
				}),
				name: 'target',
			},
			{
				anchor: testAnchor('http://marklessrouter.test/about', {
					download: true,
					link: true,
				}),
				name: 'download',
			},
			{
				anchor: testAnchor('http://marklessrouter.test/about', {
					link: true,
					relExternal: true,
				}),
				name: 'rel external',
			},
			{
				anchor: testAnchor('http://marklessrouter.test/about', { link: true }),
				event: { metaKey: true },
				name: 'modifier key',
			},
			{
				anchor: testAnchor('http://marklessrouter.test/about', { link: true }),
				event: { button: 1 },
				name: 'non-primary click',
			},
		];

		for (const testCase of cases) {
			const { clickListener, navigatedUrls } = await startClickNavigation();

			const event = clickEvent(testCase.anchor, testCase.event);
			clickListener()?.(event as never);

			expect(event.prevented, testCase.name).toBe(false);
			expect(navigatedUrls, testCase.name).toEqual([]);
		}
	});

	it('passes replace and manual scroll options to the Navigation API', async () => {
		const { clickListener, navigatedUrls } = await startClickNavigation();
		const anchor = testAnchor('http://marklessrouter.test/about', {
			link: true,
			replace: true,
			scroll: 'manual',
		});

		const event = clickEvent(anchor);
		clickListener()?.(event as never);

		expect(event.prevented).toBe(true);
		expect(navigatedUrls).toEqual([
			{
				options: {
					history: 'replace',
					info: {
						__marklessRouterLink: true,
						scroll: 'manual',
					},
				},
				url: 'http://marklessrouter.test/about',
			},
		]);
	});

	it('leaves route Links to a full document load when the document renders from the URL', async () => {
		const runtime = clickNavigationRuntime();
		await __marklessRouterStartSpaNavigation({
			documentNavigation: 'document',
			pageModuleLoaders: {
				'pages/about.tsui': async () => ({ default: component('about') }),
			},
			routeFileIds: ['/pages/about.tsui'],
			window: runtime.runtimeWindow,
		});

		const event = clickEvent(testAnchor('http://marklessrouter.test/about', { link: true }));
		runtime.clickListener()?.(event as never);

		expect(event.prevented).toBe(false);
		expect(runtime.navigatedUrls).toEqual([]);
	});

	it('does not intercept route navigations when the document renders from the URL', () => {
		const context = { ...aboutRouteContext(), documentNavigation: 'document' };
		const linkEvent = navigateEvent('http://marklessrouter.test/about', {
			info: { __marklessRouterLink: true },
		});
		const traverseEvent = navigateEvent('http://marklessrouter.test/about', {
			navigationType: 'traverse',
		});

		expect(handleNavigateEvent(linkEvent, context as never)).toBe(false);
		expect(handleNavigateEvent(traverseEvent, context as never)).toBe(false);
		expect(linkEvent.intercepted).toBeUndefined();
	});

	it('keeps hash routes client-side when the document renders from the URL', () => {
		const context = { ...aboutRouteContext(), documentNavigation: 'document' };
		const event = navigateEvent('http://marklessrouter.test/#/about', { hashChange: true });

		expect(handleNavigateEvent(event, context as never)).toBe(true);
	});

	it('enhances back and forward traverse events for known routes', async () => {
		const document = new EventTarget() as Document;
		let update: CustomEvent['detail'];
		document.addEventListener(MARKLESS_ROUTER_ROUTE_EVENT, (event) => {
			update = (event as CustomEvent).detail;
		});
		const context = aboutRouteContext({ document });
		const event = navigateEvent('http://marklessrouter.test/about', {
			navigationType: 'traverse',
		});

		expect(handleNavigateEvent(event, context as never)).toBe(true);
		await event.intercepted?.handler();

		expect(update?.route).toEqual({
			file: 'pages/about.tsui',
			params: {},
			status: 200,
			url: 'http://marklessrouter.test/about',
		});
	});

	it('leaves hash-only navigations to the platform', () => {
		const context = aboutRouteContext();
		const event = navigateEvent('http://marklessrouter.test/about#section', {
			hashChange: true,
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(event, context as never)).toBe(false);
		expect(event.intercepted).toBeUndefined();
	});

	it('passes platform scroll and focus behavior to intercepted navigations', () => {
		const context = aboutRouteContext();
		const defaultEvent = navigateEvent('http://marklessrouter.test/about', {
			info: { __marklessRouterLink: true },
		});
		const manualScrollEvent = navigateEvent('http://marklessrouter.test/about', {
			info: { __marklessRouterLink: true, scroll: 'manual' },
		});

		expect(handleNavigateEvent(defaultEvent, context as never)).toBe(true);
		expect(handleNavigateEvent(manualScrollEvent, context as never)).toBe(true);

		expect(defaultEvent.intercepted).toMatchObject({
			focusReset: 'after-transition',
			scroll: 'after-transition',
		});
		expect(manualScrollEvent.intercepted).toMatchObject({
			focusReset: 'after-transition',
			scroll: 'manual',
		});
	});

	it('does not commit stale route updates after navigation abort', async () => {
		const document = new EventTarget() as Document;
		const updates: CustomEvent['detail'][] = [];
		document.addEventListener(MARKLESS_ROUTER_ROUTE_EVENT, (event) => {
			updates.push((event as CustomEvent).detail);
		});
		const slowPage = deferred<{ default: () => string }>();
		const slowAbort = new AbortController();
		const context = {
			manifest: {
				routes: [
					{
						file: 'pages/slow.tsui',
						params: [],
						pathname: '/slow',
						pattern: '/slow',
					},
					{
						file: 'pages/fast.tsui',
						params: [],
						pathname: '/fast',
						pattern: '/fast',
					},
				],
				statusPages: {},
			},
			pageModuleLoaders: {
				'pages/fast.tsui': async () => ({ default: component('fast') }),
				'pages/slow.tsui': () => slowPage.promise,
			},
			window: {
				document,
				location: { href: 'http://marklessrouter.test/' },
			},
		};
		const slowEvent = navigateEvent('http://marklessrouter.test/slow', {
			info: { __marklessRouterLink: true },
			signal: slowAbort.signal,
		});
		const fastEvent = navigateEvent('http://marklessrouter.test/fast', {
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(slowEvent, context as never)).toBe(true);
		const slowNavigation = slowEvent.intercepted?.handler();
		slowAbort.abort();
		expect(handleNavigateEvent(fastEvent, context as never)).toBe(true);
		await fastEvent.intercepted?.handler();
		slowPage.resolve({ default: component('slow') });
		await slowNavigation;

		expect(updates.map((update) => update.route.file)).toEqual(['pages/fast.tsui']);
	});

	it('leaves status-page fallback paths to document navigation', () => {
		const context = aboutRouteContext({
			statusPages: {
				notFound: 'pages/404.tsui',
			},
		});
		const event = navigateEvent('http://marklessrouter.test/missing', {
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(event, context as never)).toBe(false);
		expect(event.intercepted).toBeUndefined();
	});
});

function navigateEvent(
	url: string,
	options: {
		readonly hashChange?: boolean;
		readonly info?: Record<string, unknown>;
		readonly navigationType?: NavigationType;
		readonly signal?: AbortSignal;
	} = {},
) {
	return {
		canIntercept: true,
		destination: { url },
		downloadRequest: null,
		formData: null,
		hashChange: options.hashChange ?? false,
		info: options.info,
		intercepted: undefined as
			| {
					readonly focusReset?: string;
					readonly handler: () => Promise<void>;
					readonly scroll?: string;
			  }
			| undefined,
		navigationType: options.navigationType ?? 'push',
		signal: options.signal ?? new AbortController().signal,
		intercept(interceptOptions: {
			readonly focusReset?: string;
			readonly handler: () => Promise<void>;
			readonly scroll?: string;
		}) {
			this.intercepted = interceptOptions;
		},
	};
}

function clickEvent(target: unknown, options: ClickEventOptions = {}) {
	return {
		altKey: options.altKey ?? false,
		button: options.button ?? 0,
		ctrlKey: options.ctrlKey ?? false,
		defaultPrevented: options.defaultPrevented ?? false,
		metaKey: options.metaKey ?? false,
		prevented: false,
		shiftKey: options.shiftKey ?? false,
		target,
		preventDefault() {
			this.prevented = true;
		},
	};
}

function testAnchor(
	href: string,
	options: {
		readonly download?: boolean;
		readonly link?: boolean;
		readonly relExternal?: boolean;
		readonly replace?: boolean;
		readonly scroll?: string;
		readonly target?: string;
	} = {},
) {
	const anchor = {
		href,
		relList: {
			contains: (rel: string) => rel === 'external' && options.relExternal === true,
		},
		closest: () => anchor,
		getAttribute(name: string) {
			if (name === 'target') {
				return options.target ?? null;
			}
			if (name === 'data-markless-router-scroll') {
				return options.scroll;
			}
			return undefined;
		},
		hasAttribute(name: string) {
			return (
				(options.link === true && name === 'data-markless-router-link') ||
				(options.replace === true && name === 'data-markless-router-replace') ||
				(options.download === true && name === 'download')
			);
		},
	};
	return anchor;
}

interface ClickEventOptions {
	readonly altKey?: boolean;
	readonly button?: number;
	readonly ctrlKey?: boolean;
	readonly defaultPrevented?: boolean;
	readonly metaKey?: boolean;
	readonly shiftKey?: boolean;
}

async function startClickNavigation() {
	const runtime = clickNavigationRuntime();
	await __marklessRouterStartSpaNavigation({
		pageModuleLoaders: {
			'pages/about.tsui': async () => ({ default: component('about') }),
		},
		routeFileIds: ['/pages/about.tsui'],
		window: runtime.runtimeWindow,
	});
	return runtime;
}

function clickNavigationRuntime() {
	let clickListener: ((event: MouseEvent) => void) | undefined;
	const navigatedUrls: Array<{
		readonly options?: {
			readonly history?: string;
			readonly info?: Record<string, unknown>;
		};
		readonly url: string;
	}> = [];
	const runtimeWindow = {
		addEventListener(type: string, listener: (event: MouseEvent) => void) {
			if (type === 'click') {
				clickListener = listener;
			}
		},
		document: new EventTarget(),
		location: { href: 'http://marklessrouter.test/' },
		navigation: {
			addEventListener() {},
			navigate(
				url: string,
				options?: {
					readonly history?: string;
					readonly info?: Record<string, unknown>;
				},
			) {
				navigatedUrls.push({ options, url });
			},
		},
	} as unknown as MarklessRouterNavigationWindow;

	return {
		clickListener: () => clickListener,
		navigatedUrls,
		runtimeWindow,
	};
}

function aboutRouteContext(
	options: {
		readonly document?: Document;
		readonly statusPages?: Record<string, string>;
	} = {},
) {
	return {
		manifest: {
			routes: [
				{
					file: 'pages/about.tsui',
					params: [],
					pathname: '/about',
					pattern: '/about',
				},
			],
			statusPages: options.statusPages ?? {},
		},
		pageModuleLoaders: {
			'pages/about.tsui': async () => ({ default: component('about') }),
		},
		window: {
			document: options.document ?? new EventTarget(),
			location: { href: 'http://marklessrouter.test/' },
		},
	};
}

function component(name: string) {
	return () => name;
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((resolvePromise) => {
		resolve = resolvePromise;
	});
	return { promise, resolve };
}

describe('hash mode', () => {
	it('intercepts hashChange navigation to a matching hash route and renders it', async () => {
		const document = new EventTarget() as Document;
		let update: CustomEvent['detail'];
		document.addEventListener(MARKLESS_ROUTER_ROUTE_EVENT, (event) => {
			update = (event as CustomEvent).detail;
		});
		const context = {
			mode: 'hash',
			documentModuleLoader: async () => ({ default: component('document') }),
			manifest: buildRouteManifestFromFileIds([
				'pages/index.tsui',
				'pages/r/[repo]/issues.tsui',
			]),
			pageModuleLoaders: {
				'pages/r/[repo]/issues.tsui': async () => ({ default: component('issues') }),
			},
			window: {
				document,
				location: { href: 'http://marklessrouter.test/#/' },
			},
		};
		const event = navigateEvent('http://marklessrouter.test/#/r/alpha/issues', {
			hashChange: true,
			info: { __marklessRouterLink: true },
		});

		expect(handleNavigateEvent(event, context as never)).toBe(true);
		await event.intercepted?.handler();
		expect(update?.route).toMatchObject({
			file: 'pages/r/[repo]/issues.tsui',
			params: { repo: 'alpha' },
		});
	});

	it('renders a hash deep link client-side on boot without fetching the route path', async () => {
		// Landing on /#/r/x serves the '/' shell: boot must dispatch a client
		// route update for the hash route — never a server document round trip.
		const document = new EventTarget() as Document;
		let update: CustomEvent['detail'];
		document.addEventListener(MARKLESS_ROUTER_ROUTE_EVENT, (event) => {
			update = (event as CustomEvent).detail;
		});
		const fetchedPaths: string[] = [];
		const runtimeWindow = {
			addEventListener() {},
			document,
			fetch: async (path: string) => {
				fetchedPaths.push(path);
				return { ok: true, text: async () => '<html>ssr</html>' };
			},
			location: { href: 'http://marklessrouter.test/#/r/alpha/issues' },
			navigation: {
				addEventListener() {},
				navigate() {},
			},
		} as unknown as MarklessRouterNavigationWindow;

		await __marklessRouterStartSpaNavigation({
			pageModuleLoaders: {
				'pages/r/[repo]/issues.tsui': async () => ({ default: component('issues') }),
			},
			routeFileIds: ['/pages/index.tsui', '/pages/r/[repo]/issues.tsui'],
			window: runtimeWindow,
		});
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(fetchedPaths).toEqual([]);
		expect(update?.route).toMatchObject({
			file: 'pages/r/[repo]/issues.tsui',
			params: { repo: 'alpha' },
		});
		expect(update?.page.default()).toBe('issues');
	});

	it('intercepts plain-anchor hashChange (no link info) to a matching route', () => {
		const context = {
			mode: 'hash',
			documentModuleLoader: async () => ({}),
			manifest: buildRouteManifestFromFileIds([
				'pages/index.tsui',
				'pages/r/[repo]/issues.tsui',
			]),
			pageModuleLoaders: {},
			window: {
				document: new EventTarget(),
				location: { href: 'http://marklessrouter.test/#/' },
			},
		};
		const event = navigateEvent('http://marklessrouter.test/#/r/alpha/issues', {
			hashChange: true,
		});
		expect(handleNavigateEvent(event, context as never)).toBe(true);
	});

	it('does not intercept hashChange to a non-matching hash', () => {
		const context = {
			mode: 'hash',
			documentModuleLoader: async () => ({}),
			manifest: buildRouteManifestFromFileIds(['pages/index.tsui']),
			pageModuleLoaders: {},
			window: {
				document: new EventTarget(),
				location: { href: 'http://marklessrouter.test/#/' },
			},
		};
		const event = navigateEvent('http://marklessrouter.test/#/nowhere', {
			hashChange: true,
			info: { __marklessRouterLink: true },
		});
		expect(handleNavigateEvent(event, context as never)).toBe(false);
	});

	it('takes a hash with two leading slashes for no route, also beside a catch-all page', () => {
		const context = {
			mode: 'hash',
			documentModuleLoader: async () => ({}),
			manifest: buildRouteManifestFromFileIds(['pages/index.tsui', 'pages/[...all].tsui']),
			pageModuleLoaders: { 'pages/[...all].tsui': async () => ({}) },
			window: {
				document: new EventTarget(),
				location: { href: 'http://marklessrouter.test/' },
			},
		};
		for (const hash of ['#//nowhere/x', '#/\\nowhere'])
			expect(
				handleNavigateEvent(navigateEvent(`http://marklessrouter.test/${hash}`, { hashChange: true }), context as never),
			).toBe(false);
	});

	// T110 part C: a '#/...' navigation that matches no route cannot fall back
	// to a server document load (location.assign on a hash URL is a no-op), so
	// silence here is a dead nav. Dev mode must say so loudly.
	it('emits a loud dev diagnostic when a hash navigation matches no route', () => {
		const errors: unknown[][] = [];
		const originalError = console.error;
		console.error = (...args: unknown[]) => {
			errors.push(args);
		};
		try {
			const context = {
				documentModuleLoader: async () => ({}),
				manifest: buildRouteManifestFromFileIds(['pages/index.tsui']),
				pageModuleLoaders: {},
				window: {
					document: new EventTarget(),
					location: { href: 'http://marklessrouter.test/#/' },
				},
			};
			const event = navigateEvent('http://marklessrouter.test/#/nowhere', {
				hashChange: true,
				info: { __marklessRouterLink: true },
			});
			expect(handleNavigateEvent(event, context as never)).toBe(false);
		} finally {
			console.error = originalError;
		}

		const flattened = errors.flat().map(String).join('\n');
		expect(flattened).toContain('MARKLESS_ROUTER_UNKNOWN_HASH_ROUTE');
		expect(flattened).toContain('#/nowhere');
	});

	it('path mode default: hashChange stays not intercepted', () => {
		const context = aboutRouteContext();
		const event = navigateEvent('http://marklessrouter.test/about#anchor', {
			hashChange: true,
			info: { __marklessRouterLink: true },
		});
		expect(handleNavigateEvent(event, context as never)).toBe(false);
	});
});

it('a lazily fetched navigation polyfill is applied once for concurrent callers', async () => {
	let release!: () => void;
	const fetched = new Promise<void>((resolve) => (release = resolve));
	let applied = 0;
	const loadPolyfill = async () => {
		await fetched;
		return { applyPolyfill: () => ({ instance: ++applied }) };
	};
	const runtimeWindow = {} as Parameters<typeof ensureNavigationRuntime>[0];
	const first = ensureNavigationRuntime(runtimeWindow, loadPolyfill as never);
	const second = ensureNavigationRuntime(runtimeWindow);
	release();
	expect(await first).toBe(await second);
	expect(applied).toBe(1);
	expect(await ensureNavigationRuntime(runtimeWindow)).toBe(await first);
});
