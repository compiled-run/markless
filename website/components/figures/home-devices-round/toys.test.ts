import { expect, it } from 'vitest';
import { putt } from './play.ts';
import { toys } from './toys.ts';

it('stops short, sinks or runs through the cup', () => {
	expect(putt(260).outcome).toBe('short');
	expect(putt(800).outcome).toBe('in');
	expect(putt(1450).outcome).toBe('long');
});

it('freezes the pen drawings for the six toys', async () => {
	const art = toys();
	expect(toys()).toEqual(art);
	for (const [name, svg] of Object.entries(art)) {
		await expect(svg).toMatchFileSnapshot('./' + name + '.ink.svg');
	}
});
