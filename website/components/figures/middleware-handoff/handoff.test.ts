import { describe, expect, it } from 'vitest';
import { compactArt } from '../ink/compact-path.ts';
import { spriteArt } from '../ink/sprite.ts';
import { comic, greeting, guest, result, postcard, turn, accountAt, slide } from './model.ts';
import { accounts } from './accounts.ts';
import { finish } from './finish.ts';
import { coast } from './coast.ts';
import { strip } from './strip.ts';
import { daisy } from './daisy.ts';

describe('one request per gesture', () => {
	it('keeps a dragged choice on the list and limits the paper travel', () => {
		expect(accountAt(1, -90, 100, 3)).toBe(0);
		expect(accountAt(1, 10, 100, 3)).toBe(1);
		expect(accountAt(1, 400, 100, 3)).toBe(2);
		expect(slide(120, 0)).toEqual({ start: 120, offset: -64 });
		expect(slide(40, 52)).toEqual({ start: 40, offset: 12 });
	});

	it('greets the correct visitor and forgets the name on a guest request', () => {
		expect(greeting(guest)).toMatchObject({
			index: 2,
			locals: {},
			reader: 'Guest',
			message: 'Hello!',
		});
		const first = greeting(0);
		expect(first.reader).toBe('Ada');
		expect(first.locals).toEqual({ name: 'Ada' });
		expect(greeting(1).message).toBe('Hi, Kit!');
		expect(greeting(2)).toMatchObject({ locals: {}, message: 'Hello!' });
		expect(greeting(0).locals).not.toBe(first.locals);
		expect(first.message).toBe('Hi, Ada!');
	});

	it('draws the last panel only for a member request', () => {
		const preview = comic(0);
		expect(preview.locals).toEqual({ member: false });
		expect(comic(1).locals).toEqual({ member: true });
		expect(comic(2).locals).toEqual(preview.locals);
		expect(preview.locals).not.toBe(comic(2).locals);
	});

	it('matches each numbered finish photo with the name on the results page', () => {
		expect(result(0)).toMatchObject({ bib: 21, locals: { runner: 'Dash' } });
		expect(result(1)).toMatchObject({ bib: 84, locals: { runner: 'Shelly' } });
		expect(result(0).locals).not.toBe(result(0).locals);
	});

	it('greets the reader in the language of this request', () => {
		expect([0, 1, 2].map(postcard).map((card) => [card.locals.language, card.message])).toEqual([
			['it', 'Ciao!'],
			['fr', 'Salut !'],
			['en', 'Hello!'],
		]);
		expect(postcard(0).locals).not.toBe(postcard(0).locals);
	});

	it('turns one photo or postcard at a time, including the ends', () => {
		expect(turn(0, -1, 2)).toBe(1);
		expect(turn(2, 1, 3)).toBe(0);
		expect(turn(1, -1, 3)).toBe(0);
	});
});

for (const [name, drawing] of Object.entries({ accounts, finish, coast, strip, daisy })) {
	it(`freezes deterministic ${name} ink`, async () => {
		const scene = drawing();
		expect(scene).toEqual(drawing());
		const sprite = spriteArt(compactArt(scene));
		expect(sprite.svg.length).toBeGreaterThan(12000);
		await expect(sprite.svg).toMatchFileSnapshot(`./${name}.ink.svg`);
		const data = `import type { ${name} } from './${name}.ts';

export const art: ReturnType<typeof ${name}> = ${JSON.stringify(sprite.art, null, '\t')};
`;
		await expect(data).toMatchFileSnapshot(`./${name}.art.ts`);
	});
}
