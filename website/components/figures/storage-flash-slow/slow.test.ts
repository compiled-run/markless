import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawing } from './scene.ts';
import { END, SNAP, clampTime, phaseAt, sayAt } from './model.ts';

const art = drawing();
const page = readFileSync(new URL('../../../pages/build/storage.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./flash-slow.tsui', import.meta.url), 'utf8');

describe('slow motion', () => {
	it('covers the first half-second, with the usual page snapping at 300 ms', () => {
		expect(END).toBe(500);
		expect(SNAP).toBe(300);
		expect(clampTime(-40)).toBe(0);
		expect(clampTime(733)).toBe(500);
		expect(clampTime(147)).toBe(150);
		expect(phaseAt(0)).toBe('early');
		expect(phaseAt(150)).toBe('early');
		expect(phaseAt(300)).toBe('late');
		expect(sayAt(150, 'night')).toBe('150 ms after the reload: the storage() page is night, the other page is still day.');
		expect(sayAt(150, 'day')).toBe('Nothing to flash: the saved choice is the starting one.');
	});

	it('draws the slider with six labelled ticks, and the knob moves by CSS at the track scale', () => {
		expect(art.track.labels.map((l) => l.text)).toEqual(['0', '100', '200', '300', '400', '500']);
		expect(art.track.perMs).toBe(0.95);
		expect(piece).toContain('translateX(calc(var(--t) * 0.95px))');
		expect(art.left.page.ink.length).toBeGreaterThan(2000);
		expect(piece).toContain('<g class="window ahead">');
		expect(piece).not.toContain('paint-a');
		expect(piece).toContain('let t = state(0)');
		expect(piece).toContain('onAnimationIteration={tick}');
		expect(piece).not.toContain('data-beat');
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('saves the choice in real storage, and the slider is a keyboard slider', () => {
		expect(piece).toContain("storage('shown3-slow', 'night')");
		expect(piece).toContain("storage('mode', 'day')");
		expect(piece).toContain('read after the page shows');
		expect(piece).toContain('role="slider"');
		expect(piece).toContain('setPointerCapture');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|parentElement|querySelector|url\(/);
		expect(piece).not.toMatch(/<h[1-6]|!important|#[0-9a-f]{3,6}\b|oklch\(/);
	});

	it('is on the Storage page', () => {
		expect(page).toContain("import FlashSlow from '../../components/figures/storage-flash-slow/flash-slow.tsui';");
		expect(page).toContain('<FlashSlow />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing (run with -u after editing)', async () => {
		const module = `// Written by slow.test.ts from scene.ts. Run the figure tests with -u to refresh.
import type { drawing } from './scene.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./slow-v4.art.ts');
	});
});
