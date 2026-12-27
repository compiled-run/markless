import { afterEach, expect, test } from 'vitest';
import page from '../../../../../website/pages/concepts/async.mdx?raw';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { press, textOf } from '../../async/recipes/support.ts';
import Claw from './async/claw.tsui';
import Corridor from './async/corridor.tsui';
import Park from './async/park.tsui';
import Walkie from './async/walkie.tsui';
import { stylesOf, wear } from './page-blocks.ts';

let undress = () => {};
afterEach(async () => {
	undress();
	await cleanup();
});

const mounts = {
	park: { CSR: () => render(Park), SSR: () => renderSSR(Park) },
	corridor: { CSR: () => render(Corridor), SSR: () => renderSSR(Corridor) },
	walkie: { CSR: () => render(Walkie), SSR: () => renderSSR(Walkie) },
	claw: { CSR: () => render(Claw), SSR: () => renderSSR(Claw) },
};
const shows = (selector: string) => expect.poll(() => textOf(selector), { timeout: 5_000 });
const key = (selector: string, type: string, name: string) =>
	document.querySelector(selector)!.dispatchEvent(new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true }));

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: park.tsui shows each stick when it arrives`, async () => {
		await mounts.park[mode]();
		await shows('section p').toBe('Rex brought back a twig');
		press('Throw it again');
		await shows('section p').toBe('Rex brought back a branch');
	});

	test(`${mode}: corridor.tsui loads the room behind a door, shows it again without loading, and loads the other door's`, async () => {
		undress = wear(stylesOf(page, 'corridor.tsui'));
		await mounts.corridor[mode]();
		await shows('.said').toBe('In the corridor');
		const seen: string[] = [];
		const watch = new MutationObserver(() => {
			const tip = textOf('.loading');
			if (tip && seen.at(-1) !== tip) seen.push(tip);
		});
		watch.observe(document.body, { subtree: true, childList: true, characterData: true });

		key('.corridor', 'keydown', 'ArrowLeft');
		await shows('.said').toBe('Behind the red door');
		key('.corridor', 'keyup', 'ArrowLeft');
		await shows('.room').toBe("The Dragon's Hoard");
		expect(seen).toEqual(['Tip: the red door is red.']);

		key('.corridor', 'keydown', 'ArrowRight');
		await shows('.said').toBe('In the corridor');
		key('.corridor', 'keyup', 'ArrowRight');
		expect(document.querySelector('.screen')).toBeNull();
		key('.corridor', 'keydown', 'ArrowLeft');
		await shows('.room').toBe("The Dragon's Hoard");
		key('.corridor', 'keyup', 'ArrowLeft');
		expect(seen).toEqual(['Tip: the red door is red.']);

		key('.corridor', 'keydown', 'ArrowRight');
		await shows('.said').toBe('In the corridor');
		await shows('.said').toBe('Behind the blue door');
		key('.corridor', 'keyup', 'ArrowRight');
		await shows('.room').toBe('The Royal Privy');
		key('.corridor', 'keydown', 'ArrowLeft');
		await shows('.said').toBe('In the corridor');
		key('.corridor', 'keyup', 'ArrowLeft');
		watch.disconnect();
	});

	test(`${mode}: walkie.tsui keeps base's last answer, marked busy, until the new one comes`, async () => {
		undress = wear(stylesOf(page, 'walkie.tsui'));
		await mounts.walkie[mode]();
		await shows('.base-says').toBe('Base here. Over.');
		press('Talk');
		await shows('.you-say').toBe('The fort needs snacks. Over.');
		await expect.poll(() => document.querySelector('.base-says')?.getAttribute('aria-busy')).toBe('true');
		expect(textOf('.base-says')).toBe('Base here. Over.');
		await shows('.base-says').toBe('Copy. Ask nicely. Over.');
		await expect.poll(() => document.querySelector('.base-says')?.hasAttribute('aria-busy')).toBe(false);
	});

	// machine.ts keeps its goes and prizes for as long as the page lives, so each mode wins a toy of its own.
	const toy = { CSR: { name: 'Toast', right: 0 }, SSR: { name: 'Cactus', right: 1 } }[mode];
	test(`${mode}: claw.tsui slips twice, each coin tries again, and the third go wins the toy`, async () => {
		undress = wear(stylesOf(page, 'claw.tsui'));
		await mounts.claw[mode]();
		const slider = () => document.querySelector('[role="slider"]')!.getAttribute('aria-valuetext');
		await expect.poll(slider).toBe('Toast');
		for (let step = 0; step < toy.right; step++) key('.glass', 'keydown', 'ArrowRight');
		await expect.poll(slider).toBe(toy.name);
		press('Drop');
		await shows('.slipped span').toBe('It slipped!');
		for (const next of ['slipped', 'prize'] as const) {
			press('Insert coin');
			await expect.poll(() => document.querySelector('.slipped')?.getAttribute('aria-busy')).toBe('true');
			await expect
				.poll(() => document.querySelector(`.${next}`)?.getAttribute('aria-busy') === null, { timeout: 5_000 })
				.toBe(true);
		}
		await shows('.prize').toBe(toy.name);
		expect(document.querySelector('.slipped')).toBeNull();
	});
}
