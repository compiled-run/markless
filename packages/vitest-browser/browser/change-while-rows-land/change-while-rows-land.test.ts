import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Phases from '../row-comes-back/phases.tsui';
import Board from './board.tsui';
import PlacedBoard from './placed-board.tsui';
import PlainBoard from './plain-board.tsui';

// The rows a @switch draws are in the page before their lists are wired, so a write in between has to reach them after.
afterEach(() => cleanup());

const press = (container: ParentNode, selector: string) => container.querySelector<HTMLButtonElement>(selector)!.click();
const texts = (container: ParentNode) => [...container.querySelectorAll('h3, [data-item]')].map((item) => item.textContent);
const signs = (container: ParentNode) => [...container.querySelectorAll('svg')].map((sign) => sign.dataset.row);
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const task = () =>
	new Promise<void>((resolve) => {
		const { port1, port2 } = new MessageChannel();
		port1.onmessage = () => resolve();
		port2.postMessage(0);
	});

/** Resolves in the task that puts content `landed` accepts in the page. */
const landing = (container: Node, landed: () => boolean) =>
	new Promise<void>((resolve) => {
		const observer = new MutationObserver(() => {
			if (!landed()) return;
			observer.disconnect();
			resolve();
		});
		observer.observe(container, { childList: true, subtree: true });
	});

const waits = {
	'as the rows land': async () => {},
	'a task after the rows land': task,
	'once the rows are wired': () => pause(200),
};
const pages = {
	'CSR': () => render(Board),
	'SSR': () => renderSSR(Board),
	'CSR without components': () => render(PlainBoard),
	'SSR without components': () => renderSSR(PlainBoard),
	'CSR in another component': () => render(PlacedBoard),
	'SSR in another component': () => renderSSR(PlacedBoard),
};
const changes = [
	['[data-relabel]', 'a value every row shows', ['old!! one', 'old!! a', 'old!! one 1']],
	['[data-change]', 'the rows', ['old one', 'old a', 'old more 1', 'old more 2', 'old one 3']],
] as const;

for (const [when, wait] of Object.entries(waits)) {
	for (const [name, draw] of Object.entries(pages))
		for (const [button, what, want] of changes)
			test(`${name}: a press ${when} again changes ${what}`, async () => {
				const container = (await draw()).container as HTMLElement;
				// One press ahead, so the next one writes in its own task.
				const drawn = texts(container);
				press(container, button);
				await expect.poll(() => texts(container)).not.toEqual(drawn);
				const hidden = landing(container, () => texts(container).length === 0);
				press(container, '[data-again]');
				await hidden;
				const landed = landing(container, () => texts(container).length > 0);
				press(container, '[data-ready]');
				await landed;
				await wait();
				press(container, button);
				await expect.poll(() => texts(container)).toEqual(want);
			});

	for (const [name, draw] of [
		['CSR', () => render(Phases)],
		['SSR', () => renderSSR(Phases)],
	] as const)
		test(`${name}: a press ${when} again changes a list whose rows run a component`, async () => {
			const container = (await draw()).container as HTMLElement;
			const landed = landing(container, () => signs(container).length > 0 && signs(container).every((row) => row === 'c row'));
			press(container, 'button');
			await landed;
			await wait();
			press(container, 'button');
			await expect.poll(() => [...new Set(signs(container))]).toEqual(['a row', 'b row']);
		});
}
