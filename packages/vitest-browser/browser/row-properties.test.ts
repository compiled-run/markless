import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Late from './row-properties/late.tsui';
import Page from './row-properties/page.tsui';

afterEach(cleanup);

const checkbox = (box: Element) => String((box as HTMLInputElement).indeterminate);
const shown: Record<string, { readonly look: (element: Element) => string; readonly steps: ReadonlyArray<string> }> = {
	plain: { look: checkbox, steps: ['false', 'true', 'true true', 'false true'] },
	outer: { look: checkbox, steps: ['false', 'true', 'true true', 'false false'] },
	branch: { look: checkbox, steps: ['false', 'true', 'true true', 'false true'] },
	child: { look: checkbox, steps: ['false', 'true', 'true true', 'false true'] },
	// A custom element reads its own attributes.
	custom: { look: (host) => String(host.hasAttribute('indeterminate')), steps: ['false', 'true', 'true true', 'false true'] },
	media: {
		look: (clip) => `${(clip as HTMLAudioElement).muted}/${(clip as HTMLAudioElement).volume}`,
		steps: ['false/1', 'true/0.25', 'true/0.25 true/0.5', 'false/1 true/0.5'],
	},
};

async function pressEach(root: ParentNode) {
	for (const [name, { look, steps }] of Object.entries(shown)) {
		const list = root.querySelector(`[data-${name}]`)!;
		const rows = () => [...list.querySelectorAll('p > :first-child, span > input')].filter((element) => element.tagName !== 'SPAN').map(look).join(' ');
		expect(rows(), name).toBe(steps[0]);
		for (const [at, press] of ['flip', 'add', 'flip'].entries()) {
			list.querySelector<HTMLElement>(`[data-${press}]`)!.click();
			await expect.poll(rows, { timeout: 5000, message: `${name} after ${press}` }).toBe(steps[at + 1]);
		}
	}
}

test('CSR: an element in a list row shows what only its property follows', async () => {
	await pressEach((await render(Page)).container);
});

test('SSR: an element in a list row shows what only its property follows', async () => {
	await pressEach((await renderSSR(Page)).container);
});

const press = (root: ParentNode, name: string) => root.querySelector<HTMLElement>(`[data-${name}]`)!.click();

async function pressParts(root: ParentNode) {
	const shown = () => [...root.querySelectorAll('em')].map((log, at) => [log.scrollTop, root.querySelectorAll('audio')[at]!.playbackRate]);
	press(root, 'move');
	await expect.poll(shown, { timeout: 5000 }).toEqual([[30, 2]]);
	press(root, 'part');
	await expect.poll(shown, { timeout: 5000 }).toEqual([[30, 2], [20, 0.5]]);
}

async function pressLate(root: ParentNode) {
	press(root, 'scroll');
	await expect.poll(() => [...root.querySelectorAll('i')].map((log) => log.scrollTop), { timeout: 5000 }).toEqual([0, 40]);
	await expect.poll(() => [...root.querySelectorAll('s')].map((log) => log.scrollTop), { timeout: 5000 }).toEqual([0, 40]);
	const video = root.querySelector('video')!;
	press(root, 'join');
	await expect.poll(() => video.srcObject instanceof MediaStream, { timeout: 5000 }).toBe(true);
	press(root, 'leave');
	await expect.poll(() => video.srcObject, { timeout: 5000 }).toBe(null);
}

test('CSR: a new row starts at its scroll position, and a stream that ends leaves its video', async () => {
	await pressLate((await render(Late)).container);
});

test('SSR: a new row starts at its scroll position, and a stream that ends leaves its video', async () => {
	await pressLate((await renderSSR(Late)).container);
});

test('CSR: a component that is the whole row reaches a property whose name has a capital', async () => {
	await pressParts((await render(Late)).container);
});

test('SSR: a component that is the whole row reaches a property whose name has a capital', async () => {
	await pressParts((await renderSSR(Late)).container);
});
