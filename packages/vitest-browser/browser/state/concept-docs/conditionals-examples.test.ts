import { afterEach, expect, test } from 'vitest';
import page from '../../../../../website/pages/concepts/conditionals.mdx?raw';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { press, textOf } from '../../async/recipes/support.ts';
import Battle from './conditionals/battle.tsui';
import BossFight from './conditionals/boss-fight.tsui';
import Lava from './conditionals/lava.tsui';
import { stylesOf, wear } from './page-blocks.ts';

let undress = () => {};
afterEach(async () => {
	undress();
	await cleanup();
});

const mounts = {
	lava: { CSR: () => render(Lava), SSR: () => renderSSR(Lava) },
	boss: { CSR: () => render(BossFight), SSR: () => renderSSR(BossFight) },
	battle: { CSR: () => render(Battle), SSR: () => renderSSR(Battle) },
};
const shows = (selector: string) => expect.poll(() => textOf(selector), { timeout: 5_000 });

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
		await shows('.boss b').toBe('x99');
		press('Fight');
		await shows('.boss output').toBe('The swordsman is down.');
		await shows('.boss output').toBe('Fight or run?');
		press('Run');
		await shows('.boss output').toBe('She waves goodbye.');
		expect([document.querySelector('.party'), !!document.querySelector('.empty-field')]).toEqual([null, true]);
		press('Fight');
		await expect.poll(() => document.querySelectorAll('.party i').length).toBe(3);
		expect(document.querySelector('.empty-field')).toBeNull();
		await shows('.boss output').toBe('The archer is down.');
	});

	test(`${mode}: battle.tsui shows the move's own @case, @default for a move without one, and is won by fire`, async () => {
		undress = wear(stylesOf(page, 'battle.tsui'));
		await mounts.battle[mode]();
		await shows('.battle output').toBe('What will Pip do?');
		press('wiggle');
		await shows('.battle output').toBe('But nothing happened!');
		expect(document.querySelector('.battle > i')?.className).toContain('miss');
		await shows('.battle output').toBe('What will Pip do?');
		for (const end of ['What will Pip do?', 'The wild Sprig fainted!']) {
			press('fireball');
			await expect.poll(() => document.querySelector('.battle > i')?.className).toContain('fire');
			await shows('.battle output').toBe("It's super effective!");
			await shows('.battle output').toBe(end);
		}
	});
}
