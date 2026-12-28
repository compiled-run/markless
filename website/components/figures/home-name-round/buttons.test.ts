import { expect, it } from 'vitest';
import { buttonArt } from './buttons.ts';

it('freezes the five inked controls for the order sheet', async () => {
	const layers = buttonArt();
	expect(buttonArt()).toBe(layers);
	await expect(layers).toMatchFileSnapshot('./buttons.ink.svg');
});
