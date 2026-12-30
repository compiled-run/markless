import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';
import type { ServerOnlyProp } from '../src/index.ts';
import {
	SERVER_ONLY_PROP_BROWSER_READ_CODE,
	SERVER_ONLY_PROPS_PASS_ID,
} from '../src/passes/server-only-props.ts';

const HTTP: ServerOnlyProp = {
	exportName: 'default',
	propName: 'http',
	description: 'the request, its cookies and headers, and the response being written',
};

async function serverOnlyDiagnostics(
	source: string,
	serverOnlyProps: readonly ServerOnlyProp[] = [HTTP],
) {
	const compiled = await compileTsrxModule({
		filename: 'pages/invoice.tsui',
		source,
		symbols: [],
		...(serverOnlyProps.length > 0 ? { serverOnlyProps } : {}),
	});
	return {
		compiled,
		diagnostics: collectTsrxModuleDiagnostics(compiled).filter(
			(diagnostic) => diagnostic.code === SERVER_ONLY_PROP_BROWSER_READ_CODE,
		),
	};
}

const handlerRead = `
import { state } from '@markless/core';

export default function Invoice({ http }: { http: { request: Request } }) @{
	let count = state(0);
	<button onClick={() => console.log(http.request.headers.get('cookie'), count++)}>{count}</button>
}
`;

test('a handler that reads a server-only prop is refused at the read', async () => {
	const { compiled, diagnostics } = await serverOnlyDiagnostics(handlerRead);

	expect(diagnostics).toHaveLength(1);
	expect(diagnostics[0]).toMatchObject({
		severity: 'error',
		passId: SERVER_ONLY_PROPS_PASS_ID,
		propName: 'http',
		componentName: 'Invoice',
		docsUrl: `https://markless.dev/errors/${SERVER_ONLY_PROP_BROWSER_READ_CODE}`,
	});
	expect(diagnostics[0]!.message).toContain('an event handler');
	expect(diagnostics[0]!.message).toContain(HTTP.description);
	const span = diagnostics[0]!.primarySpan!;
	expect(handlerRead.slice(span.start, span.end)).toContain('http');
	expect(compiled.serverOnlyProps.passId).toBe(SERVER_ONLY_PROPS_PASS_ID);
});

test('the same source compiles clean when the host declares no server-only prop', async () => {
	expect((await serverOnlyDiagnostics(handlerRead, [])).diagnostics).toEqual([]);
});

test.each([
	[
		'a computed that re-derives in the browser',
		`import { state, computed } from '@markless/core';
export default function Invoice({ http }: { http: { url: URL } }) @{
	let count = state(0);
	const label = computed(() => count + http.url.pathname);
	<button onClick={() => count++}>{label}</button>
}`,
	],
	[
		'an async computed',
		`import { state, computed } from '@markless/core';
export default function Invoice({ http }: { http: { url: URL } }) @{
	let count = state(0);
	const later = computed(async () => (await fetch(http.url.href)).status);
	<>
		<button onClick={() => count++}>{count}</button>
		@try {
			<p>{later}</p>
		} @pending {
			<p>loading</p>
		}
	</>
}`,
	],
	[
		'an attach behavior',
		`export default function Invoice({ http }: { http: { url: URL } }) @{
	<div attach={(element) => console.log(element, http.url.pathname)}>x</div>
}`,
	],
	[
		'an attach behavior through a local alias',
		`export default function Invoice(props: { http: { url: URL } }) @{
	const path = props.http.url.pathname;
	<div attach={(element) => console.log(element, path)}>x</div>
}`,
	],
	[
		'a branch arm the browser rebuilds',
		`import { state } from '@markless/core';
export default function Invoice(props: { http: { url: URL } }) @{
	let open = state(false);
	<>
		<button onClick={() => (open = !open)}>toggle</button>
		@if (open) {
			<p>{props.http.url.pathname}</p>
		}
	</>
}`,
	],
	[
		'a prop passed to a child that reads it in the browser',
		`function Badge({ label }: { label: string }) @{
	<button onClick={() => console.log(label)}>{label}</button>
}
export default function Invoice({ http }: { http: { url: URL } }) @{
	<Badge label={http.url.pathname} />
}`,
	],
])('%s that reads a server-only prop is refused', async (_shape, source) => {
	const { diagnostics } = await serverOnlyDiagnostics(source);
	expect(diagnostics.length).toBeGreaterThan(0);
	expect(diagnostics.every((diagnostic) => diagnostic.severity === 'error')).toBe(true);
});

test('reads and writes that stay in the server render compile clean', async () => {
	const { compiled } = await serverOnlyDiagnostics(`
import { state } from '@markless/core';

export default function Invoice({ http, params }: { http: { url: URL; response: { status?: number } }; params: { id: string } }) @{
	if (params.id === 'missing') http.response.status = 404;
	let path = state(http.url.pathname);
	const shown = http.url.search;
	<>
		<p>{shown}</p>
		<button onClick={() => console.log(path, params.id)}>{path}</button>
	</>
}
`);

	expect(
		collectTsrxModuleDiagnostics(compiled).filter(
			(diagnostic) => diagnostic.severity === 'error',
		),
	).toEqual([]);
});

test('without the declaration, a body write to the same prop stays refused as graph state', async () => {
	const { compiled } = await serverOnlyDiagnostics(
		`import { state } from '@markless/core';
export default function Invoice({ http }: { http: { response: { status?: number } } }) @{
	http.response.status = 404;
	let count = state(0);
	<button onClick={() => count++}>{count}</button>
}`,
		[],
	);

	expect(collectTsrxModuleDiagnostics(compiled).map((diagnostic) => diagnostic.code)).toContain(
		'MARKLESS_STATE_READ_ONLY_WRITE',
	);
});

test('the rule follows the declared prop and export, not one spelling', async () => {
	const source = `
import { state } from '@markless/core';

export function Ledger(input: { secret: { token: string }; http: string }) @{
	let shown = state(false);
	<button onClick={() => console.log(input.secret.token, input.http, (shown = true))}>open</button>
}
`;
	const declared: ServerOnlyProp = {
		exportName: 'Ledger',
		propName: 'secret',
		description: 'a session token',
	};

	const { diagnostics } = await serverOnlyDiagnostics(source, [declared]);
	expect(diagnostics.map((diagnostic) => diagnostic.propName)).toEqual(['secret']);
	expect(diagnostics[0]!.componentName).toBe('Ledger');
	expect((await serverOnlyDiagnostics(source, [HTTP])).diagnostics).toEqual([]);
});

test('a branch decided by a server-only value, with no state in its test, stays in the server render', async () => {
	const { diagnostics } = await serverOnlyDiagnostics(`
function Forbidden() @{
	<main><h1>Guides only</h1></main>
}
export default function Admin({ http }: { http: { locals: { forbidden?: boolean; user?: { name: string } }; response: { status?: number } } }) @{
	const forbidden = http.locals.forbidden === true;
	const name = http.locals.user?.name ?? 'guest';
	if (forbidden) http.response.status = 403;
	<div class="page">
		@if (forbidden) {
			<Forbidden />
		} @else {
			<main>
				<p>Signed in as {name}.</p>
			</main>
		}
	</div>
}
`);
	expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([]);
});

async function propReads(body: string, params = '{ http }: { http: any }') {
	const { compiled } = await serverOnlyDiagnostics(`
import { computed } from '@markless/core';
import { helper } from './helper.ts';

export default function Invoice(${params}) @{
${body}
}
`);
	return compiled.semanticGraph.serverOnlyProps?.find((prop) => prop.propName === 'http');
}

test.each([
	['a member read in the body', `\tconst id = http.locals.id;\n\t<p>{id}</p>`, ['locals']],
	[
		'a header read',
		`\tconst lang = http.request.headers.get('accept-language');\n\t<p>{lang}</p>`,
		['request'],
	],
	[
		'the url and a response write',
		`\tif (http.url.search) http.response.status = 404;\n\t<p>{http.url.pathname}</p>`,
		['response', 'url'],
	],
	['a destructured member', `\tconst { url } = http;\n\t<p>{url.pathname}</p>`, ['url']],
	[
		'a read in an @try arm',
		`\tconst later = computed(async () => helper());\n\t@try {\n\t\t<div><p>{http.locals.id}</p><p>{later}</p></div>\n\t} @pending {\n\t\t<p>wait</p>\n\t}`,
		['locals'],
	],
])('the server render records %s of a server-only prop', async (_shape, body, reads) => {
	expect(await propReads(body)).toMatchObject({ componentName: 'Invoice', reads });
	expect((await propReads(body))?.wholeRead).toBeUndefined();
});

test('a read through the whole props object and a nested destructure are recorded by member', async () => {
	expect(
		await propReads(
			`\tconst id = props.http.locals.id;\n\t<p>{id}</p>`,
			'props: { http: any }',
		),
	).toMatchObject({
		reads: ['locals'],
	});
	expect(
		await propReads(`\t<p>{locals.id}</p>`, '{ http: { locals } }: { http: any }'),
	).toMatchObject({ reads: ['locals'] });
});

test.each([
	['handed to a function', `\tconst user = helper(http);\n\t<p>{user}</p>`],
	['spread into an object', `\tconst copy = { ...http };\n\t<p>{copy.url.pathname}</p>`],
	['read by a computed key', `\tconst key = 'locals';\n\t<p>{http[key].id}</p>`],
])('a server-only prop %s is recorded as a whole read', async (_shape, body) => {
	expect(await propReads(body)).toMatchObject({ wholeRead: true });
});

test('a component that never names the prop records no reads', async () => {
	expect(await propReads(`\t<p>plain</p>`)).toMatchObject({ reads: [] });
	expect((await propReads(`\t<p>plain</p>`))?.wholeRead).toBeUndefined();
});

const derivedPage = (arm: string) => `
import { computed } from '@markless/core';

function Tag({ mode }: { mode: boolean }) @{
	<p>{mode ? 'slides' : 'still'}</p>
}

function slides(http: { request: Request }): boolean {
	return http.request.headers.get('sec-fetch-mode') === 'cors';
}

export default function Jobs({ http }: { http: { request: Request } }) @{
	const isSliding = slides(http);
	const list = computed(async () => (await fetch('/jobs')).status);
	<main>
		@try {
			${arm}
		} @catch (error, reset) {
			<button onClick={reset}>again</button>
		}
		<Tag mode={isSliding} />
	</main>
}
`;

test('a value derived from a server-only prop outside every arm the browser redraws compiles clean, and its browser reader never reads the prop', async () => {
	const { compiled, diagnostics } = await serverOnlyDiagnostics(derivedPage('<p>{list}</p>'));
	expect(diagnostics).toEqual([]);
	const reader = compiled.publicRenderModule.componentDefinitions.find(
		(definition) => definition.name === 'Jobs',
	)?.residueReaderSource;
	expect(typeof reader).toBe('string');
	const read = new Function(`const slides = () => { throw new Error('read'); }; return (${reader});`)();
	expect(read({ kind: 'authored-expression', source: 'isSliding' }, { read: () => undefined })).toBeUndefined();
});

test('a value derived from a server-only prop that a redrawn arm shows is still derived by its browser reader', async () => {
	const { compiled } = await serverOnlyDiagnostics(derivedPage('<Tag mode={isSliding} />'));
	const reader = compiled.publicRenderModule.componentDefinitions.find(
		(definition) => definition.name === 'Jobs',
	)?.residueReaderSource;
	const read = new Function(`const slides = () => { throw new Error('read'); }; return (${reader});`)();
	expect(() => read({ kind: 'authored-expression', source: 'isSliding' }, { read: () => undefined })).toThrow('read');
});

const rowPage = (row: string, value: string, list = `state([{ id: 'a' }])`) => `
import { state } from '@markless/core';
function Row({ id, own }: { id: string; own: boolean }) @{ <p>{id}@if (own) { <i>own</i> }</p> }
export default function Invoice({ http }: { http: { request: Request } }) @{
	const own = ${value};
	const mine = (id: string) => own && id !== '';
	let items = ${list};
	<main>
		<button onClick={() => { items = [...items, { id: 'b' }]; }}>add</button>
		<div>@for (const item of items; key item.id) { ${row} }</div>
	</main>
}
`;
const signedIn = `http.request.headers.get('cookie') !== null`;

test.for([
	['the @if', '<p>{item.id}@if (own) { <i>own</i> }</p>', 'the @if of a row'],
	['the @if through a function', '<p>{item.id}@if (mine(item.id)) { <i>own</i> }</p>', 'the @if of a row'],
	['a component prop', '<Row id={item.id} own={own} />', 'a prop of a component in a row'],
])('%s of a row the browser builds may not read a server-only prop', async ([, row, role]) => {
	const { diagnostics } = await serverOnlyDiagnostics(rowPage(row!, signedIn));
	expect(diagnostics).toHaveLength(1);
	expect(diagnostics[0]!.message).toContain(role);

	const copied = await serverOnlyDiagnostics(rowPage(row!, `state(${signedIn})`));
	expect(copied.diagnostics).toEqual([]);
});

test('a list nothing changes may test a server-only prop in its rows', async () => {
	const page = `
export default function Invoice({ http }: { http: { request: Request } }) @{
	const own = ${signedIn};
	<div>@for (const item of [{ id: 'a' }]; key item.id) { <p>{item.id}@if (own) { <i>own</i> }</p> }</div>
}
`;
	expect((await serverOnlyDiagnostics(page)).diagnostics).toEqual([]);
});

const HEADER = `
function Header({ user }: { user?: string }) @{
	<nav>@if (user) { <a href="/account">{user}</a> } @else { <a href="/login">Sign in</a> }</nav>
}`;

test.each([
	['a local', 'const user = http.locals.user;', 'user', 'http.someField'],
	['the prop itself', '', 'http.locals.user', 'http.locals.user'],
])('a value handed to a component that reads it again gives one error, at %s it is handed as', async (_, setup, given, copied) => {
	const source = `${HEADER}
export default function Page({ http }: any) @{
	${setup}
	<main><Header user={${given}} /></main>
}
`;
	const { diagnostics } = await serverOnlyDiagnostics(source);

	expect(diagnostics).toHaveLength(1);
	expect(diagnostics[0]!.message).toContain('<Header>');
	expect(diagnostics[0]!.message).toContain('"user"');
	expect(diagnostics[0]!.suggestions?.[0]?.message).toContain(`let user = state(${copied})`);
	expect(diagnostics[0]!.primarySpan!.start).toBeGreaterThan(source.indexOf('<Header'));
});

test('code of the component that reads the value is where the one error points', async () => {
	const source = `import { computed } from '@markless/core';
function List({ at }: { at: string }) @{
	const items = computed(async () => (await fetch(new URL('/items', at))).text());
	<section>@try { <p>{items}</p> } @pending { <p>Loading</p> }</section>
}
export default function Page({ http }: any) @{
	<main><List at={http.request.url} /></main>
}
`;
	const { diagnostics } = await serverOnlyDiagnostics(source);

	expect(diagnostics).toHaveLength(1);
	expect(diagnostics[0]!.primarySpan!.start).toBe(source.indexOf('at))'));
	expect(diagnostics[0]!.suggestions?.[0]?.message).toContain('let at = state(http.request.url)');
});

test('two values handed to one component give an error each, at its own read', async () => {
	const source = `import { computed } from '@markless/core';
function Two({ at, by }: { at: string; by: string }) @{
	const items = computed(async () => (await fetch(at)).status + by);
	<section>@try { <p>{items}</p> } @pending { <p>Loading</p> }</section>
}
export default function Page({ http }: any) @{
	<main><Two at={http.request.url} by={http.request.method} /></main>
}
`;
	const { diagnostics } = await serverOnlyDiagnostics(source);

	expect(diagnostics.map(({ primarySpan }) => primarySpan!.start).sort()).toEqual([
		source.indexOf('at)).status'),
		source.indexOf('by);'),
	]);
});

test('a spread is told to hand over each value by name', async () => {
	const { diagnostics } = await serverOnlyDiagnostics(`${HEADER}
export default function Page({ http }: any) @{
	<main><Header {...http.locals} /></main>
}
`);

	expect(diagnostics).toHaveLength(1);
	expect(diagnostics[0]!.message).toContain('{...http.locals}');
	expect(diagnostics[0]!.suggestions?.[0]?.message).toContain('state(http.locals.someField)');
});

test('an async computed is sent to an API route, and nothing else is advised', async () => {
	const { diagnostics } = await serverOnlyDiagnostics(`
import { computed } from '@markless/core';
import { ordersOf } from './orders.ts';
export default function Page({ http }: any) @{
	const orders = computed(async () => ordersOf(http.locals.user));
	<main>@try { <p>{orders.length}</p> } @pending { <p>Loading</p> }</main>
}
`);

	expect(diagnostics).toHaveLength(1);
	const advice = diagnostics[0]!.suggestions!.map(({ message }) => message).join(' ');
	expect(advice).toContain('`api/`');
	expect(advice).not.toContain('state(');
});

const page = (markup: string, body = '') => `
import { state } from '@markless/core';

export default function Members({ http }: { http: { locals: { staff?: string; orders: { id: number; open: boolean }[] } } }) @{
	${body}
	<main>${markup}</main>
}
`;

test.each([
	['an @if', '@if (http.locals.staff) { <p>Members only content</p> } @else { <p>Members only</p> }', 'the @if of its markup', 'http.locals.staff', '@if'],
	['an @if with an operator', '@if (!http.locals.staff) { <p>Sign in</p> }', 'the @if of its markup', '!http.locals.staff', '@if'],
	['a text', '<p>{http.locals.staff}</p>', 'its markup', 'http.locals.staff', 'http.locals.staff'],
	['a text with an operator', "<p>{http.locals.staff ?? 'nobody'}</p>", 'its markup', "http.locals.staff ?? 'nobody'", "http.locals.staff ?? 'nobody'"],
	['an @for', '<ul>@for (const order of http.locals.orders; key order.id) { <li>{order.id}</li> }</ul>', 'an @for of its markup', 'http.locals.orders', 'http.locals.orders'],
	['an @for over some of a list', '<ul>@for (const order of http.locals.orders.filter((order) => order.open); key order.id) { <li>{order.id}</li> }</ul>', 'an @for of its markup', 'http.locals.orders.filter((order) => order.open)', 'http.locals.orders.filter((order) => order.open)'],
	['a text in an arm that state opens', '@if (open) { <p>{http.locals.staff}</p> }<button onClick={() => (open = !open)}>Open</button>', 'its markup', 'http.locals.staff', 'http.locals.staff', 'let open = state(false);'],
])('%s that reads a server-only prop gets one error, and its advice compiles', async (_, markup, place, read, at, body = '') => {
	const source = page(markup, body);
	const { diagnostics } = await serverOnlyDiagnostics(source);

	expect(diagnostics).toHaveLength(1);
	const [{ message, primarySpan, suggestions }] = diagnostics as [(typeof diagnostics)[number]];
	expect(message).toContain(`in ${place}: \`${read}\``);
	expect(source.slice(primarySpan!.start, primarySpan!.end)).toBe(at);

	const copy = `let value = state(${read});`;
	expect(suggestions?.[0]?.message).toContain(copy.slice(0, -1));
	const advised = page(markup.replace(read, 'value'), `${body}${copy}`);
	const { compiled } = await serverOnlyDiagnostics(advised);
	expect(collectTsrxModuleDiagnostics(compiled)).toEqual([]);
});

test('a condition that also reads state is not offered as one copy', async () => {
	const { diagnostics } = await serverOnlyDiagnostics(
		page('@if (open && http.locals.staff) { <p>x</p> }<button onClick={() => (open = !open)}>Open</button>', 'let open = state(false);'),
	);

	expect(diagnostics).toHaveLength(1);
	expect(diagnostics[0]!.message).toContain('`open && http.locals.staff`');
	expect(diagnostics[0]!.suggestions?.[0]?.message).toContain('state(http.someField)');
});
