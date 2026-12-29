import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Page from './row-if-calls/page.tsui';

afterEach(cleanup);

const shown = {
	direct: ['down up', 'down down'],
	stated: ['down up', 'down down'],
	plain: ['down up', 'down up up'],
	chained: ['low mid', 'mid big'],
	switched: ['first none', 'none second'],
	outside: ['up', 'down'],
	fixed: ['down up', 'down down'],
	family: ['down up', 'down down'],
};

async function pressEach(root: ParentNode) {
	const look = (name: string) =>
		[...root.querySelectorAll(`[data-${name}] li, p[data-${name}]`)]
			.map((row) => row.textContent)
			.join(' ');
	for (const [name, [before, after]] of Object.entries(shown)) {
		expect(look(name)).toBe(before);
		root.querySelector<HTMLElement>(`[data-press-${name}]`)!.click();
		await expect.poll(() => look(name)).toBe(after);
	}
}

test('CSR: a condition in a list row follows the state a function it calls reads', async () => {
	await pressEach((await render(Page)).container);
});

test('SSR: a condition in a list row follows the state a function it calls reads', async () => {
	await pressEach((await renderSSR(Page)).container);
});
