import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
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
