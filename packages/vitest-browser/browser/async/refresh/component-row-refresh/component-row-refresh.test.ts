import { userEvent } from 'vite-plus/test/browser';
import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import Board from './crr-board.tsui';
import Gates from './crr-gates.tsui';
import Notes from './crr-notes.tsui';
import Page from './crr-page.tsui';
import Projection from './crr-projection.tsui';

afterEach(cleanup);

const go = (label: string) => document.querySelector<HTMLButtonElement>(`[data-go="${label}"]`)!;
const seen = (label: string) => document.querySelector<HTMLElement>(`[data-seen="${label}"]`)!;
const picked = () => document.querySelector('[data-picked]')!.textContent;

// A message posted from a mutation is read only after every microtask of that
// task has drained, so a page caught half-written here would paint half-written.
function watchTaskEnds(describe: () => string | undefined) {
	const torn: string[] = [];
	const channel = new MessageChannel();
	channel.port1.onmessage = () => {
		const tear = describe();
		if (tear) torn.push(tear);
	};
	const observer = new MutationObserver(() => channel.port2.postMessage(null));
	observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
	return {
		torn,
		stop() {
			observer.disconnect();
			channel.port1.close();
		},
	};
}

// The rows are keyed by id and never reorder: only the derived fields move, so a
// row that stays as it was served shows the stale item.
async function pinRowsFollowTheirItems() {
	const watch = watchTaskEnds(() => {
		const text = picked();
		if (go('last')?.disabled !== (text === 'none')) return `last locked=${go('last')?.disabled} picked=${text}`;
		if (seen('last')?.hidden !== (text !== 'last')) return `last seen=${!seen('last')?.hidden} picked=${text}`;
	});
	expect(go('last').disabled).toBe(true);
	expect(seen('ben').hidden).toBe(true);

	await userEvent.click(go('ben'));
	await expect.poll(() => go('last').disabled).toBe(false);
	expect(picked()).toBe('ben');
	expect(seen('ben').hidden).toBe(false);
	expect(seen('ada').hidden).toBe(false);
	expect(
		Array.from(document.querySelectorAll('[data-entry]')).map((row) => row.getAttribute('data-entry')),
	).toEqual(['ada', 'ben', 'last']);
	// The rebuilt row keeps the focus its old row held.
	expect(document.activeElement).toBe(go('ben'));

	// A rebuilt row dispatches its own handler, and rebuilds again.
	await userEvent.click(go('last'));
	await expect.poll(() => picked()).toBe('last');
	await expect.poll(() => seen('last').hidden).toBe(false);
	expect(document.querySelectorAll('[data-entry]')).toHaveLength(3);
	watch.stop();
	expect(watch.torn).toEqual([]);
}

test('CSR: a component row re-renders when its item changes under the same key', async () => {
	await render(Page);
	await pinRowsFollowTheirItems();
});

test('SSR: a component row re-renders when its item changes under the same key', async () => {
	await renderSSR(Page);
	await pinRowsFollowTheirItems();
});

const choose = (code: string) => document.querySelector<HTMLButtonElement>(`[data-choose="${code}"]`)!;
const mark = (code: string) => document.querySelector<HTMLElement>(`[data-mark="${code}"]`)!;
const chosen = () => document.querySelector('[data-chosen]')!.textContent;
const tally = () => document.querySelector('[data-count]')!.textContent;

async function pinBoardWritesLandTogether() {
	const watch = watchTaskEnds(() => {
		const shown = [chosen(), tally(), choose('k4')?.disabled, mark('k2')?.hidden, mark('k4')?.hidden];
		const agreeing = [
			['-', '0', true, true, true],
			['k2', '1', false, false, true],
			['k4', '2', false, false, false],
		];
		if (!agreeing.some((state) => state.every((value, at) => value === shown[at])))
			return JSON.stringify(shown);
	});
	expect(choose('k4').disabled).toBe(true);

	await userEvent.click(choose('k2'));
	await expect.poll(() => choose('k4').disabled).toBe(false);
	expect([chosen(), tally(), mark('k2').hidden]).toEqual(['k2', '1', false]);

	await userEvent.click(choose('k4'));
	await expect.poll(() => mark('k4').hidden).toBe(false);
	expect([chosen(), tally()]).toEqual(['k4', '2']);
	expect(document.querySelectorAll('[data-tile]')).toHaveLength(4);
	watch.stop();
	expect(watch.torn).toEqual([]);
}

test('CSR: one handler writing rows and text lands them in one task', async () => {
	await render(Board);
	await pinBoardWritesLandTogether();
});

test('SSR: one handler writing rows and text lands them in one task', async () => {
	await renderSSR(Board);
	await pinBoardWritesLandTogether();
});

const count = (label: string) => document.querySelector(`[data-count="${label}"]`)!.textContent;
const stamp = (label: string) => document.querySelector<HTMLElement>(`[data-stamp="${label}"]`)!;
const cardGo = (label: string) => document.querySelector<HTMLButtonElement>(`[data-card-go="${label}"]`)!;
const clicks = () => document.querySelector('[data-clicks]')!.textContent;

async function pinProjectedElementsFollowTheirRow() {
	expect(['ada', 'ben', 'last'].map(count)).toEqual(['1 opened', '1 opened', '1 opened']);
	expect(cardGo('last').disabled).toBe(true);

	document.querySelector<HTMLElement>('[data-open-ben]')!.click();
	// Every row's projected element reads the page state, not only the last row's.
	await expect.poll(() => ['ada', 'ben', 'last'].map(count)).toEqual(['2 opened', '2 opened', '2 opened']);
	await expect.poll(() => cardGo('last').disabled).toBe(false);
	expect(stamp('ben').hidden).toBe(false);
	expect(stamp('last').hidden).toBe(true);

	for (const label of ['ada', 'ben', 'last'])
		document.querySelector<HTMLElement>(`[data-tap="${label}"]`)!.click();
	await expect.poll(() => clicks()).toBe('3');
	document.querySelector<HTMLElement>('[data-open-ben]')!.click();
	await expect.poll(() => ['ada', 'ben', 'last'].map(count)).toEqual(['3 opened', '3 opened', '3 opened']);
}

test('CSR: elements a row projects into its component follow their own row', async () => {
	await render(Projection);
	await pinProjectedElementsFollowTheirRow();
});

test('SSR: elements a row projects into its component follow their own row', async () => {
	await renderSSR(Projection);
	await pinProjectedElementsFollowTheirRow();
});

const parts = () => document.querySelector('[data-parts]')!.textContent;

async function pinRowKeepsItsListsWhenOnlyItsOwnElementMoves() {
	const row = document.querySelector('[data-note]')!;
	const shown = [...document.querySelectorAll('[data-parts] strong, [data-parts] span')];
	expect(parts()).toBe('Planwalkhome');
	const watch = watchTaskEnds(() => (parts() === 'Planwalkhome' ? undefined : `parts=${parts()}`));

	await userEvent.click(document.querySelector('[data-close]')!);
	await expect.poll(() => document.querySelector('[data-note]')!.getAttribute('data-open')).toBe('no');
	expect(document.querySelector('[data-label]')!.textContent).toBe('final');
	watch.stop();
	expect(watch.torn).toEqual([]);
	expect(document.querySelector('[data-note]')).toBe(row);
	expect([...document.querySelectorAll('[data-parts] strong, [data-parts] span')]).toEqual(shown);

	await userEvent.click(document.querySelector('[data-grow]')!);
	await expect.poll(parts).toBe('Planwalkhomeagain');
	expect(document.querySelector('[data-note]')).toBe(row);
	expect(row.getAttribute('data-open')).toBe('yes');
}

test('CSR: a row keeps its elements and inner lists when only its own attribute and text change', async () => {
	await render(Notes);
	await pinRowKeepsItsListsWhenOnlyItsOwnElementMoves();
});

test('SSR: a row keeps its elements and inner lists when only its own attribute and text change', async () => {
	await renderSSR(Notes);
	await pinRowKeepsItsListsWhenOnlyItsOwnElementMoves();
});

for (const [mode, mount] of [['CSR', () => render(Notes)], ['SSR', () => renderSSR(Notes)]] as const)
	test(`${mode}: a row changed and changed back before the page is updated ends on the later value`, async () => {
		await mount();
		await userEvent.click(document.querySelector('[data-close]')!);
		const look = () => [document.querySelector('[data-note]')!.getAttribute('data-open'), document.querySelector('[data-label]')!.textContent];
		await expect.poll(look).toEqual(['no', 'final']);
		await userEvent.click(document.querySelector('[data-grow]')!);
		await expect.poll(look).toEqual(['yes', 'final']);
		await userEvent.click(document.querySelector('[data-flash]')!);
		await expect.poll(() => document.querySelector('[data-flashed]')!.textContent).toBe('1');
		expect(look()).toEqual(['yes', 'final']);
	});

async function pinPressReadsTheNewProp() {
	const last = () => document.querySelector('[data-last]')!.textContent;
	const press = () => document.querySelector('[data-press="south"]')!;
	await userEvent.click(press());
	await expect.poll(last).toBe('south safe');
	await userEvent.click(document.querySelector('[data-arm]')!);
	await expect.poll(() => document.querySelector('[data-gate="south"]')!.getAttribute('data-armed')).toBe('yes');
	expect(press().textContent).toBe('Fire');
	await userEvent.click(press());
	await expect.poll(last).toBe('south armed');
}

test('CSR: a press in a stateless row child reads the prop its row now shows', async () => {
	await render(Gates);
	await pinPressReadsTheNewProp();
});

test('SSR: a press in a stateless row child reads the prop its row now shows', async () => {
	await renderSSR(Gates);
	await pinPressReadsTheNewProp();
});
