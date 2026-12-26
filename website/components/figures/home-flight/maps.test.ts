import { expect, it } from 'vitest';
import { advance, birdX, flap, gate, initial, scene } from './flight.ts';
import { lantern } from './lantern.ts';
import { harbor } from './harbor.ts';
import { stack } from './stack.ts';
import { snow } from './snow.ts';
import { canyon } from './canyon.ts';
import { roast } from './roast.ts';

const maps = { lantern, harbor, stack, snow, canyon, roast };
for (const [name, drawing] of Object.entries(maps)) {
	it('draws the ' + name + ' course', async () => {
		await expect(drawing()).toMatchFileSnapshot('./' + name + '.ink.svg');
	});
}

it('uses the visible gap for collisions without changing the first flap', () => {
	const first = flap(initial, 50);
	for (let path = 0; path < 6; path++) {
		expect(advance(first, 95, path)).toEqual(advance(first, 95));
		expect(gate(0, path)).toEqual(gate(0));
		for(let i=1; i<=25; i++) {
			const {x,center,gap}=gate(i,path);
			const flying={...first,score:i,distance:x-birdX,y:center,velocity:0};
			const style=scene(flying,path);
			expect(style).toContain('--top'+ (i%4) + ':' + (center-gap/2) + 'px');
			expect(advance(flying, 56, path).phase).toBe('flying');
			expect(style).toContain('--base'+ (i%4) + ':' + (center+gap/2) + 'px');
			for(const y of [center-gap/2+10,center+gap/2-10])expect(advance({...flying,y}, 56, path).phase).toBe('falling');
		}
	}
});
