// attach on a keyed @for row runs on every renderer: rows the browser builds run it once they are in the page, rows the server
// drew start it on the row's onIdle, onVisible or an event inside it, and a row that goes runs its cleanup once.
import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { resetRowAttachLog, rowAttachLog } from '../../fixtures/row-attach-log.ts';
import { App as InlineArrow } from '../../fixtures/row-attach-arrow.tsui';
import { App as ArrowItem } from '../../fixtures/row-attach-arrow-item.tsui';
import { App as PropRows } from '../../fixtures/row-attach-prop.tsui';
import { App as ConstantArg } from '../../fixtures/row-attach-constant.tsui';
import { App as ItemInput } from '../../fixtures/row-attach-item-input.tsui';
import { App as NamedFunction } from '../../fixtures/row-attach-named.tsui';
import { App as ReadsRow } from '../../fixtures/row-attach-reads-row.tsui';
import { App as SharedRows } from '../../fixtures/row-attach-shared.tsui';

beforeEach(() => resetRowAttachLog());
afterEach(() => cleanup());

function press(container: HTMLElement, op: string): void {
	const button = container.querySelector<HTMLButtonElement>(`button[data-op="${op}"]`);
	if (!button) throw new Error(`Expected the ${op} button.`);
	button.click();
}

const sorted = (lines: readonly string[]) => [...lines].sort();

// Each case: what attach logs for rows A and B, then for an added C, then the cleanup when A is dropped.
const CASES = [
	{ name: 'attach reads the row', ssr: () => renderSSR(ReadsRow), csr: () => render(ReadsRow), a: 'attach a A', b: 'attach b B', c: 'attach c C', gone: 'cleanup a A' },
	{ name: 'a constant argument', ssr: () => renderSSR(ConstantArg), csr: () => render(ConstantArg), a: 'attach const A', b: 'attach const B', c: 'attach const C', gone: 'cleanup const A' },
	{ name: 'a function from the same file', ssr: () => renderSSR(NamedFunction), csr: () => render(NamedFunction), a: 'attach mark A', b: 'attach mark B', c: 'attach mark C', gone: 'cleanup mark A' },
	{ name: 'an inline arrow that reads no row', ssr: () => renderSSR(InlineArrow), csr: () => render(InlineArrow), a: 'attach mark A', b: 'attach mark B', c: 'attach mark C', gone: 'cleanup mark A' },
	{ name: 'rows from a shared() store', ssr: () => renderSSR(SharedRows), csr: () => render(SharedRows), a: 'attach shared A', b: 'attach shared B', c: 'attach shared C', gone: 'cleanup shared A' },
] as const;

for (const each of CASES) {
	test(`client-rendered: ${each.name} runs per row, for an added row, and cleans up a dropped row once`, async () => {
		const container = (await each.csr()).container as HTMLElement;
		await expect.poll(() => sorted(rowAttachLog())).toEqual([each.a, each.b]);
		press(container, 'add');
		await expect.poll(() => sorted(rowAttachLog())).toEqual([each.a, each.b, each.c]);
		press(container, 'drop');
		await expect.poll(() => rowAttachLog().filter((line) => line.startsWith('cleanup'))).toEqual([each.gone]);
		expect(rowAttachLog()).toHaveLength(4);
	});

	test(`server-rendered: ${each.name} starts on the row's trigger, runs for an added row, and cleans up a dropped row once`, async () => {
		const container = (await each.ssr()).container as HTMLElement;
		// A click on a row is the trigger for the rows that start on an event; the others start on idle or when visible.
		for (const row of container.querySelectorAll<HTMLElement>('li[data-row]')) row.click();
		await expect.poll(() => sorted(rowAttachLog())).toEqual([each.a, each.b]);
		press(container, 'add');
		await expect.poll(() => sorted(rowAttachLog())).toEqual([each.a, each.b, each.c]);
		press(container, 'drop');
		await expect.poll(() => rowAttachLog().filter((line) => line.startsWith('cleanup'))).toEqual([each.gone]);
		expect(rowAttachLog()).toHaveLength(4);
	});
}

test('a server-drawn row with a click handler starts its attach once the page is idle, with no click', async () => {
	await renderSSR(NamedFunction);
	await expect.poll(() => sorted(rowAttachLog())).toEqual(['attach mark A', 'attach mark B']);
});

for (const [mode, draw] of [['client-rendered', () => render(ItemInput)], ['server-rendered', () => renderSSR(ItemInput)]] as const) {
	test(`${mode}: a write that changes a row's argument cleans its behavior up and runs it again, and leaves other rows alone`, async () => {
		const container = (await draw()).container as HTMLElement;
		await expect.poll(() => sorted(rowAttachLog())).toEqual(['attach 1 A', 'attach 1 B']);
		press(container, 'bump');
		await expect.poll(() => rowAttachLog().slice(2)).toEqual(['cleanup 1 B', 'attach 2 B']);
	});
}

for (const [mode, draw] of [['client-rendered', () => render(ArrowItem)], ['server-rendered', () => renderSSR(ArrowItem)]] as const) {
	test(`${mode}: an inline arrow that reads the row's item runs with that row's item, for an added row too`, async () => {
		const container = (await draw()).container as HTMLElement;
		await expect.poll(() => sorted(rowAttachLog())).toEqual(['attach seen a LI', 'attach seen b LI']);
		press(container, 'add');
		await expect.poll(() => sorted(rowAttachLog())).toEqual(['attach seen a LI', 'attach seen b LI', 'attach seen c LI']);
	});
}

for (const [mode, draw] of [['client-rendered', () => render(PropRows)], ['server-rendered', () => renderSSR(PropRows)]] as const) {
	test(`${mode}: a child's prop passed to its rows' attach arrives as the parent passed it`, async () => {
		await draw();
		await expect.poll(() => sorted(rowAttachLog())).toEqual(['attach T A', 'attach T B']);
	});
}
