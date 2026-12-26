import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// The shapes the async docs list as stopping the build inside @try, each with its code.
async function codesFor(body: string, recipe = 'async () => ({ total: 1, rows: [{ id: 1 }] })') {
	const source = `import { computed, state } from '@markless/core';
import { load } from './load.ts';
export default function Report() @{
	let days = state(7);
	let shelf = state<Record<string, number>>({ a: 1 });
	const report = computed(${recipe});
	<section>
		${body}
	</section>
}
`;
	const result = await compileTsrxModule({ filename: 'src/Report.tsui', source, symbols: [] });
	return [
		...result.semanticGraph.diagnostics,
		...result.publicRenderModule.diagnostics,
	]
		.filter((diagnostic) => diagnostic.severity === 'error')
		.map((diagnostic) => (diagnostic.code === 'MARKLESS_PARSE_ERROR' ? diagnostic.message : diagnostic.code));
}

test('@try needs @pending or @catch after it, and either one alone is enough', async () => {
	expect((await codesFor('@try { <p>{report.total}</p> }')).join()).toContain('TSUI1010');
	expect(await codesFor('@try { <p>{report.total}</p> } @pending { <p>…</p> }')).toEqual([]);
	expect(
		await codesFor('@try { <p>{report.total}</p> } @catch (error) { <p>{error.message}</p> }'),
	).toEqual([]);
});

test.each([
	['by its name', '{ session }', 'session'],
	['renamed', '{ session as store }', 'store'],
])('a pattern on a shared() imported %s from its .tsui file takes its values', async (_name, imported, call) => {
	const owner = await compileTsrxModule({
		filename: 'src/session.tsui',
		source: `import { computed, shared, state } from '@markless/core';
import { load } from './load.ts';
export const session = shared(() => {
	const user = computed(async () => load());
	const stock = state(3);
	return { user, stock };
});
`,
		symbols: [],
	});
	const codes = async (markup: string) => {
		const { semanticGraph } = await compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `import ${imported} from './session.tsui';
export default function Page() @{
	const { stock, user: { name } } = ${call}();
	<main>${markup}</main>
}
`,
			symbols: [],
			importedModuleInterfaces: { './session.tsui': owner.moduleGraphInterface },
		});
		return semanticGraph.diagnostics.map((diagnostic) => diagnostic.code);
	};
	expect(await codes('<p>{stock}</p>')).toEqual([]);
	expect(await codes('@try { <p>{name}</p> } @pending { <i>wait</i> }')).toEqual([]);
	expect(await codes('<p>{name}</p>')).toEqual(['MARKLESS_ASYNC_BOUNDARY_REQUIRED']);
});

test('a shared async value shown outside @try stops the build, read directly or through a computed', async () => {
	const codes = async (markup: string, more = '') => {
		const { semanticGraph } = await compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `import { computed, shared } from '@markless/core';
import { load } from './load.ts';
const session = shared(() => {
	const user = computed(async () => load());
	const hi = computed(() => 'hi ' + user.name);
	const fixed = computed(() => 'fixed');
	return { user, hi, fixed };
});
export default function Page() @{
	const here = session();
	${more}
	<main>${markup}</main>
}
`,
			symbols: [],
		});
		return semanticGraph.diagnostics.map((diagnostic) => diagnostic.code);
	};
	const REFUSED = ['MARKLESS_ASYNC_BOUNDARY_REQUIRED'];
	expect(await codes('<p>{here.hi}</p>')).toEqual(REFUSED);
	expect(await codes('<p>{here.user.name}</p>')).toEqual(REFUSED);
	expect(await codes('<p title={here.hi}>x</p>')).toEqual(REFUSED);
	expect(await codes('<p>{hi}</p>', 'const hi = here.hi;')).toEqual(REFUSED);
	expect(await codes("<p>{here.hi + '?'}</p>")).toEqual(REFUSED);
	expect(await codes('@if (here.hi) { <p>x</p> }')).toEqual(REFUSED);
	expect(await codes('<p>{here.fixed}</p>')).toEqual([]);
	expect(await codes('@try { <p>{here.hi}</p> } @pending { <i>wait</i> }')).toEqual([]);
	for (const taken of ['const { hi } = here;', 'const { hi } = session();', 'const { hi: hi } = session();']) {
		expect(await codes('<p>{hi}</p>', taken)).toEqual(REFUSED);
		expect(await codes("<p title={hi + '?'}>x</p>", taken)).toEqual(REFUSED);
		expect(await codes('@try { <p>{hi}</p> } @pending { <i>wait</i> }', taken)).toEqual([]);
	}
	expect(await codes('<p>{name}</p>', 'const { user: { name } } = session();')).toEqual(REFUSED);
	expect(await codes('<p>{fixed}</p>', 'const { fixed } = session();')).toEqual([]);
	expect(await codes('<p>{fixed}</p>', "const { fixed = 'x' } = session();")).toEqual([
		'MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED',
	]);
});

test.each([
	['two nodes in @try', '@try { <h2>a</h2>\n<p>{report.total}</p> } @pending { <p>…</p> }', 'MARKLESS_BLOCK_SIBLING_NODES'],
	['a read outside @try', '<p>{report.total}</p>', 'MARKLESS_ASYNC_BOUNDARY_REQUIRED'],
	[
		'a keyed @for over an async field outside @try',
		'<ul>@for (const row of report.rows; key row.id) { <li>{row.id}</li> }</ul>',
		'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
	],
	// TSUI 0.13 rejects an arm that does not follow its @try, so the parser names these two.
	[
		'@pending after @catch',
		'@try { <p>{report.total}</p> } @catch { <p>x</p> } @pending { <p>y</p> }',
		'@markless/yuku reported: TSUI1012: `@pending` must come right after an `@try` block. To write it as text, write `&#64;pending`.',
	],
	['@catch after an element', '<p>x</p> @catch { <p>y</p> }', '@markless/yuku reported: TSUI1012: `@catch` must come right after an `@try` or `@pending` block. To write it as text, write `&#64;catch`.'],
	[
		'an escaped @pending after @catch',
		'@try { <p>{report.total}</p> } @catch { <p>x</p> } &#64;pending { <p>y</p> }',
		'MARKLESS_ASYNC_ARM_ORDER',
	],
	['an escaped @catch after an element', '<p>x</p> &#64;catch { <p>y</p> }', 'MARKLESS_ASYNC_CATCH_WITHOUT_TRY'],
	[
		'a keyed row of two nodes that holds an @if',
		'@try { <ul>@for (const row of report.rows; key row.id) { <>@if (row.id) { <li>a</li> } @else { <li>c</li> }<li>b</li></> }</ul> } @pending { <p>…</p> }',
		'MARKLESS_KEYED_REPEAT_ROW_NOT_ONE_ELEMENT',
	],
])('%s stops the build', async (_name, body, code) => {
	expect(await codesFor(body)).toContain(code);
});

test('a lookup keyed by an awaited answer stops the build', async () => {
	expect(
		await codesFor(
			'@try { <p>{report}</p> } @pending { <p>…</p> }',
			'async () => shelf[(await load()).id]',
		),
	).toContain('MARKLESS_ASYNC_POST_AWAIT_READ');
});

test('a click handler can read fields of the async value and catch its own failed await', async () => {
	expect(
		await codesFor(`@try {
			<button onClick={async () => {
				try {
					await load(report.total);
					days = 1;
				} catch {
					days = 0;
				}
			}}>{report.total}</button>
		} @pending {
			<p>…</p>
		}`),
	).toEqual([]);
});

test('a keyed @for over an async list outside @try stops the build at the list it reads', async () => {
	const source = `import { computed } from '@markless/core';
import { load } from './load.ts';
export default function Shelf() @{
	const books = computed(async () => load());
	const titles = computed(() => books.map((book) => book.title));
	<ol>
		@for (const book of books; key book.isbn) {
			<li>{book.title}</li>
		}
		@for (const title of titles; key title) {
			<li>{title}</li>
		}
	</ol>
}
`;
	const result = await compileTsrxModule({ filename: 'src/Shelf.tsui', source, symbols: [] });
	const refused = result.semanticGraph.diagnostics.filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_ASYNC_BOUNDARY_REQUIRED',
	);
	expect(
		refused.map((diagnostic) => [
			diagnostic.message,
			source.slice(diagnostic.primarySpan!.start, diagnostic.primarySpan!.end),
		]),
	).toEqual([
		['Cannot read async computed "books" outside @try/@pending/@catch. Wrap the read in an async boundary.', 'books'],
		['Cannot read async-capable computed "titles" outside @try/@pending/@catch. Wrap the read in an async boundary.', 'titles'],
	]);
});

test('a keyed @for over an async list inside @try builds', async () => {
	expect(
		await codesFor(
			'@try { <ul>@for (const row of report.rows; key row.id) { <li>{row.id}</li> }</ul> } @pending { <p>…</p> }',
		),
	).toEqual([]);
});
