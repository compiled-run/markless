import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { UNLINKED_RENDER } from './support/unlinked-render.ts';

const ROW_MINT_UNSUPPORTED = 'MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED';

async function compile(source: string) {
	const result = await compileTsrxModule({ filename: 'src/Page.tsui', source, symbols: [] });
	return {
		repeat: result.protocolView.keyedRepeats?.[0],
		rowMintCodes: result.publicRenderPlan.diagnostics
			.map((diagnostic) => diagnostic.code)
			.filter((code) => code === ROW_MINT_UNSUPPORTED),
	};
}

test('a row whose @if reads only the row item patches from its row template instead of being rebuilt', async () => {
	const { repeat, rowMintCodes } = await compile(`
import { state } from '@markless/core';

export function App() @{
	let todos = state([{ id: 'a', done: false, title: 'A' }]);

	<ul>
		@for (const todo of todos; key todo.id) {
			<li>@if (todo.done) { <s>{todo.title}</s> } @else { <span>{todo.title}</span> }</li>
		}
	</ul>
}
`);
	expect(repeat?.rowComponent).toBeUndefined();
	expect(repeat?.rowTemplate?.branchSlots?.[0]?.arms.map((arm) => arm.html)).toEqual([
		'<s><!--markless-slot:0--></s>',
		'<span><!--markless-slot:0--></span>',
	]);
	expect(rowMintCodes).toEqual([]);
});

test.each([
	['a list that changes', 'items', true],
	['a constant list', 'FIXED', false],
])('a row of %s names the arms the browser draws when page state or a changing item picks a component', async (_name, list, itemsChange) => {
	const compileRow = (row: string) =>
		compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `import { state } from '@markless/core';

const FIXED = [{ id: 'a', on: true }];

function Icon({ name }) @{
	<i>{name}</i>
}

export function Board() @{
	let items = state([{ id: 'a', on: true }]);
	let openId = state('');
	<ul onClick={() => { items = [...items, { id: 'b', on: false }]; openId = 'a'; }}>
		@for (const item of ${list}; key item.id) { ${row} }
	</ul>
}
`,
			symbols: [],
		});
	const drawsArms = (result: Awaited<ReturnType<typeof compileRow>>) =>
		result.runtimeDemandMap.payloadRecords.some((record) =>
			record.runtimeModuleIds.includes('web/fns/row-arm-mint'),
		);
	const drawnBranches = (result: Awaited<ReturnType<typeof compileRow>>) =>
		(result.protocolView.keyedRepeats ?? [])
			.flatMap((repeat) => repeat.rowTemplate?.branchSlots ?? [])
			.filter((branch) => 'drawnArms' in branch);
	const picked = await compileRow('<li>@if (item.id === openId) { <Icon name={item.id} /> } @else { <b>shut</b> }</li>');
	expect(drawnBranches(picked)).toHaveLength(1);
	expect(drawnBranches(picked)[0]).toHaveProperty('drawnArms.length', 2);
	expect(drawsArms(picked)).toBe(true);
	const plain = await compileRow('<li>@if (item.id === openId) { <i>{item.id}</i> } @else { <b>shut</b> }</li>');
	expect(drawnBranches(plain)).toEqual([]);
	expect(drawsArms(plain)).toBe(false);
	const byItem = await compileRow('<li>@if (item.on) { <Icon name={item.id} /> } @else { <b>off</b> }</li>');
	expect(drawnBranches(byItem)).toHaveLength(itemsChange ? 1 : 0);
	expect(drawsArms(byItem)).toBe(itemsChange);
	const byKey = await compileRow(`<li>@if (item.id === 'a') { <Icon name={item.id} /> } @else { <b>off</b> }</li>`);
	expect(drawsArms(byKey)).toBe(false);
});

test.each([
	['an @if in a component', '<li><Count /><Shut item={item} /></li>', true],
	['an @if inside another', '<li><Count />@if (all) { <p>@if (item.on) { <b>on</b> }</p> }</li>', true],
	["only the row's own @if", '<li><Count />@if (item.on) { <b>on</b> }</li>', false],
	['no @if', '<li><Count /><Count /></li>', false],
])('a row says whether an @if stands below its own ones: %s', async (_name, row, swaps) => {
	const { repeat } = await compile(`
import { state } from '@markless/core';

function Count() @{
	let count = state(0);
	<b onClick={() => count++}>{count}</b>
}

function Shut({ item }) @{
	<i>@if (item.on) { <b>on</b> }</i>
}

export function App() @{
	let items = state([{ id: 'a', on: true }]);
	let all = state(true);
	<ul onClick={() => { items = items.map((item) => ({ ...item, on: !item.on })); all = !all; }}>
		@for (const item of items; key item.id) { ${row} }
	</ul>
}
`);
	expect(repeat?.rowComponent?.rowChunkId).toBeDefined();
	expect(repeat?.rowComponent?.swapsContent).toBe(swaps || undefined);
});

const fields = (field: string, list = 'let items = state([{ id: 1, on: true }]);') => `
import { state } from '@markless/core';

function Field({ on }) @{ <div>${field}</div> }

export function App() @{
	${list}
	<ul onClick={() => { items = items.map((item) => ({ ...item, on: !item.on })); }}>
		@for (const item of items; key item.id) { <Field on={item.on} /> }
	</ul>
}
`;

test.each([
	['an @if', '@if (on) { <b>on</b> }', true],
	['a field beside text', "<input />{on ? 'on' : ''}", true],
	['a select', "<select><option>a</option></select>{on ? 'on' : ''}", true],
	['an editable element', "<p contentEditable>a</p>{on ? 'on' : ''}", true],
	['a field in a nested list', "<ul>@for (const n of [1, 2]; key n) { <li><textarea /></li> }</ul>{on ? 'on' : ''}", true],
	['an @if only in a nested list', "<ul>@for (const n of [1, 2]; key n) { <li>@if (on) { <b>{n}</b> }</li> }</ul>", false],
	['neither', "<b>{on ? 'on' : ''}</b>", false],
])('a row that is one component is marked when it holds a field or an @if: %s', async (_name, content, swaps) => {
	const { protocolView, semanticGraph } = await compileTsrxModule({ filename: 'src/Page.tsui', source: fields(content), symbols: [] });
	const items = semanticGraph.keyedRepeats.find(({ collectionSource }) => collectionSource === 'items')!;
	const repeat = protocolView.keyedRepeats?.find(({ id }) => id === items.id);
	expect(repeat?.rowComponent).toBeDefined();
	expect(repeat?.rowComponent?.rowChunkId).toBeUndefined();
	expect(repeat?.rowComponent?.swapsContent).toBe(swaps || undefined);
});

test.each([
	['a constant', '<List items={ITEMS} />', '', undefined, undefined],
	['a constant, two components up', '<Between items={ITEMS} />', '', undefined, undefined],
	['state', '<List items={items} />', '', undefined, true],
	['a constant, but the list can be used in other files', '<List items={ITEMS} />', 'export ', undefined, true],
	['a constant, and no other file changes it', '<List items={ITEMS} />', 'export ', {}, undefined],
	['a constant, and another file changes it', '<List items={ITEMS} />', 'export ', { List: ['items'] }, true],
	['state in this file, whatever other files do', '<List items={items} />', 'export ', {}, true],
])('rows with an @if are marked only while something can change them: the list is given %s', async (_name, use, exported, changingProps, swaps) => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';

const ITEMS = [{ id: 1, on: true }];

function Row({ on }) @{ <li>@if (on) { <b>on</b> }</li> }

${exported}function List({ items }) @{ <ul>@for (const item of items; key item.id) { <Row on={item.on} /> }</ul> }

${use.includes('Between') ? 'function Between({ items }) @{ <List items={items} /> }' : ''}

export function App() @{
	let items = state([{ id: 1, on: true }]);
	<main onClick={() => { items = []; }}>${use}</main>
}
`,
		symbols: [],
		...(changingProps && { changingProps }),
	});
	expect(result.protocolView.keyedRepeats?.[0]?.rowComponent).toBeDefined();
	expect(result.protocolView.keyedRepeats?.[0]?.rowComponent?.swapsContent).toBe(swaps);
});

test.each([
	['a field', "<label><input />{on ? 'on' : ''}</label>", true],
	['an @if beside a list', '<div>@if (on) { <b>on</b> }<ul>@for (const n of [1, 2]; key n) { <li>{n}</li> }</ul></div>', true],
	['neither', "<b>{on ? 'on' : ''}</b>", undefined],
])('a row component from another file says what its rows hold: %s', async (_name, markup, swaps) => {
	const child = await compileTsrxModule({ filename: 'src/field.tsui', source: `export function Field({ on }) @{ ${markup} }`, symbols: [] });
	const importedModuleInterfaces = { './field.tsui': child.moduleGraphInterface };
	const page = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: fields('').replace(/function Field.*\n/, '').replace("from '@markless/core';", "from '@markless/core';\nimport { Field } from './field.tsui';"),
		symbols: [],
		importedModuleInterfaces,
	});
	expect(page.protocolView.keyedRepeats?.[0]?.rowComponent).toBeDefined();
	expect(page.protocolView.keyedRepeats?.[0]?.rowComponent?.swapsContent).toBe(swaps);
});

test('a nested @for whose rows hold an @if gives the enclosing row markup to build from', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';

export function Lists() @{
	let lists = state([{ key: 'a', items: [{ id: 1, view: 'x' }] }]);

	<section>
		@for (const list of lists; key list.key) {
			<ol>@for (const item of list.items; key item.id) { <li>@if (item.view === "x") { <b>x</b> }</li> }</ol>
		}
	</section>
}
`,
		symbols: [],
	});
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.rowTemplate?.html).toBe('<ol><!--markless-slot:0--></ol>');
	expect(inner?.enclosingRow?.repeatId).toBe(outer?.id);
	expect(inner?.rowTemplate?.branchSlots).toHaveLength(1);
});

test('a nested @for whose row @if holds a component still gives the enclosing row markup', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';

function Badge({ label }) @{
	<b>{label}</b>
}

export function Lists() @{
	let lists = state([{ key: 'a', items: [{ id: 1, on: true, label: 'A' }] }]);

	<section>
		@for (const list of lists; key list.key) {
			<ol>@for (const item of list.items; key item.id) { <li>@if (item.on) { <Badge label={item.label} /> } @else { <i>off</i> }</li> }</ol>
		}
	</section>
}
`,
		symbols: [],
	});
	const [outer, inner] = result.protocolView.keyedRepeats ?? [];
	expect(outer?.rowTemplate?.html).toBe('<ol><!--markless-slot:0--></ol>');
	expect(inner?.rowComponent).toEqual({
		componentName: 'Lists',
		rowChunkId: 'repeat:repeat:1:row',
	});
});

test('a nested @for whose rows hold an @if inside an @if arm runs in the browser, or is refused, never dropped', async () => {
	const compilePage = (unlinked: string) =>
		compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `
import { state } from '@markless/core';

export function Lists() @{
	let open = state(true);
	let lists = state([{ key: 'a', items: [{ id: 1, on: true }] }]);

	<section>
		<button onClick={() => open = !open}>toggle</button>
		@if (open) {
			<div>@for (const list of lists; key list.key) { <ol>@for (const item of list.items; key item.id) { <li>@if (item.on) { <b>on</b> }</li> }</ol> }</div>
		}
	</section>
}
${unlinked}`,
			symbols: [],
		});
	const shipped = await compilePage('');
	expect(shipped.symbolModules.armEscalationCandidates ?? []).toHaveLength(1);
	expect(shipped.symbolModules.diagnostics).toEqual([]);
	expect(
		(await compilePage(UNLINKED_RENDER)).symbolModules.diagnostics.filter(
			(diagnostic) => diagnostic.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
		),
	).toEqual([expect.objectContaining({ severity: 'error' })]);
});

test('a @switch row with a child component in one arm mints the same way', async () => {
	const { repeat, rowMintCodes } = await compile(`
import { state } from '@markless/core';

function Badge({ label }) @{
	let seen = state(0);
	<em onClick={() => seen = seen + 1}>{label}</em>
}

export function Board() @{
	let cards = state([{ code: 'x', kind: 'note', text: 'X' }]);

	<section>
		<ol>
			@for (const card of cards; key card.code) {
				<li class="card">
					<b>{card.code}</b>
					@switch (card.kind) {
						@case 'badge': { <Badge label={card.text} /> }
						@default: { <p>{card.text}</p> }
					}
				</li>
			}
		</ol>
	</section>
}
`);
	expect(repeat?.rowComponent).toEqual({
		componentName: 'Board',
		rowChunkId: 'repeat:repeat:0:row',
	});
	expect(rowMintCodes).toEqual([]);
});

test('a row whose @if reads page state grows and flips from its row template', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `
import { state } from '@markless/core';

export function App() @{
	let open = state(false);
	let todos = state([{ id: 'a', title: 'A' }]);

	<ul>
		<button onClick={() => open = !open}>Toggle</button>
		@for (const todo of todos; key todo.id) {
			<li>@if (open) { <s>{todo.title}</s> } @else { <span>x</span> }</li>
		}
	</ul>
}
`,
		symbols: [],
	});
	const repeat = result.protocolView.keyedRepeats?.[0];
	expect(repeat?.rowComponent).toBeUndefined();
	expect(repeat?.rowTemplate?.branchSlots?.[0]).toMatchObject({
		graphNodeId: 'state:open',
		graphPath: [],
	});
	expect(
		result.publicRenderPlan.diagnostics.filter(
			(diagnostic) => diagnostic.code === ROW_MINT_UNSUPPORTED,
		),
	).toEqual([]);
});

test('an owner element with its own handler inside an arm rides the row template as an arm event', async () => {
	const { repeat, rowMintCodes } = await compile(`
import { state } from '@markless/core';

export function App() @{
	let picked = state('');
	let todos = state([{ id: 'a', done: false }]);

	<ul>
		<output>{picked}</output>
		@for (const todo of todos; key todo.id) {
			<li>@if (todo.done) { <button onClick={() => picked = 'done'}>Done</button> } @else { <span>open</span> }</li>
		}
	</ul>
}
`);
	expect(repeat?.rowComponent).toBeUndefined();
	expect(repeat?.rowEvents).toEqual([
		expect.objectContaining({ hostPath: [0], eventName: 'click', arm: { slot: 0, arm: 0 } }),
	]);
	expect(rowMintCodes).toEqual([]);
});

test.each([
	`
function Count({ label }) @{
	let seen = state(0);
	<button onClick={() => seen++}>{label}</button>
}

export function App() @{
	let views = state([{ id: 1, label: 'A' }]);
	<section>
		@for (const view of views; key view.id) {
			<div data-row={view.id}><Count label={view.label} /><Count label={view.label} /></div>
		}
	</section>
}
`,
	`
function Tag({ text }) @{
	<b>{text}</b>
}

function Note({ text }) @{
	let open = state(false);
	<small onClick={() => (open = !open)}>{text}</small>
}

export function Board() @{
	let entries = state([{ key: 'a', text: 'A' }]);
	<ul>
		@for (const entry of entries; key entry.key) {
			<li><Tag text={entry.text} /><em>and</em><Note text={entry.text} /><Tag text="x" /></li>
		}
	</ul>
}
`,
])('a row element holding sibling components renders the row chunk whole', async (body) => {
	const { repeat, rowMintCodes } = await compile(
		`import { state } from '@markless/core';\n${body}`,
	);
	expect(repeat?.rowComponent).toEqual({
		componentName: body.includes('Board') ? 'Board' : 'App',
		rowChunkId: 'repeat:repeat:0:row',
	});
	expect(repeat?.rowTemplate).toBeUndefined();
	expect(rowMintCodes).toEqual([]);
});

test.each([
	[
		'two components beside a delete button',
		`<li><Icon name={item.t} /><Count label={item.t} /><span>{mark}</span><button onClick={() => (items = items.filter((x) => x !== item))}>x</button></li>`,
	],
	[
		'a component beside a nested @for',
		`<li><Icon name={item.t} /><ol>@for (const tag of item.tags; key tag) { <li>{tag}</li> }</ol><button onClick={() => (mark = mark + 1)}>+</button></li>`,
	],
	[
		'nested rows holding a component',
		`<li><b>{item.t}</b><ol>@for (const tag of item.tags; key tag) { <Icon name={tag} /> }</ol></li>`,
	],
	[
		'a @switch whose component arms read page state',
		`<li>@switch (item.kind) { @case 'icon': { <><Icon name={item.t} /><span>{items.length}</span></> } @default: { <><Count label={item.t} /><span>{mark}</span></> } }<button onClick={() => (items = items.filter((x) => x !== item))}>x</button></li>`,
	],
])(
	'a row holding %s renders in the browser, so the list warns about nothing',
	async (_shape, row) => {
		const result = await compileTsrxModule({
			filename: 'src/Page.tsui',
			source: `import { state } from '@markless/core';

function Icon({ name }) @{
	<i>{name}</i>
}

function Count({ label }) @{
	let seen = state(0);
	<em onClick={() => seen++}>{label}{seen}</em>
}

export function Board() @{
	let items = state([{ id: 'a', t: 'A', kind: 'icon', tags: ['x'] }]);
	let mark = state(0);
	<ul>
		<button onClick={() => (items = [...items, { id: 'b', t: 'B', kind: 'count', tags: ['y'] }])}>add</button>
		@for (const item of items; key item.id) {
			${row}
		}
	</ul>
}
`,
			symbols: [],
		});
		const outer = result.protocolView.keyedRepeats?.[0];
		expect(outer?.rowComponent ?? outer?.rowTemplate).toBeDefined();
		expect(
			result.publicRenderPlan.diagnostics.filter((diagnostic) =>
				[ROW_MINT_UNSUPPORTED, 'MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED'].includes(
					diagnostic.code,
				),
			),
		).toEqual([]);
	},
);

test.each([
	[
		'a page value sharing its element with another node',
		`<li><Icon name={item.t} /><Icon name={item.id} /><span>{mark}<i>so far</i></span></li>`,
		'shows `mark`, which reads page state, beside something else in the same element',
	],
	[
		'a page value after a component and a list in one element',
		`<li><Icon name={item.t} />@for (const tag of item.tags; key tag) { <i>{tag}</i> }<b>{mark}</b></li>`,
		'after a component or list whose number of elements is only known when it renders',
	],
	[
		'an @if over page state whose arm renders a component beside a nested @for',
		`<li><Icon name={item.t} />@if (mark > 0) { <div><Icon name={item.t} />@for (const tag of item.tags; key tag) { <i>{tag}</i> }</div> }</li>`,
		'This @for row holds @if',
	],
	[
		'a nested @for with an @empty block beside a component',
		`<li><Icon name={item.t} /><ol>@for (const tag of item.tags; key tag) { <i>{tag}</i> } @empty { <i>none</i> }</ol></li>`,
		'This @for row holds a nested @for with an @empty block',
	],
])('a row holding %s is refused by name', async (_shape, row, reason) => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `import { state } from '@markless/core';

function Icon({ name }) @{
	<i>{name}</i>
}

export function Board() @{
	let items = state([{ id: 'a', t: 'A', tags: ['x'] }]);
	let mark = state(0);
	<ul>
		<button onClick={() => { items = [...items, { id: 'b', t: 'B', tags: [] }]; mark++; }}>add</button>
		@for (const item of items; key item.id) {
			${row}
		}
	</ul>
}
`,
		symbols: [],
	});
	const outer = result.protocolView.keyedRepeats?.[0];
	expect(outer?.rowComponent ?? outer?.rowTemplate).toBeUndefined();
	expect(
		result.publicRenderPlan.diagnostics
			.filter((diagnostic) => diagnostic.code === ROW_MINT_UNSUPPORTED)
			.map((diagnostic) => diagnostic.message),
	).toEqual([expect.stringContaining(reason)]);
});

test.each([
	['its own text', '<li><Icon /><Icon /><b>{i}</b></li>', {}],
	['text beside a component', '<li>{i}.<Icon /><Icon /></li>', { indexName: 'i' }],
	['a prop', '<li><Icon name={i} /><Icon /></li>', { indexName: 'i' }],
	['an arm page state picks', '<li>@if (mark) { <Icon name={i} /> } @else { <b>n</b> }</li>', { indexName: 'i' }],
	['projected text', '<li><Box>{i}</Box></li>', { indexName: 'i' }],
	['nothing', '<li><Icon /><Icon /></li>', {}],
	['an outer prop', '<li>@for (const tag of item.tags; key tag) { <p><Icon name={item.id} /><Icon /></p> }</li>', { readsOuterRow: true }],
	['its own outer text', '<li>@for (const tag of item.tags; key tag) { <p><b>{item.id}</b><Icon /><Icon /></p> }</li>', {}],
])('a component row records its place only when it shows it where no patch reaches: %s', async (_name, row, expected) => {
	const { protocolView } = await compileTsrxModule({
		filename: 'src/Page.tsui',
		source: `import { state } from '@markless/core';
function Icon({ name }) @{ <i>{name}</i> }
function Box({ children }) @{ <em>{children}</em> }
export function Board() @{
	let items = state([{ id: 'a', tags: ['x'] }]);
	let mark = state(false);
	<ul onClick={() => { items = [...items].reverse(); mark = true; }}>
		@for (const item of items; index i; key item.id) { ${row} }
	</ul>
}
`,
		symbols: [],
	});
	const { indexName, readsOuterRow } = protocolView.keyedRepeats!.at(-1)!;
	expect({ ...(indexName && { indexName }), ...(readsOuterRow && { readsOuterRow }) }).toEqual(expected);
});
