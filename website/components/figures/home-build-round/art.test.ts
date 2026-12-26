import { expect, it } from 'vitest';
import { compactArt } from '../ink/compact-path.ts';
import { spriteArt } from '../ink/sprite.ts';
import { coffee } from './coffee.ts';
import { record } from './record.ts';
import { menu } from './menu.ts';
import { pool } from './pool.ts';
import { alarm } from './alarm.ts';
import { rail } from './rail.ts';

for (const [name, draw] of Object.entries({ coffee, record, menu, pool, alarm, rail })) {
	it('freezes the ' + name + ' drawing with independently addressable parts', async () => {
		const picture = draw();
		expect(picture).toEqual(draw());
		expect(new Set(picture.map((piece) => piece.name)).size).toBe(picture.length);
		const { art, svg } = spriteArt(compactArt(picture));
		await expect(svg).toMatchFileSnapshot('./' + name + '.ink.svg');
		const source = `import type { ${name} } from './${name}.ts';

export const art: ReturnType<typeof ${name}> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(source).toMatchFileSnapshot('./' + name + '.art.ts');
	});
}
