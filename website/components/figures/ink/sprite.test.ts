import { describe, expect, it } from 'vitest';
import { spriteArt } from './sprite.ts';

describe('spriteArt', () => {
	it('replaces each outline with its id in the sprite, once per distinct path', () => {
		const art = { w: 10, label: 'Move', matrix: 'matrix(1 0 0 1 2 3)', ink: 'M0 0l1 1', parts: [{ fill: 'M2 2l1 1z' }, { fill: 'M0 0l1 1' }] };
		const { art: sprited, svg } = spriteArt(art);
		expect(sprited).toEqual({ w: 10, label: 'Move', matrix: 'matrix(1 0 0 1 2 3)', ink: '#p0', parts: [{ fill: '#p1' }, { fill: '#p0' }] });
		expect(svg).toBe('<svg xmlns="http://www.w3.org/2000/svg"><defs>\n<path id="p0" d="M0 0l1 1"/>\n<path id="p1" d="M2 2l1 1z"/>\n</defs></svg>\n');
	});

	it('leaves the paths under a kept key as path data', () => {
		const { art, svg } = spriteArt({ hit: 'M0 0l9 9z', rows: [{ hit: 'M1 1l2 2' }], ink: 'M3 3l1 1' }, new Set(['hit']));
		expect(art).toEqual({ hit: 'M0 0l9 9z', rows: [{ hit: 'M1 1l2 2' }], ink: '#p0' });
		expect(svg).not.toContain('l9 9');
	});

	it('gives an empty outline its own empty path, so no reference names the bare file', () => {
		const { art, svg } = spriteArt({ parts: [{ ink: 'M1 1l2 2', label: '' }, { ink: '', label: 'x' }] });
		expect(art).toEqual({ parts: [{ ink: '#p0', label: '' }, { ink: '#p1', label: 'x' }] });
		expect(svg).toContain('<path id="p1" d=""/>');
	});
});
