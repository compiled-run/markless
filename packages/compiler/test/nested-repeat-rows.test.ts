import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { UNLINKED_RENDER } from './support/unlinked-render.ts';

/**
 * A `@for` inside another `@for`'s row renders once per enclosing row. Its record
 * names the enclosing repeat and the path from each enclosing row to its parent,
 * so the browser wires one instance per enclosing row; a collection spelled as a
 * path on the enclosing row item is read through that item.
 */
async function compile(source: string) {
	return compileTsrxModule({ filename: 'src/nested.tsui', source, symbols: [] });
}

function errors(result: Awaited<ReturnType<typeof compile>>) {
	return [
		...result.semanticGraph.diagnostics,
		...result.stateLowering.diagnostics,
		...result.symbolModules.diagnostics,
	].filter((diagnostic) => diagnostic.severity === 'error');
}

const library = (inner: string, extra = '') => `import { state } from '@markless/core';
export function Library() @{
	let shelves = state([{ id: 's', opened: 0, books: [{ isbn: '1', reads: 0 }] }]);
	const tags = state([{ isbn: 't', reads: 0 }]);
	let opened = state('');
	<>
		<section>
			@for (const shelf of shelves; key shelf.id) {
				<article>
					<h2>{shelf.id}</h2>
					<ul>
						@for (const book of ${inner}; key book.isbn) {
							<li><button onClick={() => { opened = book.isbn;${extra} }}>{book.isbn}</button></li>
						}
					</ul>
				</article>
			}
		</section>
		<p>{opened}</p>
	</>
}
`;

test('a nested @for over the enclosing row item names its enclosing repeat and parent path', async () => {
	const result = await compile(library('shelf.books'));
	expect(errors(result)).toEqual([]);
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer).not.toHaveProperty('enclosingRow');
	expect(inner?.enclosingRow).toEqual({
		repeatId: outer?.id,
		parentHostPath: [1],
		itemPath: ['books'],
	});
	expect(inner?.collectionGraphNodeId).toBe('state:shelves');
	expect(inner?.collectionPath).toEqual(['*', 'books']);
	expect(inner?.rowEvents).toEqual([
		expect.objectContaining({ hostPath: [0], eventName: 'click' }),
	]);
});

test('a nested @for over a graph collection still wires once per enclosing row', async () => {
	const result = await compile(library('tags'));
	expect(errors(result)).toEqual([]);
	const inner = result.protocolView.keyedRepeats?.[1];
	expect(inner?.collectionGraphNodeId).toBe('state:tags');
	expect(inner?.enclosingRow).toEqual({ repeatId: 'repeat:0', parentHostPath: [1] });
});

test('an enclosing row whose nested rows can all be minted ships a row template', async () => {
	const result = await compile(library('shelf.books'));
	const [outer] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.rowTemplate?.html).toBe(
		'<article><h2><!--markless-slot:0--></h2><ul><!--markless-slot:1--></ul></article>',
	);
	expect(
		result.publicRenderPlan.diagnostics.filter(
			(diagnostic) => diagnostic.code === 'MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED',
		),
	).toEqual([]);
});

test('a write through a nested row item reaches its element through the enclosing row', async () => {
	const result = await compile(library('shelf.books', ' book.reads++; shelf.opened++;'));
	expect(errors(result)).toEqual([]);
	const handler = result.symbolModules.modules.find((module) => module.kind === 'event-handler');
	expect(handler?.source).toContain(
		'marklessRowItemPath(context, "state:shelves", marklessRowItemPath(context, "state:shelves", [], "shelf", ["id"], ["books"]), "book", ["isbn"], ["reads"])',
	);
	expect(handler?.source).toContain(
		'marklessRowItemPath(context, "state:shelves", [], "shelf", ["id"], ["opened"])',
	);
});

test('nested rows reading the enclosing item through an expression fail the compile', async () => {
	const result = await compile(library('shelf.books.filter((book) => book.isbn)'));
	expect(result.semanticGraph.diagnostics).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_ROW_HANDLERS_UNWIRED',
			severity: 'error',
			message: expect.stringContaining('@for (const shelf of ...)'),
		}),
	]);
});

test('nested rows inside an enclosing @for keyed by position wire per enclosing row and mint new ones', async () => {
	const result = await compile(
		library('shelf.books').replace('shelves; key shelf.id', 'shelves; index slot; key slot'),
	);
	expect([...errors(result), ...result.publicRenderPlan.diagnostics]).toEqual([]);
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.indexKey).toBe(true);
	expect(outer?.rowTemplate).toBeDefined();
	expect(inner?.enclosingRow).toEqual({
		repeatId: outer?.id,
		parentHostPath: [1],
		itemPath: ['books'],
	});
});

const seats = (row: (inner: string) => string) => `import { state } from '@markless/core';
type Seat = { sold?: boolean; picked?: boolean };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export default function Seats() @{
	let rows = state<Seat[][]>([[{}, { sold: true }], [{}, {}]]);
	function clear() {
		for (const row of rows) for (const s of row) s.picked = false;
	}
	<>
		<div>
			@for (const row of rows; index r; key r) {
				${row(`@for (const seat of row; index n; key n) {
					<button aria-pressed={!!seat.picked} onClick={() => (seat.picked = !seat.picked)}>
						{LETTERS[r]}{n + 1}
					</button>
				}`)}
			}
		</div>
		<button onClick={clear}>Clear</button>
	</>
}
`;

test('a nested @for over the enclosing row item itself, inside rows keyed by position, wires per row', async () => {
	const result = await compile(seats((inner) => `<p>${inner}</p>`));
	expect([...errors(result), ...result.publicRenderPlan.diagnostics]).toEqual([]);
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.indexKey).toBe(true);
	expect(outer?.rowTemplate).toBeDefined();
	expect(inner?.enclosingRow).toEqual({ repeatId: outer?.id, parentHostPath: [], itemPath: [] });
	expect(inner?.collectionGraphNodeId).toBe('state:rows');
	expect(inner?.collectionPath).toEqual(['*']);
	const handlers = result.symbolModules.modules
		.filter((module) => module.kind === 'event-handler')
		.map((module) => module.source)
		.join('\n');
	expect(handlers).toContain(
		'marklessRowItemPath(context, "state:rows", marklessRowItemPath(context, "state:rows", [], "row", null, []), "seat", null, ["picked"])',
	);
	expect(handlers).toContain('marklessElementPath(context, "state:rows", [], row, [])');
});

test('an enclosing row that is only the nested @for, with no element of its own, still fails the compile', async () => {
	const result = await compile(seats((inner) => inner));
	expect([...errors(result), ...result.publicRenderPlan.diagnostics]).toContainEqual(
		expect.objectContaining({
			code: 'MARKLESS_KEYED_REPEAT_ROW_NOT_ONE_ELEMENT',
			severity: 'error',
			suggestions: [
				{
					message: expect.stringContaining(
						'Wrap the inner loop in one element, such as `<div>@for (const seat of row; ...)',
					),
				},
			],
		}),
	);
});

const staticGrid = (extra: string) => `import { state } from '@markless/core';
export default function Grid() @{
	let rows = state([['a', 'b'], ['c']]);
	let count = state(0);
	<main>
		@for (const row of rows; index r; key r) {
			<p>
				@for (const cell of row; index at; key at) {
					<span>{cell}</span>
				}
			</p>
		}
		<button onClick={() => { count++;${extra} }}>{count}</button>
	</main>
}
`;

test('nested lists keyed by position that nothing changes or clicks ship no records', async () => {
	const result = await compile(staticGrid(''));
	expect([...errors(result), ...result.publicRenderPlan.diagnostics]).toEqual([]);
	expect(result.protocolView.keyedRepeats ?? []).toEqual([]);
	const modules = (result.runtimeDemandMap.payloadRecords ?? []).flatMap((record) => record.runtimeModuleIds);
	expect(modules).not.toContain('web/fns/nested-repeats');
});

test('nested lists keyed by position ship their records once a handler writes their state', async () => {
	const result = await compile(staticGrid(" rows.push(['d']);"));
	expect(errors(result)).toEqual([]);
	expect((result.protocolView.keyedRepeats ?? []).map((repeat) => repeat.id)).toEqual(['repeat:0', 'repeat:1']);
});

test('a @for inside no other repeat carries no enclosing row', async () => {
	const result = await compile(`import { state } from '@markless/core';
export function List() @{
	const rows = state([{ id: 'a' }]);
	let picked = state('');
	<>
		<ul>
			@for (const row of rows; key row.id) {
				<li><button onClick={() => (picked = row.id)}>{row.id}</button></li>
			}
		</ul>
		<p>{picked}</p>
	</>
}
`);
	expect(result.protocolView.keyedRepeats?.[0]).not.toHaveProperty('enclosingRow');
});

test('only the nested record folds in the per-enclosing-row wiring module', async () => {
	const result = await compile(library('shelf.books'));
	const modules = (id: string) =>
		result.runtimeDemandMap.payloadRecords?.find((record) => record.recordId === `keyed-repeat:${id}`)
			?.runtimeModuleIds ?? [];
	expect(modules('repeat:1')).toContain('web/fns/nested-repeats');
	expect(modules('repeat:0')).not.toContain('web/fns/nested-repeats');
});

// Neither shape is wired per enclosing row yet, so each refuses the build by name
// rather than serving rows that go stale.
test('nested rows inside a sync @if arm run in the browser, and fail the compile where the page cannot re-render', async () => {
	const page = library('shelf.books')
		.replace('<section>', '<section>@if (opened) {<div>')
		.replace('</section>', '</div>}</section>');
	const codes = (result: Awaited<ReturnType<typeof compile>>) =>
		[...errors(result), ...result.publicRenderPlan.diagnostics].map((diagnostic) => diagnostic.code);
	const shipped = await compile(page);
	expect(codes(shipped)).not.toContain('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
	expect(shipped.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
	expect(codes(await compile(page + UNLINKED_RENDER))).toContain('MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED');
});

test('an element() handle bound in a nested row fails the compile by naming the nesting', async () => {
	const result = await compile(
		library('shelf.books')
			.replace("let opened = state('');", "let opened = state('');\n\tconst bookEls = element<HTMLElement[]>();")
			.replace("import { state } from '@markless/core';", "import { element, state } from '@markless/core';")
			.replace('<li>', '<li el={bookEls}>'),
	);
	expect(result.semanticGraph.diagnostics).toContainEqual(
		expect.objectContaining({
			code: 'MARKLESS_ROW_ELEMENT_HANDLE_UNSUPPORTED',
			severity: 'error',
			message: expect.stringContaining('nested in another @for row'),
		}),
	);
});

const board = (inner: string) => `import { state } from '@markless/core';
export function Board() @{
	let lanes = state([{ key: 'todo', label: 'To do' }]);
	let cards = state([{ id: 1, lane: 'todo', text: 'Write' }]);
	<main>
		<button onClick={() => (cards = [...cards, { id: 2, lane: 'todo', text: 'Read' }])}>add</button>
		@for (const lane of lanes; key lane.key) {
			<section>
				<h3>{lane.label}</h3>
				<ol>
					@for (const card of ${inner}; key card.id) {
						<li>{card.text}</li>
					}
				</ol>
			</section>
		}
	</main>
}
`;

test('a nested @for over an expression of the enclosing item and page state reads it per enclosing row', async () => {
	const result = await compile(board('cards.filter((card) => card.lane === lane.key)'));
	expect([...errors(result), ...result.publicRenderPlan.diagnostics]).toEqual([]);
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.rowTemplate).toBeDefined();
	expect(inner?.rowTemplate).toBeDefined();
	expect(inner?.enclosingRow).toEqual({
		repeatId: outer?.id,
		parentHostPath: [1],
		collection: {
			componentName: 'Board',
			source: 'cards.filter((card) => card.lane === lane.key)',
			reads: [{ graphNodeId: 'state:cards', path: [] }],
		},
	});
	const modules =
		result.runtimeDemandMap.payloadRecords?.find(
			(record) => record.recordId === `keyed-repeat:${inner?.id}`,
		)?.runtimeModuleIds ?? [];
	expect(modules).toEqual(
		expect.arrayContaining(['web/fns/nested-repeats', 'web/fns/nested-row-collection', 'web/fns/row-slot-mint']),
	);
	const outerModules =
		result.runtimeDemandMap.payloadRecords?.find((record) => record.recordId === `keyed-repeat:${outer?.id}`)
			?.runtimeModuleIds ?? [];
	expect(outerModules).not.toContain('web/fns/nested-row-collection');
});

test('a nested @for over an expression with the same shape under other names reads it per enclosing row', async () => {
	const source = board('cards.filter((card) => card.lane === lane.key)')
		.replaceAll('lanes', 'shelves')
		.replaceAll('lane', 'shelf')
		.replaceAll('cards', 'books')
		.replaceAll('card', 'book')
		.replace('<ol>', '<ul class="books">')
		.replace('</ol>', '</ul>');
	const result = await compile(source);
	expect([...errors(result), ...result.publicRenderPlan.diagnostics]).toEqual([]);
	expect(result.protocolView.keyedRepeats?.[1]?.enclosingRow?.collection).toEqual({
		componentName: 'Board',
		source: 'books.filter((book) => book.shelf === shelf.key)',
		reads: [{ graphNodeId: 'state:books', path: [] }],
	});
});

test('an inner list keyed by position keeps its record when a write reaches the state its expression reads', async () => {
	const records = async (press: string) => {
		const result = await compile(`import { state } from '@markless/core';
export function Page() @{
	let boxes = state([{ id: 1 }]);
	let names = state(['tea']);
	let other = state(0);
	<main onClick={() => { ${press}; }}>
		@for (const box of boxes; key box.id) {
			<p>@for (const each of names.map((text) => text.trim()); index n; key n) { <b>{each}</b> }</p>
		}
	</main>
}
`);
		expect(errors(result)).toEqual([]);
		return (result.protocolView.keyedRepeats ?? []).map(({ id }) => id);
	};
	expect(await records("names[0] = 'rye'")).toEqual(['repeat:0', 'repeat:1']);
	expect(await records('other += 1')).toEqual([]);
});
