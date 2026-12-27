import { afterEach, expect, test } from 'vitest';
import page from '../../../../website/pages/concepts/conditionals.mdx?raw';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { press, textOf } from '../async-recipes/support.ts';
import Battle from './conditionals/battle.tsui';
import BossFight from './conditionals/boss-fight.tsui';
import Lava from './conditionals/lava.tsui';
import { stylesOf, wear } from './page-blocks.ts';

let undress = () => {};
let leave = () => {};
afterEach(async () => {
	undress();
	leave();
	await cleanup();
});

const mounts = {
	lava: { CSR: () => render(Lava), SSR: () => renderSSR(Lava) },
	boss: { CSR: () => render(BossFight), SSR: () => renderSSR(BossFight) },
	battle: { CSR: () => render(Battle), SSR: () => renderSSR(Battle) },
};

/** Waits for a line said after the last one waited for. Each is kept as it appears: some stay 125 ms, and a busy machine looks later than that. */
function listen(selector: string) {
	const said: string[] = [];
	const hear = () => {
		const line = textOf(selector);
		if (line !== said.at(-1)) said.push(line);
	};
	const observer = new MutationObserver(hear);
	observer.observe(document.body, { childList: true, subtree: true, characterData: true });
	leave = () => observer.disconnect();
	hear();
	let heard = 0;
	return async (line: string) => {
		await expect.poll(() => said.slice(heard), { timeout: 5_000 }).toContain(line);
		heard = said.indexOf(line, heard) + 1;
	};
}

// The next turn's line reuses this animation, and restarts it only once the browser has seen the menu without one.
const menuDrawn = () =>
	expect.poll(() => document.querySelector('.boss output')!.getAnimations()).toEqual([]);

for (const mode of ['CSR', 'SSR'] as const) {
	test(`${mode}: lava.tsui shows one side of its @if at a time`, async () => {
		await mounts.lava[mode]();
		const shown = () => [...document.querySelectorAll('section p')].map((line) => line.textContent);
		await expect.poll(shown).toEqual(['Level 1']);
		press('Touch the lava');
		await expect.poll(shown).toEqual(['Game over']);
	});

	test(`${mode}: boss-fight.tsui takes the party off the screen on Run, and brings it back with whoever was down still down`, async () => {
		undress = wear(stylesOf(page, 'boss-fight.tsui'));
		await mounts.boss[mode]();
		const says = listen('.boss output');
		await expect.poll(() => textOf('.boss b'), { timeout: 5_000 }).toBe('x99');
		press('Fight');
		await says('The swordsman is down.');
		await says('Fight or run?');
		await menuDrawn();
		press('Run');
		await says('She waves goodbye.');
		await menuDrawn();
		expect([document.querySelector('.party'), !!document.querySelector('.empty-field')]).toEqual([null, true]);
		press('Fight');
		await expect.poll(() => document.querySelectorAll('.party i').length).toBe(3);
		expect(document.querySelector('.empty-field')).toBeNull();
		await says('The archer is down.');
	});

	test(`${mode}: battle.tsui shows the move's own @case, @default for a move without one, and is won by fire`, async () => {
		undress = wear(stylesOf(page, 'battle.tsui'));
		await mounts.battle[mode]();
		const says = listen('.battle output');
		await says('What will Pip do?');
		press('wiggle');
		await says('But nothing happened!');
		expect(document.querySelector('.battle > i')?.className).toContain('miss');
		await says('What will Pip do?');
		for (const end of ['What will Pip do?', 'The wild Sprig fainted!']) {
			press('fireball');
			await expect.poll(() => document.querySelector('.battle > i')?.className).toContain('fire');
			await says("It's super effective!");
			await says(end);
		}
	});
}
