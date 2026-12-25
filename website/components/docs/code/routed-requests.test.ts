import { describe, expect, it } from 'vitest';
import type { MiddlewareHttpContext } from '@markless/router';
import { answerRequest, createCookieJar, keepResponseCookies, requestFiles, responseCookies, responseText, visit, type LoadFile } from './routed-requests.ts';

type Handler = (http: MiddlewareHttpContext & { readonly params?: Record<string, string> }) => unknown;
const site = 'https://example.test';

function block(handlers: Record<string, Handler>, pages: readonly string[] = ['pages/index.tsrx', 'pages/signin.tsrx', 'pages/404.tsrx']) {
	const files = requestFiles([...pages, ...Object.keys(handlers)]);
	const loaded: string[] = [];
	const load: LoadFile = async (file) => {
		loaded.push(file);
		return { default: handlers[file] };
	};
	return { files, load, loaded };
}

const at = (address: string) => new URL(address, site);

describe('a routed block with middleware/ files', () => {
	it('runs every file in path order as text, sub-folders included, with one locals for the request, before the page', async () => {
		const order = (name: string): Handler => (http) => {
			const locals = http.locals as { order?: string[] };
			(locals.order ??= []).push(name);
		};
		const { files, load } = block({
			'middleware/b-gate.ts': order('b-gate'),
			'middleware/10-ten.ts': order('10-ten'),
			'middleware/sub/c-nested.ts': order('sub/c-nested'),
			'middleware/9-nine.ts': async (http) => {
				await new Promise((done) => setTimeout(done, 5));
				order('9-nine')(http);
			},
			'middleware/a-first.ts': order('a-first'),
		});
		expect(files.middleware).toEqual(['middleware/10-ten.ts', 'middleware/9-nine.ts', 'middleware/a-first.ts', 'middleware/b-gate.ts', 'middleware/sub/c-nested.ts']);
		const shown = await visit(files, load, at('/?x=1'), createCookieJar());
		expect(shown.kind).toBe('page');
		if (shown.kind !== 'page') return;
		expect(shown.file).toBe('pages/index.tsrx');
		expect(shown.http.locals).toEqual({ order: ['10-ten', '9-nine', 'a-first', 'b-gate', 'sub/c-nested'] });
		expect(shown.http.url.href).toBe(`${site}/?x=1`);
		expect(shown.http.request.url).toBe(`${site}/?x=1`);
	});

	it('runs before the 404 page too, which gets status 404', async () => {
		const { files, load } = block({ 'middleware/user.ts': (http) => void ((http.locals as { seen?: string }).seen = http.url.pathname) });
		const shown = await visit(files, load, at('/nowhere'), createCookieJar());
		expect(shown).toMatchObject({ kind: 'page', file: 'pages/404.tsrx', status: 404, http: { locals: { seen: '/nowhere' } } });
	});

	it('stops at the first Response: no later file and no page runs, and a redirect is followed with the cookies it set', async () => {
		const { files, load, loaded } = block({
			'middleware/a-gate.ts': (http) => {
				if (http.url.pathname === '/signin') return;
				if (!http.request.headers.get('cookie')?.includes('user=')) {
					http.response.headers.set('x-gate', 'shut');
					return new Response(null, { status: 303, headers: { location: '/signin', 'set-cookie': 'tried=1' } });
				}
			},
			'middleware/b-user.ts': (http) => void ((http.locals as { user?: string }).user = http.request.headers.get('cookie') ?? ''),
		});
		const jar = createCookieJar();
		const shown = await visit(files, load, at('/'), jar);
		expect(shown).toMatchObject({ kind: 'page', file: 'pages/signin.tsrx', http: { locals: { user: 'tried=1' } } });
		expect(shown.url.pathname).toBe('/signin');
		expect(loaded.slice(0, 2)).toEqual(['middleware/a-gate.ts', 'middleware/a-gate.ts']);
		jar.store(['user=ada']);
		const inside = await visit(files, load, at('/'), jar);
		expect(inside).toMatchObject({ kind: 'page', file: 'pages/index.tsrx', http: { locals: { user: 'tried=1; user=ada' } } });
	});

	it('shows any other answer middleware returns, with the headers an earlier file wrote, and a plain value as JSON', async () => {
		const { files, load } = block({
			'middleware/a.ts': (http) => void http.response.headers.set('x-a', 'yes'),
			'middleware/b.ts': (http) => (http.url.pathname === '/json' ? { from: 'middleware' } : new Response('Who are you?', { status: 401, statusText: 'Unauthorized' })),
		});
		const shut = await visit(files, load, at('/'), createCookieJar());
		expect(shut.kind).toBe('answer');
		if (shut.kind !== 'answer') return;
		expect(shut.response.headers.get('x-a')).toBe('yes');
		expect(await responseText(shut.response)).toBe('401 Unauthorized\n\nWho are you?');
		const json = await visit(files, load, at('/json'), createCookieJar());
		expect(json.kind === 'answer' && (await json.response.json())).toEqual({ from: 'middleware' });
	});

	it('turns a throw into a 500 with its message', async () => {
		const { files, load } = block({ 'middleware/boom.ts': () => Promise.reject(new Error('no database')) });
		const shown = await visit(files, load, at('/'), createCookieJar());
		expect(shown.kind === 'answer' && (await responseText(shown.response))).toBe('500 Internal Server Error\n\nno database');
	});

	it('stops a redirect loop', async () => {
		const { files, load } = block({ 'middleware/loop.ts': () => new Response(null, { status: 302, headers: { location: '/' } }) });
		const shown = await visit(files, load, at('/'), createCookieJar());
		expect(shown.kind === 'answer' && shown.response.status).toBe(508);
	});

	it('runs before endpoints, which read the same locals and the params, and keeps the cookie an endpoint sets for the next request', async () => {
		const { files, load } = block({
			'middleware/user.ts': (http) => {
				(http.locals as { user?: string }).user = /user=(\w+)/.exec(http.request.headers.get('cookie') ?? '')?.[1];
				http.response.headers.set('x-mw', '1');
			},
			'api/signin.post.ts': () => new Response(null, { status: 303, headers: { location: '/', 'set-cookie': 'user=ada; Path=/; HttpOnly' } }),
			'api/me/[part].get.ts': (http) => ({ user: (http.locals as { user?: string }).user ?? null, part: http.params?.part }),
		});
		const jar = createCookieJar();
		const posted = await answerRequest(files, load, new Request(`${site}/api/signin`, { method: 'POST' }), jar);
		expect(posted.status).toBe(303);
		expect(jar.header()).toBe('user=ada');
		expect(jar.script()).toBe('');
		const me = await answerRequest(files, load, new Request(`${site}/api/me/name`), jar);
		expect(me.headers.get('x-mw')).toBe('1');
		expect(await me.json()).toEqual({ user: 'ada', part: 'name' });
		const typed = await visit(files, load, at('/api/me/name'), jar);
		expect(typed.kind === 'answer' && (await typed.response.json())).toEqual({ user: 'ada', part: 'name' });
	});

	it('keeps a cookie middleware appends to the response headers', async () => {
		const { files, load } = block({ 'middleware/visits.ts': (http) => void http.response.headers.append('set-cookie', 'seen=yes') });
		const jar = createCookieJar();
		await visit(files, load, at('/'), jar);
		expect(jar.header()).toBe('seen=yes');
	});

	it('answers 500 when a middleware file has no default function', async () => {
		const files = requestFiles(['pages/index.tsrx', 'middleware/empty.ts']);
		const shown = await visit(files, async () => ({}), at('/'), createCookieJar());
		expect(shown.kind === 'answer' && (await responseText(shown.response))).toMatch(/middleware\/empty\.ts must default export a function/);
	});
});

describe('the cookie jar', () => {
	it('replaces, expires and hides HttpOnly cookies from script, which cannot overwrite them', () => {
		const jar = createCookieJar();
		jar.store(['a=1', 'b=2; HttpOnly', 'c=3']);
		jar.store(['a=4; Max-Age=60', 'c=; Expires=Thu, 01 Jan 1970 00:00:00 GMT']);
		jar.store(['b=5', 'd=6; HttpOnly'], true);
		expect(jar.header()).toBe('a=4; b=2');
		expect(jar.script()).toBe('a=4');
		jar.store(['a=1; Max-Age=0']);
		expect(jar.header()).toBe('b=2');
	});

	it('reads Set-Cookie off a Response whose constructor would drop it', () => {
		const scope = { Response };
		keepResponseCookies(scope);
		const made = new scope.Response(null, { headers: { 'set-cookie': 'user=ada' } });
		expect(made).toBeInstanceOf(Response);
		expect(responseCookies(made)).toEqual(['user=ada']);
		expect(responseCookies(scope.Response.json({}, { headers: [['set-cookie', 'x=1']] }))).toEqual(['x=1']);
	});
});
