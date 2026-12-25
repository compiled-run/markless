import { readFileSync } from 'node:fs';
import { describe as group, expect, it } from 'vitest';
import { ALIAS_START, ALIASES, crossedAge, describe, disguised, droppedAge, gapOf, nextName, press, START, trailSlots, type View } from './model.ts';
import { drawing } from './object.ts';
import { compactArt } from '../ink/compact-path.ts';
import { spriteArt } from '../ink/sprite.ts';

const objectArt = drawing();
const piece = readFileSync(new URL('./object-anatomy.tsrx', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../pages/concepts/state.mdx', import.meta.url), 'utf8');

const birthdays = (view: View, n: number) => Array.from({ length: n }).reduce<View>((v, _, i) => press(v, 'age', 10_000 * (i + 1), 0), view);

group('an object changes field by field', () => {
	it('changes only the pressed field and keeps the other as it was', () => {
		const older = press(START, 'age', 5000, gapOf('reink'));
		expect([older.name, older.age, crossedAge(older), older.field]).toEqual(['Jack', 25, '24', 'age']);
		const renamed = press(older, 'name', 10_000, gapOf('rename'));
		expect([renamed.name, renamed.age, renamed.pastName, crossedAge(renamed)]).toEqual(['Ada', 25, 'Jack', '24']);
		expect(nextName('Grace')).toBe('Jack');
	});

	it('ignores a press while the last one is still playing, so ten rapid presses land calmly', () => {
		let view = START;
		for (let i = 0; i < 10; i++) view = press(view, 'age', 1000 + i * 120, gapOf('reink'));
		expect(view.age).toBe(26);
		expect(press(START, 'age', 0, 0).age).toBe(25);
	});

	it('keeps a trail of at most two struck-out ages on the form, the oldest sliding under the label box', () => {
		expect(trailSlots(birthdays(START, 1))).toEqual({ first: '', second: '24' });
		expect(trailSlots(birthdays(START, 2))).toEqual({ first: '24', second: '25' });
		const five = birthdays(START, 5);
		expect([five.age, trailSlots(five), droppedAge(five)]).toEqual([29, { first: '27', second: '28' }, '26']);
		expect(droppedAge(birthdays(START, 2))).toBe('');
	});

	it('swaps Lalo for his alias and back, and never touches the age', () => {
		const fake = press(ALIAS_START, 'name', 5000, gapOf('alias'), ALIASES);
		expect([fake.name, fake.pastName, fake.age]).toEqual(['Jorge de Guzman', 'Lalo', 41]);
		const back = press(fake, 'name', 10_000, gapOf('alias'), ALIASES);
		expect([back.name, back.pastName, back.age]).toEqual(['Lalo', 'Jorge de Guzman', 41]);
		expect([disguised(ALIAS_START), disguised(fake), disguised(back)]).toEqual([false, true, false]);
		expect(disguised(press(fake, 'age', 20_000, 0, ALIASES))).toBe(true);
		let rapid = ALIAS_START;
		for (let i = 0; i < 10; i++) rapid = press(rapid, 'name', 1000 + i * 60, gapOf('alias'), ALIASES);
		expect([rapid.name, disguised(rapid)]).toEqual(['Jorge de Guzman', true]);
		expect(describe(fake, 'alias')).toBe('Name is now Jorge de Guzman, and the glasses and moustache are on. The face and the age were not touched.');
		expect(describe(back, 'alias')).toBe('Name is now Lalo, and the disguise is off. The face and the age were not touched.');
		expect(describe(press(fake, 'age', 20_000, 0, ALIASES), 'alias-two')).toBe('Age is now 42. The name was not touched.');
	});

	it('draws one face in one disguise on the alias card, with enough ink to read at phone width', () => {
		expect(objectArt.alias.portrait.ink.length).toBeGreaterThan(1500);
		expect(objectArt.alias.portrait.disguise.ink.length).toBeGreaterThan(500);
		expect(page).not.toContain('Fake ID');
		expect(piece).not.toContain('Fake ID');
	});

	it('says one plain sentence per press', () => {
		expect(describe(birthdays(START, 1), 'reink')).toBe('Age is now 25. The name was not touched.');
		expect(describe(press(START, 'name', 0, 0), 'rename')).toBe('Name is now Ada. The age was not touched.');
		expect(describe(START, 'stamp')).toBe('Reset. The name is Jack and the age is 24.');
	});

	it('names no other library in the figure, and keeps the drawing to a few words', () => {
		expect(piece).not.toMatch(/react|vue|svelte|angular|solid|qwik|virtual dom/i);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toContain('onPointerEnter');
		expect(piece).not.toContain(':hover');
	});

	it('draws the same card, form and stamp every time, with enough ink to not look thin', () => {
		expect(objectArt.card.ink.length).toBeGreaterThan(1500);
		expect(objectArt.form.ink.length).toBeGreaterThan(1500);
		expect(objectArt.stamp.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(objectArt));
	});

	it('is placed on the State page', () => {
		expect(page).toContain("import ObjectAnatomy from '../../components/figures/trial-object/object-anatomy.tsrx';");
		expect(page).toContain('<ObjectAnatomy variant="alias-two" />');
	});
});

group('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const sprite = spriteArt(compactArt(objectArt));
		const module = `// Written by object.test.ts from object.ts. Run the figure tests with -u to refresh.
import type { drawing } from './object.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(sprite.art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./object.art.ts');
		await expect(sprite.svg).toMatchFileSnapshot('./object.ink.svg');
	});
});
