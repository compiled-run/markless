import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const UNPLACED = 'MARKLESS_KEYED_REPEAT_ROWS_UNPLACED';

async function compileList(body: string) {
	return compileTsrxModule({
		filename: 'src/Lists.tsui',
		source: `import { computed, state } from '@markless/core';

export function Lists() @{
	let items = state([{ id: 'a', on: true }]);
	let shown = state(false);
	${body}
}
`,
		symbols: [],
	});
}

const placement = (compiled: Awaited<ReturnType<typeof compileList>>) =>
	(compiled.protocolView.keyedRepeats ?? []).map((repeat) => ({
		start: repeat.rowStartOffset ?? 0,
		end: repeat.rowEndOffset,
	}));
const unplaced = (compiled: Awaited<ReturnType<typeof compileList>>) =>
	compiled.publicRenderPlan.diagnostics.filter((entry) => entry.code === UNPLACED);

test('rows after another list are counted from the parent end', async () => {
	const compiled = await compileList(`<main>
		<h2>one</h2>
		@for (const item of items; key item.id) { <p>{item.id}</p> }
		<h2>two</h2>
		@for (const item of items; key item.id) { <div>{item.id}</div> }
		<hr />
		<hr />
	</main>`);
	expect(placement(compiled)).toEqual([
		{ start: 1, end: undefined },
		{ start: 0, end: 2 },
	]);
	expect(unplaced(compiled)).toEqual([]);
});

test('a list nothing can change needs no place, until the browser has to find one of its rows', async () => {
	const fixed = async (row: string) => {
		const compiled = await compileList(`const names = computed(() => [{ id: 'a' }, { id: 'b' }]);
	<main>
		@if (shown) { <h2>one</h2> }
		@for (const name of names; key name.id) { ${row} }
		@if (shown) { <h2>two</h2> }
	</main>`);
		return unplaced(compiled).length;
	};
	expect(await fixed('<p>{name.id}</p>')).toBe(0);
	expect(await fixed('<p onClick={() => { shown = !shown; }}>{name.id}</p>')).toBe(1);
	expect(await fixed(`<p>{shown ? name.id : ''}</p>`)).toBe(1);
	expect(await fixed('<p>@if (shown) { <b>{name.id}</b> }</p>')).toBe(1);
});

test('rows after a branch and before nothing end the parent', async () => {
	const compiled = await compileList(`<ol>
		@if (shown) { <li>notice</li> }
		@for (const item of items; key item.id) { <li>{item.id}</li> }
	</ol>`);
	expect(placement(compiled)).toEqual([{ start: 0, end: 0 }]);
});

test('rows with a run-time element count on both sides are refused, not left frozen', async () => {
	const compiled = await compileList(`<section>
		@for (const item of items; key item.id) { <i>{item.id}</i> }
		<span>between</span>
		@for (const item of items; key item.id) { <b>{item.id}</b> }
		@if (shown) { <em>after</em> }
	</section>`);
	expect(unplaced(compiled).map((entry) => entry.severity)).toEqual(['error']);
	expect(unplaced(compiled)[0]!.message).toContain('@for over item');
});

const sheets = (lists: string) =>
	compileTsrxModule({
		filename: 'src/Sheets.tsrx',
		source: `import { state } from '@markless/core';

function Sheet({ label }: { readonly label: string }) @{
	<dialog>{label}</dialog>
}

export function Sheets() @{
	let open = state(false);
	let early = state([{ id: 'a' }]);
	let late = state([{ id: 'b' }]);

	<main>
		@if (open) { <Sheet label="open" /> }
		${lists}
	</main>
}
`,
		symbols: [],
	});

test('two lists after a component arm: the first is refused with its fix, and wrapping it in an element places both', async () => {
	const bare = await sheets(`@for (const sheet of early; key sheet.id) { <Sheet label={sheet.id} /> }
		@for (const sheet of late; key sheet.id) { <Sheet label={sheet.id} /> }`);
	expect(unplaced(bare).map((entry) => entry.message)).toEqual([expect.stringContaining('@for over sheet')]);
	expect(unplaced(bare)[0]!.suggestions?.[0]?.message).toContain('Wrap this @for');

	const wrapped = await sheets(`<div>@for (const sheet of early; key sheet.id) { <Sheet label={sheet.id} /> }</div>
		@for (const sheet of late; key sheet.id) { <Sheet label={sheet.id} /> }`);
	expect(unplaced(wrapped)).toEqual([]);
	expect(placement(wrapped)).toEqual([
		{ start: 0, end: undefined },
		{ start: 0, end: 0 },
	]);
});
