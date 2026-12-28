import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { divideBoxes } from '../scripts/divide-boxes.ts';

const files = readdirSync(new URL('../boxes', import.meta.url))
	.filter((file) => file.endsWith('.box.ts'))
	.map((file) => `boxes/${file}`);

test('CI runs every website box once, in one of its four jobs', () => {
	const parts = divideBoxes(files, 4);
	expect(parts.flat().sort()).toEqual([...files].sort());
	expect(parts.every((part) => part.length > 0)).toBe(true);
});

test('without parts, one run holds every box', () => {
	expect(divideBoxes(files, 1)[0]!.toSorted()).toEqual([...files].sort());
});
