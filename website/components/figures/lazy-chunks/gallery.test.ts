import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawing } from './gallery.ts';
import { compactArt } from '../ink/compact-path.ts';

const sceneArt = drawing();
const page = readFileSync(new URL('../../../pages/how-it-works/lazy-chunks.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./gallery-anatomy.tsui', import.meta.url), 'utf8');

describe('the lazy-chunks figure', () => {
	it('draws the same scene every time, with enough ink to read', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(sceneArt));
		const objects = (sceneArt as { objects?: Record<string, { layers: { d: string }[] }> }).objects ?? {};
		const all = [...sceneArt.layers, ...Object.values(objects).flatMap((o) => o.layers)];
		expect(all.length).toBeGreaterThan(8);
		expect(all.map((layer) => layer.d).join('').length).toBeGreaterThan(8000);
		expect(Object.keys(objects).length).toBeLessThanOrEqual(3);
	});

	it('has one margin note, a live region, nothing that moves before the reader acts, and no wires', () => {
		expect(piece.match(/class="note"/g)).toHaveLength(1);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).not.toContain('setInterval');
		expect(piece).not.toContain('onVisible');
		expect(piece).toContain("if (event.pointerType !== 'touch') hover = '';");
		expect(piece).not.toMatch(/bags|counter/i);
		expect(piece).toContain("event.key === 'Escape'");
		expect(piece).not.toMatch(/\b(cord|crocodile|wire)s?\b/i);
	});

	it('answers the pointer: every object lifts on hover', () => {
		expect(piece).toContain('onPointerenter');
		expect(piece).toContain("data-hover=");
	});

	it('is on the Lazy chunks page', () => {
		expect(page).toContain("from '../../components/figures/lazy-chunks/gallery-anatomy.tsui';");
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by gallery.test.ts from gallery.ts. Run the figure test with -u to refresh.
import type { drawing } from './gallery.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(sceneArt), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./gallery.art.ts');
	});
});
