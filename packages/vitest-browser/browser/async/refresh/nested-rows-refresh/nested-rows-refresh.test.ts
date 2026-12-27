import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import HistoryPage from './history-page.tsui';
import JobsPage from './jobs-page.tsui';
import { dispatchSpans } from '../../../../../web/src/event-current-target.ts';
import { counts, resetLoads, useChanged } from './load.ts';
import PolledPage from './polled-page.tsui';

// A nested keyed @for keeps its rows when the enclosing list is replaced by an equal or partly changed value.
afterEach(() => {
	cleanup();
	resetLoads();
});

const waits = { timeout: 5_000, interval: 10 };
const lists = ['notes', 'tags'] as const;
const pages = [
	['SSR', 'a list over the row', () => renderSSR(JobsPage)],
	['CSR', 'a list over the row', () => render(JobsPage)],
	['SSR', 'a list in a row arm of a child component', () => renderSSR(HistoryPage)],
	['CSR', 'a list in a row arm of a child component', () => render(HistoryPage)],
	// Two async values reloaded by one write: while they refresh, rows read what the screen shows.
	['SSR', 'a list fed by a refreshing async value', () => renderSSR(PolledPage)],
	['CSR', 'a list fed by a refreshing async value', () => render(PolledPage)],
] as const;

const jobOf = (row: Element) => row.parentElement!.closest<HTMLElement>('[data-job]')!.dataset.job;
const rows = (container: ParentNode) =>
	new Map(
		lists.flatMap((list) =>
			[...container.querySelectorAll<HTMLElement>(`ul.${list} > li`)].map(
				(row) => [`${list} ${jobOf(row)}:${row.dataset.key}`, row] as const,
			),
		),
	);
const shown = (container: ParentNode, list: string) =>
	[...container.querySelectorAll<HTMLElement>(`ul.${list}`)]
		.map((rows) => `${jobOf(rows)}:${[...rows.children].map((row) => row.textContent).join(',')}`)
		.sort()
		.join(' ');

// The polled page reloads on one button; the others replace their list in the click.
const press = (container: HTMLElement, button: '#same' | '#change') => {
	const poll = container.querySelector<HTMLButtonElement>('#poll');
	if (poll && button === '#change') useChanged();
	(poll ?? container.querySelector<HTMLButtonElement>(button)!).click();
};

// Each delivery of list-row mutations, so a row taken out in one task and put back in a later one shows.
async function watch(container: HTMLElement, button: '#same' | '#change') {
	const batches: MutationRecord[][] = [];
	const observer = new MutationObserver((records) => batches.push(records));
	observer.observe(container, { childList: true, subtree: true });
	const { presses, loads } = counts;
	press(container, button);
	// The first press loads its code: the watch starts once the handler ran and what it wrote is on the page.
	await expect.poll(() => counts.presses, waits).toBe(presses + 1);
	await expect.poll(() => dispatchSpans().size, waits).toBe(0);
	if (container.querySelector('#poll')) await expect.poll(() => container.querySelector('p')?.textContent, waits).toBe(`${loads + 1}: 2 runs`);
	for (let wait = 0; wait < 6; wait++) await new Promise((done) => setTimeout(done, 20));
	batches.push(observer.takeRecords());
	observer.disconnect();
	const listRows = (nodes: NodeList) => [...nodes].filter((node): node is HTMLElement => node instanceof HTMLLIElement);
	return batches
		.map((records) => records.filter((record) => record.target instanceof HTMLUListElement))
		.filter((records) => records.length)
		.map((records) => ({
			removed: records.flatMap((record) => listRows(record.removedNodes)),
			added: records.flatMap((record) => listRows(record.addedNodes)),
		}));
}

async function mountShowing(mount: () => Promise<{ readonly container: HTMLElement }>) {
	const { container } = await mount();
	await expect.poll(() => shown(container, 'notes')).toBe('1:1-a,1-b,1-c 2:2-d,2-e');
	return container;
}

for (const [mode, shape, mount] of pages) {
	test(`${mode}, ${shape}: an equal enclosing list leaves every nested row in place`, async () => {
		const container = await mountShowing(mount);
		const before = rows(container);
		for (let refresh = 0; refresh < 2; refresh++) {
			expect(await watch(container, '#same')).toEqual([]);
			expect(rows(container)).toEqual(before);
			for (const [key, row] of rows(container)) expect(row, key).toBe(before.get(key));
		}
	});

	test.for([false, true])(`${mode}, ${shape}: a changed enclosing list touches only the nested rows that changed (refreshed before: %s)`, async (warm) => {
		const container = await mountShowing(mount);
		// Once refreshed already, and on the first refresh.
		if (warm) await watch(container, '#same');
		const before = rows(container);
		const batches = await watch(container, '#change');
		expect(shown(container, 'notes')).toBe('1:1-c,1-a,1-n 2:2-d,2-e');
		expect(shown(container, 'tags')).toBe('1:z,x,q 2:v,w');
		const after = rows(container);
		// Rows whose key stayed are the same elements; the removed ones are gone, the added ones new.
		for (const [key, row] of after) if (before.has(key)) expect(row, key).toBe(before.get(key));
		expect([...after.keys()].filter((key) => !before.has(key))).toEqual(['notes 1:1-n', 'tags 1:q']);
		const keyOf = (row: HTMLElement) => row.dataset.key;
		for (const [at, batch] of batches.entries())
			for (const row of batch.removed)
				// A moved row is taken out and put back in one delivery: no moment shows it missing.
				if (row.isConnected) expect(batch.added, `delivery ${at} puts back ${keyOf(row)}`).toContain(row);
		const touched = new Set(batches.flatMap((batch) => [...batch.removed, ...batch.added]).map(keyOf));
		for (const key of ['2-d', '2-e', 'v', 'w']) expect(touched.has(key), `untouched ${key}`).toBe(false);
		expect(batches.length).toBeLessThanOrEqual(1);
	});
}
