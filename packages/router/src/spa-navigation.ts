import {
	buildRouteManifestFromFileIds,
	matchRouteManifest,
	type RouteManifest,
} from './route-manifest.ts';
import {
	MARKLESS_ROUTER_RENDERER_STARTED,
	dispatchRouteUpdate,
	type RouteDocumentModule,
	type RouteUpdate,
} from './route-state.ts';
import { LINK_ATTRIBUTE, REPLACE_ATTRIBUTE, SCROLL_ATTRIBUTE } from './link-attributes.ts';
import type { NavigateEvent, Navigation, NavigationScrollBehavior } from './navigation-api.ts';

const STARTED = '__marklessRouterSpaNavigationStarted';
const LINK_INFO = '__marklessRouterLink';

export type MarklessRouterNavigationRuntime = Pick<Navigation, 'addEventListener' | 'navigate'>;

export interface MarklessRouterNavigationWindow {
	readonly document: Document;
	readonly location: Location;
	navigation?: MarklessRouterNavigationRuntime;
	addEventListener(
		type: 'click',
		listener: (event: MouseEvent) => void,
		options?: boolean | AddEventListenerOptions,
	): void;
}

export interface MarklessRouterNavigationPolyfillModule {
	applyPolyfill(options: {
		readonly interceptEvents: boolean;
		readonly window: MarklessRouterNavigationWindow;
	}): unknown;
}

export interface StartSpaNavigationOptions {
	readonly documentModuleLoader?: () => Promise<unknown>;
	// 'document' when document.tsui renders from the request URL: route changes load a fresh document.
	readonly documentNavigation?: 'client' | 'document';
	readonly loadPolyfill?: () => Promise<MarklessRouterNavigationPolyfillModule>;
	readonly pageModuleLoaders: Record<string, () => Promise<unknown>>;
	readonly preloadRouteModule?: (file: string) => unknown;
	readonly routeFileIds: readonly string[];
	readonly window?: MarklessRouterNavigationWindow;
}

interface NavigationContext {
	readonly documentModuleLoader?: () => Promise<unknown>;
	readonly documentNavigation?: 'client' | 'document';
	readonly manifest: RouteManifest;
	readonly pageModuleLoaders: Record<string, () => Promise<unknown>>;
	readonly preloadRouteModule?: (file: string) => unknown;
	readonly window: MarklessRouterNavigationWindow;
}

// A '#/...' hash is unambiguously a route path (in-page anchors never start
// with '/'), so hash paths are first-class alongside pathnames — no modes. No
// route path starts with two slashes, forward or back.
function hashRoutePath(url: URL): string | undefined {
	return /^#\/(?![/\\])/.test(url.hash) ? url.hash.slice(1) : undefined;
}

// Route-table path for a destination URL: a '#/' hash wins (it is the
// deepest-specified route intent); otherwise the pathname routes.
function routePathname(url: URL, _context?: NavigationContext): string {
	return hashRoutePath(url) ?? url.pathname;
}

// An in-page anchor or the same URL again is not a new page to announce.
function pageAddress(href: string): string {
	const url = new URL(href);
	return url.pathname + url.search + (hashRoutePath(url) === undefined ? '' : url.hash);
}

export async function __marklessRouterStartSpaNavigation(options: StartSpaNavigationOptions) {
	const runtimeWindow = options.window ?? browserWindow();
	const state = runtimeWindow as unknown as Record<string, unknown>;
	if (state[STARTED]) {
		return;
	}
	state[STARTED] = true;

	const context: NavigationContext = {
		documentModuleLoader: options.documentModuleLoader,
		documentNavigation: options.documentNavigation,
		manifest: buildRouteManifestFromFileIds(options.routeFileIds),
		pageModuleLoaders: options.pageModuleLoaders,
		preloadRouteModule: options.preloadRouteModule,
		window: runtimeWindow,
	};
	const navigation = await ensureNavigationRuntime(runtimeWindow, options.loadPolyfill);

	runtimeWindow.addEventListener(
		'click',
		(event) => handleLinkClick(event, context, navigation),
		true,
	);
	navigation.addEventListener('navigate', (event) => {
		handleNavigateEvent(event, context);
	});
	if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
		await import('../../web/src/debug-channel.ts')
			.then((debug) => debug.__marklessDebugRegisterRouter(undefined, 'spa-click-listener'))
			.catch(() => {});
	if (typeof __MARKLESS_DEBUG_ENABLED__ !== 'undefined' && __MARKLESS_DEBUG_ENABLED__)
		await import('../../web/src/debug-channel.ts')
			.then((debug) => debug.__marklessDebugRegisterRouter(undefined, 'navigation-event'))
			.catch(() => {});

	// Deep links land on /#/some/route while the server rendered the shell for
	// the pathname: swap to the hash route on boot.
	{
		const bootUrl = parseSameOriginUrl(
			runtimeWindow.location.href,
			runtimeWindow.location.href,
		);
		const bootHashPath = bootUrl ? hashRoutePath(bootUrl) : undefined;
		if (bootUrl && bootHashPath && matchRouteManifest(bootHashPath, context.manifest)) {
			void renderRoute(bootUrl, context);
		}
	}
}

const pendingPolyfills = new WeakMap<object, Promise<MarklessRouterNavigationRuntime>>();

export async function ensureNavigationRuntime(
	runtimeWindow: MarklessRouterNavigationWindow = browserWindow(),
	loadPolyfill?: () => Promise<MarklessRouterNavigationPolyfillModule>,
) {
	if (runtimeWindow.navigation) return runtimeWindow.navigation;
	let pending = pendingPolyfills.get(runtimeWindow);
	if (!pending) {
		pending = (async () => {
			const { applyPolyfill } = (await (loadPolyfill?.() ??
				import('@virtualstate/navigation'))) as MarklessRouterNavigationPolyfillModule;
			return (runtimeWindow.navigation ??= applyPolyfill({
				interceptEvents: false,
				window: runtimeWindow,
			}) as MarklessRouterNavigationRuntime);
		})();
		pendingPolyfills.set(runtimeWindow, pending);
		pending.catch(() => pendingPolyfills.delete(runtimeWindow));
	}
	return pending;
}

export function handleNavigateEvent(event: NavigateEvent, context: NavigationContext) {
	const url = routeUrl(event, context);
	if (!url) {
		return false;
	}

	const leaving = {
		address: pageAddress(context.window.location.href),
		name: pageName(context.window.document),
	};
	event.intercept({
		focusReset: 'after-transition',
		scroll: navigationScroll(event),
		handler: () => renderRoute(url, context, event.signal, leaving),
	});
	return true;
}

async function renderRoute(
	url: URL,
	context: NavigationContext,
	signal?: AbortSignal,
	leaving?: { readonly address: string; readonly name: string },
) {
	if (signal?.aborted) {
		return;
	}

	const match = matchRouteManifest(routePathname(url, context), context.manifest);
	const loadPageModule = match && context.pageModuleLoaders[match.route.file];
	if (!match || !loadPageModule) {
		if (hashRoutePath(url) !== undefined) warnUnknownHashRoute(url);
		context.window.location.assign(url.href);
		return;
	}

	// Rendering a new page in the browser is allowed; re-running components over existing server HTML is not.
	preloadRouteModule(context, match.route.file);
	const [page, document] = await Promise.all([
		loadPageModule(),
		context.documentModuleLoader?.(),
	]).catch((error: unknown) => {
		// The destination's chunks did not load (a deploy removed them): the server still renders it as a document.
		context.window.location.assign(url.href);
		throw error;
	});
	if (signal?.aborted) {
		return;
	}

	const update: RouteUpdate = {
		document: document as RouteDocumentModule | undefined,
		page: page as never,
		route: {
			file: match.route.file,
			params: match.params,
			status: 200,
			url: url.href,
		},
		signal,
	};

	// D8 navigation transitions: the renderer holds the outgoing page until
	// the destination settles or the deadline passes, so the navigation's
	// intercept handler must finish at the real swap commit (after-transition
	// focus/scroll then applies to the committed page). Awaiting is safe only
	// when a renderer is actually listening on this document.
	const rendererStarted =
		(context.window.document as unknown as Record<string, unknown>)[
			MARKLESS_ROUTER_RENDERER_STARTED
		] === true;
	if (!rendererStarted) {
		dispatchRouteUpdate(context.window.document, update);
		return;
	}
	await new Promise<void>((resolve) => {
		dispatchRouteUpdate(context.window.document, { ...update, onRendered: resolve });
	});
	if (
		leaving &&
		!signal?.aborted &&
		pageAddress(context.window.location.href) !== leaving.address
	)
		announcePage(context.window.document, leaving.name);
}

// A '#/...' URL cannot fall back to a server document load (assigning a hash
// URL never leaves the page), so a hash navigation that matches no route is a
// DEAD navigation. Say so loudly in dev instead of silently doing nothing.
function warnUnknownHashRoute(url: URL): void {
	if (!import.meta.env?.DEV) return;
	console.error(
		`MARKLESS_ROUTER_UNKNOWN_HASH_ROUTE: Navigation to "${url.hash}" matched no route file. ` +
			'Hash URLs cannot fall back to a server document load, so this navigation does nothing. ' +
			`Add a page for "${url.hash.slice(1)}" or fix the link href.`,
	);
}

function handleLinkClick(
	event: MouseEvent,
	context: NavigationContext,
	navigation: MarklessRouterNavigationRuntime,
) {
	if (
		event.defaultPrevented ||
		event.button !== 0 ||
		event.metaKey ||
		event.altKey ||
		event.ctrlKey ||
		event.shiftKey
	) {
		return;
	}

	const anchor = sourceAnchor(event);
	if (!anchor || !anchor.hasAttribute(LINK_ATTRIBUTE) || !isEligibleLink(anchor)) {
		return;
	}

	const url = parseSameOriginUrl(anchor.href, context.window.location.href);
	const match = url && matchRouteManifest(routePathname(url, context), context.manifest);
	if (!url || !match || (context.documentNavigation === 'document' && !hashRoutePath(url))) {
		return;
	}

	preloadRouteModule(context, match.route.file);
	event.preventDefault();
	navigation.navigate(url.href, {
		// As a browser does, a link to the very address shown adds no entry.
		history:
			anchor.hasAttribute(REPLACE_ATTRIBUTE) || url.href === context.window.location.href
				? 'replace'
				: 'push',
		info: {
			[LINK_INFO]: true,
			scroll: anchor.getAttribute(SCROLL_ATTRIBUTE) === 'manual' ? 'manual' : undefined,
		},
	});
}

function preloadRouteModule(context: NavigationContext, file: string): void {
	try {
		context.preloadRouteModule?.(file);
	} catch {
		// Route preloads are opportunistic; navigation still imports the route module.
	}
}

function routeUrl(event: NavigateEvent, context: NavigationContext) {
	const destination = parseSameOriginUrl(event.destination.url, context.window.location.href);
	// A hash change toward a '#/...' route path is a route navigation (hash apps
	// navigate with plain anchors, so link info is not required); any other hash
	// change is an in-page anchor and stays with the browser.
	const hashRouteNavigation =
		event.hashChange === true && !!destination && hashRoutePath(destination) !== undefined;
	if (
		(!isMarklessRouterNavigation(event) && !hashRouteNavigation) ||
		(context.documentNavigation === 'document' && !hashRouteNavigation) ||
		event.canIntercept === false ||
		event.navigationType === 'reload' ||
		(event.hashChange && !hashRouteNavigation) ||
		event.downloadRequest != null ||
		event.formData != null
	) {
		return undefined;
	}

	const matched =
		destination && matchRouteManifest(routePathname(destination), context.manifest)
			? destination
			: undefined;
	// The browser default for an unmatched hash change is a scroll no-op:
	// without this diagnostic an unknown '#/...' route is a silent dead nav.
	if (!matched && hashRouteNavigation && destination) warnUnknownHashRoute(destination);
	return matched;
}

function isMarklessRouterNavigation(event: NavigateEvent) {
	const info = event.info as Record<string, unknown> | undefined;
	return info?.[LINK_INFO] === true || event.navigationType === 'traverse';
}

function navigationScroll(event: NavigateEvent): NavigationScrollBehavior {
	const info = event.info as Record<string, unknown> | undefined;
	return info?.[LINK_INFO] === true && info.scroll === 'manual' ? 'manual' : 'after-transition';
}

function parseSameOriginUrl(href: string, base: string) {
	try {
		const current = new URL(base);
		const url = new URL(href, current);
		return url.origin === current.origin ? url : undefined;
	} catch {
		return undefined;
	}
}

function sourceAnchor(event: Event) {
	const target = (event.composedPath?.()[0] ?? event.target) as
		| {
				readonly closest?: (selector: string) => Element | null;
				readonly parentElement?: {
					readonly closest?: (selector: string) => Element | null;
				} | null;
		  }
		| null
		| undefined;

	return (target?.closest?.('a[href]') ?? target?.parentElement?.closest?.('a[href]')) as
		| HTMLAnchorElement
		| null
		| undefined;
}

function isEligibleLink(anchor: HTMLAnchorElement) {
	const target = anchor.getAttribute('target');
	return (
		(!target || target === '_self') &&
		!anchor.hasAttribute('download') &&
		!anchor.relList?.contains('external')
	);
}

function browserWindow(): MarklessRouterNavigationWindow {
	return window as unknown as MarklessRouterNavigationWindow;
}

// Tells screen readers which page a client render landed on, as Next.js's route announcer does.
// vite/entries/fragment-entry.ts carries a copy: one shared module would add a file to every navigation's fetches.
type Announcer = { readonly region: HTMLElement; timer?: number };
const ANNOUNCER = '__marklessRouteAnnouncer';

function pageName(d: Document): string {
	if (d.title) return d.title;
	const heading = d.querySelector?.('h1') as HTMLElement | null | undefined;
	return heading?.innerText || heading?.textContent || '';
}

function announcePage(d: Document, leftName: string): void {
	const body = d.body;
	const w = d.defaultView;
	if (!body || !w) return;
	const slot = d as unknown as Record<string, Announcer | undefined>;
	let announcer = slot[ANNOUNCER];
	// A pending announcement names the page being left.
	if (announcer) w.clearTimeout(announcer.timer);
	const name = pageName(d);
	if (!name || name === leftName) return;
	if (!announcer) {
		const host = d.createElement('markless-route-announcer');
		host.style.cssText = 'position:absolute';
		const region = d.createElement('div');
		region.setAttribute('aria-live', 'assertive');
		region.setAttribute('role', 'alert');
		region.style.cssText =
			'position:absolute;border:0;height:1px;margin:-1px;padding:0;width:1px;clip:rect(0 0 0 0);overflow:hidden;white-space:nowrap;word-wrap:normal';
		host.attachShadow({ mode: 'open' }).append(region);
		slot[ANNOUNCER] = announcer = { region };
	}
	const { region } = announcer;
	const host = (region.getRootNode() as ShadowRoot).host;
	if (host.isConnected) {
		region.textContent = name;
		return;
	}
	// Screen readers may skip text a live region is inserted with, so the text lands once the region is in place.
	region.textContent = '';
	body.append(host);
	announcer.timer = w.setTimeout(() => (region.textContent = name), 100);
}
