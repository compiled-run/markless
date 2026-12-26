import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// The build fact behind updating a page in place for a navigation that changes only the query: the page reads its
// query, and only inside computed() bodies and markup expressions.

async function inPlace(
	{ code = '', markup = '' }: { readonly code?: string; readonly markup?: string },
	params = '{ url, http }',
	routeRoot = true,
): Promise<boolean> {
	const source = `import { computed, state } from '@markless/core';
import { load, describe } from './helpers.ts';
import Child from './child.tsui';

export default function Page(${params}) @{
	const trade = computed(() => url.searchParams.get('trade') ?? 'all');
${code}
	<main>
		<p>{trade}</p>
		${markup}
	</main>
}
`;
	const result = await compileTsrxModule({
		filename: 'pages/page.tsui',
		source,
		symbols: [],
		serverOnlyProps: [{ exportName: 'default', propName: 'http' }],
		...(routeRoot ? { routeRoot: true } : {}),
	});
	expect(result.semanticGraph.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
	return result.semanticGraph.pageQueryInPlace === true;
}

test('a page reading the query only in a computed and in markup qualifies', async () => {
	expect(await inPlace({})).toBe(true);
	expect(await inPlace({ markup: `<i hidden={url.searchParams.get('open') === null}>{url.search}</i>` })).toBe(true);
	expect(
		await inPlace({
			code: '	const rows = computed(async () => await load(url));',
			markup:
				'@try {<ul>@for (const row of rows; key row.id) {<li>{row.title}</li>}</ul>} @pending {<p>Loading</p>}',
		}),
	).toBe(true);
	expect(await inPlace({ markup: `@if (url.searchParams.has('open')) {<b>open</b>}` })).toBe(true);
	expect(await inPlace({ code: '	const who = http.cookies;' })).toBe(true);
	expect(await inPlace({ markup: '<h1>{url.pathname}</h1>', code: '	const here = url.pathname;' })).toBe(true);
});

test('the same reads under other names and prop shapes qualify', async () => {
	const props = await compileTsrxModule({
		filename: 'pages/other.tsui',
		source: `import { computed } from '@markless/core';

export default function Listing(props) @{
	const picked = computed(() => props.url.searchParams.getAll('kind').join(','));
	<section data-picked={picked}>{props.params.id}</section>
}
`,
		symbols: [],
		routeRoot: true,
	});
	expect(props.semanticGraph.pageQueryInPlace).toBe(true);
	const renamed = await compileTsrxModule({
		filename: 'pages/renamed.tsui',
		source: `import { computed as derive } from '@markless/core';

export default function Renamed({ url: address }) @{
	const chosen = derive(() => address.search);
	<aside>{chosen}</aside>
}
`,
		symbols: [],
		routeRoot: true,
	});
	expect(renamed.semanticGraph.pageQueryInPlace).toBe(true);
});

test('a page that does not read its query, or is not a route root, does not', async () => {
	const pathOnly = await compileTsrxModule({
		filename: 'pages/path.tsui',
		source: `export default function Path({ url }) @{
	<h1>{url.pathname}</h1>
}
`,
		symbols: [],
		routeRoot: true,
	});
	expect(pathOnly.semanticGraph.pageQueryInPlace).toBeUndefined();
	expect(await inPlace({}, '{ url, http }', false)).toBe(false);
});

test('a read anywhere else keeps the whole-page navigation', async () => {
	expect(await inPlace({ code: `	const tab = url.searchParams.get('tab');` })).toBe(false);
	expect(await inPlace({ markup: '<button onClick={() => console.log(url.search)}>log</button>' })).toBe(false);
	expect(await inPlace({ code: '	const summary = describe(url);' })).toBe(false);
	expect(await inPlace({ markup: '<Child url={url} />' })).toBe(false);
	expect(await inPlace({ markup: `<Child q={url.searchParams.get('q') ?? ''} />` })).toBe(false);
	expect(await inPlace({ markup: '<Child>{url.search}</Child>' })).toBe(false);
	expect(await inPlace({ markup: '<Child q={trade} />' })).toBe(true);
	expect(await inPlace({ markup: `<a href={((id) => '/jobs/' + id)('x') + url.searchParams}>Edit</a>` })).toBe(false);
	expect(
		await inPlace({
			markup: '<ul>@for (const row of [1, 2].filter((n) => url.search.includes(String(n))); key row) {<li>{row}</li>}</ul>',
		}),
	).toBe(false);
	expect(await inPlace({}, '{ url, http, ...rest }')).toBe(false);
});

test("the request prop's address members, or the request handed on, keep the whole-page navigation", async () => {
	expect(await inPlace({ code: `	const open = http.url.searchParams.get('open');` })).toBe(false);
	expect(await inPlace({ code: '	const why = describe(http.request);' })).toBe(false);
	expect(await inPlace({ code: '	const slides = describe(http);' })).toBe(false);
	expect(await inPlace({ code: '	const where = http.request.url;' })).toBe(false);
	expect(await inPlace({ code: '	const copy = describe(http.request.clone());' })).toBe(false);
});

test("the request's headers and method, read by name, carry no address", async () => {
	expect(await inPlace({ code: `	const mode = describe(http.request.headers.get('sec-fetch-mode'));` })).toBe(true);
	expect(await inPlace({ code: '	const cookies = describe(http.request.headers);' })).toBe(true);
	expect(await inPlace({ code: '	const posted = http.request.method;' })).toBe(true);
});

test('a call named computed that is not the framework one is a plain call', async () => {
	const result = await compileTsrxModule({
		filename: 'pages/shadow.tsui',
		source: `import { computed as frameworkComputed } from '@markless/core';
const computed = (fn: () => unknown) => fn();

export default function Page({ url }) @{
	const trade = computed(() => url.search);
	const kept = frameworkComputed(() => trade);
	<p>{kept}</p>
}
`,
		symbols: [],
		routeRoot: true,
	});
	expect(result.semanticGraph.pageQueryInPlace).toBeUndefined();
});
