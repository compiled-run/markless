// A routed block's requests, run the way an app's server runs them: every middleware/ file in path order, then the
// page or the api/ file. The frame runs it for each request, and the docs build for the block's first picture.
import {
	__marklessAnswerInPlace,
	__marklessCreateHttpContext,
	__marklessRefuseCrossSiteWrite,
	buildRouteManifestFromFileIds,
	matchRouteManifest,
	requestFileRoute,
	type HttpContext,
	type HttpResponse,
	type RouteManifest,
} from '@markless/router';
import { assertNoEndpointConflicts } from '../../../../packages/router/src/route-manifest.ts';
import { API_DIR } from '../../../../packages/router/src/request-files.ts';

export type Endpoint = { readonly file: string; readonly method: string; readonly pattern: string };

export type RequestFiles = {
	readonly pages: RouteManifest;
	readonly endpoints: readonly Endpoint[];
	/** The endpoints' address patterns as page routes, so the router's matcher ranks and matches them. */
	readonly endpointRoutes: RouteManifest;
	/** In the order an app runs them: by path as text, sub-folders included. */
	readonly middleware: readonly string[];
};

/** Loads a block file by its name in the block, `middleware/gate.ts`. */
export type LoadFile = (file: string) => Promise<unknown>;

export type Visit =
	| {
			readonly kind: 'page';
			readonly url: URL;
			readonly file: string;
			readonly params: Readonly<Record<string, string>>;
			readonly status: number;
			readonly http: HttpContext;
	  }
	| { readonly kind: 'answer'; readonly url: URL; readonly response: Response };

type HttpEvent = { readonly context: Record<string, unknown>; readonly req: Request; readonly res: HttpResponse; readonly url: URL };

// A browser gives up on the 21st redirect in a row.
const MAX_REDIRECTS = 20;

export const here = (url: URL) => url.pathname + url.search + url.hash;

export const isApiAddress = (pathname: string) => pathname === `/${API_DIR}` || pathname.startsWith(`/${API_DIR}/`);

export function requestFiles(files: readonly string[]): RequestFiles {
	const pages = buildRouteManifestFromFileIds(files);
	const endpoints: Endpoint[] = [];
	const middleware: string[] = [];
	for (const file of files) {
		const parsed = requestFileRoute(file);
		if (parsed.kind === 'api') endpoints.push({ file, method: parsed.method, pattern: parsed.route.pattern });
		else if (parsed.kind === 'middleware') middleware.push(file);
	}
	assertNoEndpointConflicts(pages, endpoints.map((endpoint) => endpoint.file));
	const endpointRoutes = buildRouteManifestFromFileIds([...new Set(endpoints.map((endpoint) => `pages${endpoint.pattern}.tsrx`))]);
	return { pages, endpoints, endpointRoutes, middleware: middleware.toSorted((a, b) => a.localeCompare(b)) };
}

type Cookie = { readonly value: string; readonly httpOnly: boolean };

/** The cookies a browser keeps for the frame's one site; Path, Domain, Secure and SameSite are not read. */
export type CookieJar = {
	/** The `cookie` request header. */
	header(): string;
	/** What `document.cookie` reads: every cookie but the HttpOnly ones. */
	script(): string;
	/** Stores `Set-Cookie` lines; an expired one deletes its cookie. `fromScript` is a `document.cookie` write, which cannot set HttpOnly. */
	store(lines: Iterable<string>, fromScript?: boolean): void;
};

export function createCookieJar(): CookieJar {
	const cookies = new Map<string, Cookie>();
	const join = (all: boolean) =>
		[...cookies]
			.filter(([, cookie]) => all || !cookie.httpOnly)
			.map(([name, cookie]) => `${name}=${cookie.value}`)
			.join('; ');
	return {
		header: () => join(true),
		script: () => join(false),
		store(lines, fromScript = false) {
			for (const line of lines) {
				const [pair = '', ...parts] = line.split(';');
				const at = pair.indexOf('=');
				if (at < 0) continue;
				const name = pair.slice(0, at).trim();
				const attributes = new Map(
					parts.map((part) => {
						const equals = part.indexOf('=');
						return equals < 0
							? [part.trim().toLowerCase(), '']
							: [part.slice(0, equals).trim().toLowerCase(), part.slice(equals + 1).trim()];
					}),
				);
				const httpOnly = attributes.has('httponly');
				if (fromScript && (httpOnly || cookies.get(name)?.httpOnly)) continue;
				const maxAge = attributes.get('max-age');
				const expires = attributes.get('expires');
				const expired = maxAge !== undefined ? Number(maxAge) <= 0 : expires !== undefined && Date.parse(expires) <= Date.now();
				if (expired) cookies.delete(name);
				else cookies.set(name, { value: pair.slice(at + 1).trim(), httpOnly });
			}
		},
	};
}

const sentCookies = new WeakMap<Response, readonly string[]>();

/** The `Set-Cookie` lines a response was made with, also where the browser's `Response` dropped them from its headers. */
export function responseCookies(response: Response): readonly string[] {
	return sentCookies.get(response) ?? response.headers.getSetCookie();
}

/** A browser's `Response` drops `Set-Cookie` from the headers it is given; this keeps them for `responseCookies`, as a server would send them. */
export function keepResponseCookies(scope: { Response: typeof Response }): void {
	const Native = scope.Response;
	const keep = (response: Response, headers: HeadersInit | undefined) => {
		const lines = new Headers(headers).getSetCookie();
		if (lines.length > 0) sentCookies.set(response, lines);
		return response;
	};
	scope.Response = new Proxy(Native, {
		construct: (target, args: ConstructorParameters<typeof Response>, newTarget) =>
			keep(Reflect.construct(target, args, newTarget) as Response, args[1]?.headers),
		get: (target, key, receiver) =>
			key === 'json'
				? (data: unknown, init?: ResponseInit) => keep(target.json(data, init), init?.headers)
				: Reflect.get(target, key, receiver),
	});
}

// A browser's Request drops a `cookie` header given to it, so the jar's cookies are laid over the request's headers.
function withCookies(request: Request, jar: CookieJar): Request {
	const cookie = jar.header();
	if (cookie === '') return request;
	const headers = new Headers(request.headers);
	headers.set('cookie', cookie);
	Object.defineProperty(request, 'headers', { value: headers });
	return request;
}

const eventFor = (request: Request): HttpEvent => ({
	context: {},
	req: request,
	res: { headers: new Headers() },
	url: new URL(request.url),
});

const plain = { 'content-type': 'text/plain; charset=utf-8' };

export function notFound(url: URL, method: string): Response {
	return new Response(`No file in this playground answers ${method} ${url.pathname}.`, { status: 404, statusText: 'Not Found', headers: plain });
}

function serverError(error: unknown): Response {
	return new Response(error instanceof Error ? error.message : String(error), {
		status: 500,
		statusText: 'Internal Server Error',
		headers: plain,
	});
}

/** What a browser shows for a document an answer carried: its status and its body as text. */
export async function responseText(response: Response): Promise<string> {
	return `${response.status} ${response.statusText}\n\n${await response.text()}`.trimEnd();
}

// What the server makes of a handler's return value that is not a Response.
function asResponse(value: unknown, written: HttpResponse): Response {
	if (value instanceof Response) return value;
	const headers = new Headers(written.headers);
	const json = value !== null && value !== undefined && typeof value !== 'string';
	if (!headers.has('content-type') && value !== null && value !== undefined)
		headers.set('content-type', json ? 'application/json' : 'text/html; charset=utf-8');
	return new Response(value === null || value === undefined ? null : json ? JSON.stringify(value) : (value as string), {
		status: written.status ?? (value === null || value === undefined ? 204 : 200),
		statusText: written.statusText,
		headers,
	});
}

async function handlerOf(load: LoadFile, file: string): Promise<(http: unknown) => unknown> {
	const module = (await load(file)) as { readonly default?: unknown };
	if (typeof module.default !== 'function') throw new Error(`${file} must default export a function that takes the request.`);
	return module.default as (http: unknown) => unknown;
}

// Each file in turn with the request's one locals; the first that returns something answers, and no later file runs.
async function throughMiddleware(files: RequestFiles, load: LoadFile, event: HttpEvent): Promise<Response | undefined> {
	for (const file of files.middleware) {
		const value = await (await handlerOf(load, file))(__marklessCreateHttpContext(event));
		if (value !== undefined) return asResponse(value, event.res);
	}
	return undefined;
}

async function endpointAnswer(files: RequestFiles, load: LoadFile, event: HttpEvent, jar: CookieJar): Promise<Response> {
	const { req: request, url } = event;
	const match = matchRouteManifest(url.pathname, files.endpointRoutes);
	const method = request.method.toLowerCase();
	const candidates = files.endpoints.filter((endpoint) => endpoint.pattern === match?.route.pattern);
	const endpoint =
		candidates.find((candidate) => candidate.method === method) ??
		(method === 'head' ? candidates.find((candidate) => candidate.method === 'get') : undefined) ??
		candidates.find((candidate) => candidate.method === 'all');
	if (!match || !endpoint) return notFound(url, request.method);
	event.context.params = match.params;
	const refused = __marklessRefuseCrossSiteWrite(event);
	if (refused) return refused;
	const response = asResponse(await (await handlerOf(load, endpoint.file))(__marklessCreateHttpContext(event)), event.res);
	// Taken before the in-place answer copies the headers, which a browser's Response would drop them from.
	jar.store(responseCookies(response));
	return __marklessAnswerInPlace(event, response) as Response;
}

// The headers middleware and the handler wrote go out with any answer, a Response returned whole included.
function sent(response: Response, event: HttpEvent, jar: CookieJar): Response {
	jar.store(responseCookies(response));
	jar.store(event.res.headers.getSetCookie());
	const missing = [...event.res.headers].filter(([name]) => name !== 'set-cookie' && !response.headers.has(name));
	if (missing.length === 0) return response;
	const headers = new Headers(response.headers);
	for (const [name, value] of missing) headers.set(name, value);
	return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/** The answer to a request for an api/ address: middleware first, then the endpoint. A throw anywhere answers 500. */
export async function answerRequest(files: RequestFiles, load: LoadFile, request: Request, jar: CookieJar): Promise<Response> {
	const event = eventFor(withCookies(request, jar));
	let response: Response;
	try {
		const stopped = await throughMiddleware(files, load, event);
		// A redirect a form sent in place met in middleware lands where fetch would have followed it to.
		response = stopped ? (__marklessAnswerInPlace(event, stopped) as Response) : await endpointAnswer(files, load, event, jar);
	} catch (error) {
		response = serverError(error);
	}
	return sent(response, event, jar);
}

function redirectTo(response: Response, from: URL): URL | undefined {
	const location = response.headers.get('location');
	return location !== null && response.status >= 300 && response.status < 400 ? new URL(location, from) : undefined;
}

/**
 * What loading `address` shows: the page the router picks for it, with the `http` its middleware wrote, or an answer
 * shown as text. Redirects are followed, each new request carrying the cookies the last answer set.
 */
export async function visit(files: RequestFiles, load: LoadFile, address: URL, jar: CookieJar): Promise<Visit> {
	let url = address;
	for (let hops = 0; ; hops++) {
		const event = eventFor(withCookies(new Request(url), jar));
		let response: Response | undefined;
		try {
			response =
				(await throughMiddleware(files, load, event)) ??
				(isApiAddress(url.pathname) ? await endpointAnswer(files, load, event, jar) : undefined);
		} catch (error) {
			response = serverError(error);
		}
		if (!response) {
			const match = matchRouteManifest(url.pathname, files.pages);
			const file = match?.route.file ?? files.pages.statusPages.notFound;
			if (file) {
				jar.store(event.res.headers.getSetCookie());
				const { locals, request, response: written } = __marklessCreateHttpContext(event);
				const http: HttpContext = { locals, request, response: written, url };
				return { kind: 'page', url, file, params: match?.params ?? {}, status: match ? 200 : 404, http };
			}
			response = notFound(url, 'GET');
		}
		response = sent(response, event, jar);
		const next = redirectTo(response, url);
		if (!next) return { kind: 'answer', url, response };
		if (hops === MAX_REDIRECTS)
			return { kind: 'answer', url, response: new Response(`More than ${MAX_REDIRECTS} redirects in a row, the last to ${here(next)}.`, { status: 508, statusText: 'Loop Detected', headers: plain }) };
		url = next;
	}
}
