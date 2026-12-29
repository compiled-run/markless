import { htmlRender, linkRender } from './component-renders.ts';
import { PREFETCH_LINK_CHOICES, type PrefetchLinkChoice } from './link-attributes.ts';
import { IN_PLACE_LOCATION_HEADER, IN_PLACE_REQUEST_HEADER } from '@markless/web/fns/in-place-headers';
import { rememberRequestLocals } from './request-locals.ts';

export {
	buildRouteManifestFromFileIds,
	matchRouteManifest,
	normalizeRequestPathname,
	normalizeRouteFileId,
} from './route-manifest.ts';
export type {
	RouteManifest,
	RouteManifestMatch,
	RouteManifestParam,
	RouteManifestRoute,
	RouteManifestStatusPages,
} from './route-manifest.ts';
export { normalizeRequestFileId, requestFileRoute } from './request-files.ts';
export type {
	ApiRequestFileCache,
	ApiRequestFileMethod,
	ApiRequestFileRoute,
	RequestFileDefaultExport,
	RequestFileDiagnostic,
	RequestFileDiagnosticCode,
	RequestFileParam,
	RequestFileParseResult,
	RequestFileRoute,
} from './request-files.ts';
export { __marklessFolderHref } from './folder-href.ts';
export { navigate } from './navigate.ts';
export type { NavigateOptions } from './navigate.ts';
export {
	MARKLESS_ROUTER_RENDERED_EVENT,
	MARKLESS_ROUTER_ROUTE_EVENT,
	dispatchRouteUpdate,
	routePageProps,
} from './route-state.ts';
export type {
	RouteDocumentModule,
	RoutePageModule,
	RouteState,
	RouteUpdate,
} from './route-state.ts';

export interface PageProps<
	Params extends object = Readonly<Record<string, string>>,
	Locals extends object = AppLocals,
> {
	/**
	 * The request and the response being written, the same object API routes and middleware get.
	 * It exists only while the page renders on the server: the compiler refuses any read of it from
	 * code that runs in the browser. Set `http.response.status` and `http.response.headers` before the
	 * first byte is sent; a later write that changes them throws `MARKLESS_ROUTER_RESPONSE_COMMITTED`.
	 */
	readonly http: HttpContext<Locals>;
	readonly params: Readonly<Params>;
	readonly url: URL;
	readonly status: number;
}

export interface MarklessRouterGeneratedRoutes {}

export interface LinkNavigationProps {
	/**
	 * `false`: nothing for this link downloads before it is clicked. Only page routes are ever
	 * prefetched (with a `Purpose: prefetch` header), never `/api` endpoints; set `false` on a link to
	 * a page whose GET has side effects (a one-time token, a counter) so only the click requests it.
	 * `'intent'`: only hover, focus or a press fetch it early, never the viewport or idle tiers.
	 * `'viewport'`: fetched while in view, even when the app's viewport tier is off (on fast links then).
	 */
	readonly prefetch?: boolean | PrefetchLinkChoice;
	readonly replace?: boolean;
	readonly scroll?: boolean;
}

declare global {
	namespace Markless {
		/** Filled in by @markless/compiler's JSX contract; a plain TypeScript program loads none. */
		interface RouterContract {}
	}
}

type JsxChild = Markless.RouterContract extends { readonly child: infer Child } ? Child : unknown;

type HtmlAttributes = Markless.RouterContract extends {
	readonly htmlAttributes: infer Attributes;
}
	? Attributes
	: { readonly [name: string]: unknown };

export type DefaultLinkProps = {
	readonly href?: string;
	readonly children?: JsxChild;
	readonly class?: string;
	readonly id?: string;
	readonly target?: string;
	readonly rel?: string;
	readonly [prop: string]: unknown;
} & LinkNavigationProps;

export type LinkProps = MarklessRouterGeneratedRoutes extends { readonly link: infer Props }
	? Props &
			Pick<DefaultLinkProps, 'children' | 'class' | 'id' | 'target' | 'rel'> & {
				readonly [prop: string]: unknown;
			}
	: DefaultLinkProps;

type GeneratedLinkRoutes = MarklessRouterGeneratedRoutes extends {
	readonly linkHref: infer Href extends string;
	readonly routeParams: infer Params;
}
	? { readonly href: Href; readonly params: Params }
	: { readonly href: string; readonly params: {} };

/** Every href a `<Link>` takes: a page route or route pattern (either may end in a query), an asset or an external URL. */
export type LinkHref = GeneratedLinkRoutes['href'];

/** Also takes the address of a page with its params filled in, so that `LinkParams` can say what to write. */
type WrittenHref = MarklessRouterGeneratedRoutes extends {
	readonly writtenHref: infer Href extends string;
}
	? Href
	: LinkHref;

// A query after the path leaves the route, and so its params, to the path.
type LinkPath<Href> = Href extends `${infer Path}?${string}` ? Path : Href;

declare const instead: unique symbol;
/** No value has this type: the type error of a refused link prints its name and `Text`. */
interface WriteInstead<Text> {
	readonly [instead]: Text;
}

type PatternLinkFor<Href> = MarklessRouterGeneratedRoutes extends {
	readonly filledHrefs: infer Filled;
}
	? {
			[Pattern in keyof Filled]: Filled[Pattern] extends {
				readonly href: infer Address;
				readonly write: infer Text;
			}
				? Extract<Href, Address> extends never
					? never
					: Text
				: never;
		}[keyof Filled]
	: never;

type LinkParams<Href> = LinkPath<Href> extends keyof GeneratedLinkRoutes['params']
	? { readonly params: GeneratedLinkRoutes['params'][LinkPath<Href>] }
	: [Href] extends [LinkHref]
		? { readonly params?: never }
		: { readonly params: WriteInstead<PatternLinkFor<Href>> };

/** The props of a `<Link>` to `Href`: a route pattern takes its params, any other href takes none. */
export type LinkPropsFor<Href extends WrittenHref> = MarklessRouterGeneratedRoutes extends {
	readonly linkHref: unknown;
}
	? { readonly href?: Href } & LinkParams<Href> &
			LinkNavigationProps &
			Pick<DefaultLinkProps, 'children' | 'class' | 'id' | 'target' | 'rel'> & {
				readonly [prop: string]: unknown;
			}
	: DefaultLinkProps;

export interface AppLocals {}

export interface HttpResponse {
	readonly headers: Headers;
	status?: number;
	statusText?: string;
}

export interface HttpContext<Locals extends object = AppLocals> {
	readonly locals: Locals;
	readonly request: Request;
	readonly response: HttpResponse;
	readonly url: URL;
}

export interface EndpointHttpContext<
	Params extends object = Readonly<Record<string, string>>,
	Locals extends object = AppLocals,
> extends HttpContext<Locals> {
	readonly params: Readonly<Params>;
}

export interface MiddlewareHttpContext<
	Locals extends object = AppLocals,
> extends HttpContext<Locals> {}

type RuntimeHttpEvent = {
	readonly context?: Record<string, unknown>;
	readonly req?: Request;
	readonly res?: HttpResponse;
	readonly url?: URL;
};

export function __marklessCreateHttpContext<
	Params extends object = Readonly<Record<string, string>>,
	Locals extends object = AppLocals,
>(event: RuntimeHttpEvent): EndpointHttpContext<Params, Locals> {
	const context = event.context ?? {};
	const url = event.url ?? new URL('http://localhost/');
	if (event.req) rememberRequestLocals(event.req, context, event.res?.headers);

	return {
		locals: context as Locals,
		params: (context.params ?? {}) as Params,
		request: event.req ?? new Request(url),
		response: event.res ?? { headers: new Headers() },
		url,
	};
}

const CROSS_SITE_WRITE_REFUSED =
	'MARKLESS_ROUTER_CROSS_SITE_WRITE_REFUSED: this api/ route refused a write that a browser sent from another site. Writes are accepted from pages on this origin and from callers that are not browsers, such as curl or another server.';

/** The 403 an api/ route answers when a browser sends it a write from another site, so a page elsewhere cannot act for a signed-in visitor. */
export function __marklessRefuseCrossSiteWrite(event: RuntimeHttpEvent): Response | undefined {
	const request = event.req;
	if (!request || request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS')
		return undefined;
	const site = request.headers.get('sec-fetch-site');
	const origin = request.headers.get('origin');
	const crossSite = site
		? site !== 'same-origin' && site !== 'none'
		: origin !== null && origin !== (event.url ?? new URL(request.url)).origin;
	return crossSite
		? new Response(CROSS_SITE_WRITE_REFUSED, {
				status: 403,
				headers: { 'content-type': 'text/plain; charset=utf-8' },
			})
		: undefined;
}

/**
 * A redirect to an http(s) address, answered with no body and its location in a header the asking page reads, with
 * every other header (cookies included), so the browser does not follow it. Undefined for any other answer.
 */
export function __marklessLocationInHeader(
	answer: unknown,
	base: string | URL,
	statuses: ReadonlySet<number>,
): Response | undefined {
	// A Response, or an answer shaped like one (h3's redirect() returns its own HTTPResponse class).
	const shaped = answer as {
		readonly status?: unknown;
		readonly headers?: unknown;
		readonly body?: unknown;
	} | null;
	if (typeof shaped?.status !== 'number' || !(shaped.headers instanceof Headers)) return undefined;
	if (!statuses.has(shaped.status)) return undefined;
	const location = shaped.headers.get('location');
	if (location === null) return undefined;
	let landed: URL;
	try {
		landed = new URL(location, base);
	} catch {
		return undefined;
	}
	if (landed.protocol !== 'http:' && landed.protocol !== 'https:') return undefined;
	if (shaped.body instanceof ReadableStream) void shaped.body.cancel().catch(() => {});
	const headers = new Headers(shaped.headers);
	for (const name of ['location', 'content-length', 'content-encoding']) headers.delete(name);
	headers.set(IN_PLACE_LOCATION_HEADER, location);
	headers.set('cache-control', 'no-store');
	return new Response(null, { status: 200, headers });
}

// The redirects after which the browser fetches the location with GET; a 307 or 308 repeats the POST, so it stays the browser's.
const REDIRECTS_TO_GET: ReadonlySet<number> = new Set([301, 302, 303]);

/**
 * A form Markless sends in place marks its POST; this api/ route's redirect to an http(s) page then answers with no
 * body and its location in a header, with every other header (cookies included), so the page that location names is
 * not fetched and thrown away. Runs after the cross-site check, so the mark changes only how an accepted request's
 * redirect is answered; the answer is never stored, and any other method or location keeps the redirect.
 */
export function __marklessAnswerInPlace(event: RuntimeHttpEvent, answer: unknown): unknown {
	const request = event.req;
	if (request?.method !== 'POST' || !request.headers.get(IN_PLACE_REQUEST_HEADER)) return answer;
	const located = __marklessLocationInHeader(answer, event.url ?? request.url, REDIRECTS_TO_GET);
	located?.headers.append('vary', IN_PLACE_REQUEST_HEADER);
	return located ?? answer;
}

const UNCACHED_STREAM_HEADER = 'x-markless-uncached-stream';
const uncachedStreams = new WeakMap<object, Response>();

/** In a cached api/ route, sets an event stream aside for its request: the cache reads a whole body before it answers, and a stream never ends. */
export async function __marklessSetAsideStream(event: object, answer: unknown): Promise<unknown> {
	const settled = await answer;
	if (!(settled instanceof Response)) return settled;
	const type = settled.headers.get('content-type')?.split(';')[0]!.trim().toLowerCase();
	if (type !== 'text/event-stream') return settled;
	uncachedStreams.set(event, settled);
	return new Response(null, { headers: { 'cache-control': 'no-store', [UNCACHED_STREAM_HEADER]: '1' } });
}

/** The cached route's answer: its own stream set aside, or a fresh run when it shared another request's stream run. */
export function __marklessTakeSetAsideStream(
	event: object,
	cached: unknown,
	run: () => unknown,
): unknown {
	const stream = uncachedStreams.get(event);
	if (stream) {
		uncachedStreams.delete(event);
		return stream;
	}
	return cached instanceof Response && cached.headers.has(UNCACHED_STREAM_HEADER) ? run() : cached;
}

type HtmlProps = HtmlAttributes & { readonly children?: JsxChild };

export const Html: (props: HtmlProps) => unknown = Object.assign(
	function Html(props: HtmlProps): unknown {
		return props.children;
	},
	htmlRender,
);

// Generic in its href and with required props: completing a half-typed href then offers every route, not the props union narrowed by that text.
type LinkComponent = <Href extends WrittenHref = LinkHref>(props: LinkPropsFor<Href>) => unknown;

export const Link: LinkComponent = Object.assign(
	function Link(props: DefaultLinkProps = {}): unknown {
		return props.children;
	},
	linkRender,
);

/** What a link's `prefetch` value lowers to: 'none' for false, a link choice as is, nothing otherwise. */
export function __marklessPrefetchAttribute(value: unknown): string | undefined {
	if (value === false) return 'none';
	return PREFETCH_LINK_CHOICES.includes(value as PrefetchLinkChoice) ? (value as string) : undefined;
}
