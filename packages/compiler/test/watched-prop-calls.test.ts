import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// The build fact behind a link that waits for its click: whether a page sets a cookie or clears the browser's data.

async function watched(code: string, params = '{ http }', around = ''): Promise<boolean> {
	const result = await compileTsrxModule({
		filename: 'pages/page.tsui',
		source: `import { signOut, NAME } from './helpers.ts';
${around}
export default function Page(${params}) @{
	${code}
	<main>Hello</main>
}
`,
		symbols: [],
		serverOnlyProps: [
			{
				exportName: 'default',
				propName: 'http',
				description: 'the request',
				watchedCalls: {
					path: ['response', 'headers'],
					methods: ['set', 'append'],
					names: ['set-cookie', 'clear-site-data'],
				},
			},
		],
	});
	expect(result.semanticGraph.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	return result.semanticGraph.serverOnlyProps?.[0]?.watchedCall === true;
}

test.each([
	["http.response.headers.append('set-cookie', 'staff=; Max-Age=0');"],
	["http.response.headers.set('Set-Cookie', 'staff=; Max-Age=0');"],
	["http.response.headers.set('Clear-Site-Data', '\"cookies\"');"],
	["http?.response.headers!['append']('set-cookie', 'a=1');"],
	["if (!http.locals) { http.response.headers.append('set-cookie', 'a=1'); }"],
	["const { headers } = http.response; headers.append('set-cookie', 'a=1');"],
	["const { response: { headers: sent } } = http; sent.append('set-cookie', 'a=1');"],
	["const answer = http.response; answer.headers.append('set-cookie', 'a=1');"],
	["const leave = () => http.response.headers.append('set-cookie', 'a=1'); leave();"],
])('%s sets a cookie or clears data', async (code) => {
	expect(await watched(code)).toBe(true);
});

test.each([
	['http.response.headers.set(NAME, "1");'],
	['http.response.headers.set(http.locals.name, "1");'],
	['signOut(http);'],
	['signOut(http.response);'],
	['signOut(http.response.headers);'],
	['const { append } = http.response.headers; signOut(append);'],
	['const { ...rest } = http; signOut(rest);'],
])('%s cannot be followed, so it counts', async (code) => {
	expect(await watched(code)).toBe(true);
});

test('the props object is followed too', async () => {
	expect(await watched("props.http.response.headers.append('set-cookie', 'a=1');", 'props')).toBe(true);
	expect(await watched('signOut(props);', 'props')).toBe(true);
	expect(await watched('http.response.status = 404;', '{ http, url }')).toBe(false);
	expect(await watched('props.http.response.status = 404;', 'props')).toBe(false);
	expect(await watched("response.headers.append('set-cookie', 'a=1');", '{ http: { response } }')).toBe(true);
	expect(await watched('response.status = 404;', '{ http: { response } }')).toBe(false);
});

test.each([
	["http.response.headers.set('cache-control', 'max-age=60');"],
	["http.response.headers.delete('set-cookie');"],
	["http.response.headers.set(VARY, 'accept');"],
	['http.response.status = 404;'],
	["const { response } = http; response.headers.set('vary', 'accept');"],
	["const cookie = http.request.headers.get('cookie');"],
	['signOut(http.request, http.locals);'],
])('%s leaves the page unmarked', async (code) => {
	expect(await watched(code, '{ http }', "const VARY = 'vary';")).toBe(false);
});
