import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import Counted from './counted.tsui';
import Placed from './placed.tsui';
import WorkedOut from './worked-out.tsui';
import Wrapped from './wrapped.tsui';

// A handler in a component that renders itself reads the prop its level has now, not the one it was drawn with.
afterEach(() => cleanup());

function page(container: Element) {
	const button = (name: string) => container.querySelector<HTMLButtonElement>(name);
	const count = async (shown: string, text: string) => {
		button('[data-add]')!.click();
		await expect.poll(() => container.querySelector(shown)!.textContent).toBe(text);
	};
	const says = async (name: string, text: string) => {
		button(name)!.click();
		await expect.poll(() => container.querySelector('output')!.textContent).toBe(text);
	};
	const open = async (id: string, kid: string) => {
		button(`[data-open="${id}"]`)!.click();
		await expect.poll(() => button(`[data-say="${kid}"]`)).not.toBeNull();
	};
	return { count, says, open };
}

for (const mode of ['served', 'drawn in the browser'] as const) {
	test(`${mode}: every level's handler and callback reads the newest count`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Counted) : render(Counted));
		const { count, says, open } = page(container);
		await says('[data-say="a"]', 'a 1');
		await count('[data-say="a"]', '2');
		await says('[data-say="a"]', 'a 2');
		await open('a', 'b');
		await open('b', 'c');
		await says('[data-say="c"]', 'c 2<2<2');
		await count('[data-say="c"]', '3');
		await says('[data-say="c"]', 'c 3<3<3');
		await says('[data-say="b"]', 'b 3<3');
		await says('[data-say="d"]', 'd 3');
	});

	test(`${mode}: a computed in a level opened later follows every change`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(WorkedOut) : render(WorkedOut));
		const { count, says, open } = page(container);
		await count('[data-twice="a"]', '4');
		await open('a', 'b');
		await open('b', 'c');
		for (const twice of ['6', '8']) {
			await count('[data-twice="a"]', twice);
			for (const id of ['b', 'c']) {
				await expect
					.poll(() => container.querySelector(`[data-twice="${id}"]`)!.textContent)
					.toBe(twice);
				await says(`[data-say="${id}"]`, `${id} ${twice}`);
			}
		}
	});

	test(`${mode}: a wrapper's callback to a tree reads the wrapper's newest prop`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Wrapped) : render(Wrapped));
		const { count, says } = page(container);
		await says('[data-say="b"]', 'b 1');
		await count('[data-shown]', '2');
		await says('[data-say="a"]', 'a 2');
		await says('[data-say="b"]', 'b 2');
	});

	test(`${mode}: a component inside a level reads that level's newest prop`, async () => {
		const { container } = await (mode === 'served' ? renderSSR(Placed) : render(Placed));
		const { count, says } = page(container);
		await says('[data-say="b"]', 'b 1');
		await count('[data-say="b"]', '2');
		for (const id of ['a', 'b']) {
			await says(`[data-own="${id}"]`, `own ${id} 2`);
			await says(`[data-say="${id}"]`, `${id} 2`);
			await says(`[data-here="${id}"]`, `here ${id} 2`);
		}
	});
}
