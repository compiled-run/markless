import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aimAt, ANSWERS, clampStick, DEAD, describeAnswer, REPLIES } from './model.ts';
import { drawing } from './wheel.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_conditionals-figure-variants.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./wheel-anatomy.tsrx', import.meta.url), 'utf8');

describe('a dialogue wheel where what you say picks the one reply', () => {
	it('reads the stick by direction, and keeps it in its well', () => {
		expect(aimAt(0, 0)).toBe('');
		expect(aimAt(DEAD - 1, 0)).toBe('');
		expect(aimAt(0, -40)).toBe('coin');
		expect(aimAt(-40, 20)).toBe('sword');
		expect(aimAt(40, 20)).toBe('flower');
		expect(clampStick(300, 0, 37)).toEqual([37, 0]);
		expect(REPLIES).toEqual({ coin: 'Pass.', sword: 'Rude!', flower: 'Aww.', nothing: 'Well?' });
		expect(describeAnswer('sword')).toBe('You draw your sword. The skull says Rude! That is the only reply on the page.');
	});

	it('gives each reply its own case of one @switch, and @default when you say nothing', () => {
		expect(piece).toMatch(/@switch \(answer\) \{/);
		for (const answer of ANSWERS) expect(piece).toContain(`@case '${answer}': {`);
		expect(piece).toContain('@default: {');
		expect(piece.match(/<g class="bubble"/g)).toHaveLength(4);
	});

	it('has the skull, the bubble and the wheel, and stays accessible', () => {
		expect(art.wheel.wedges.map((w) => w.answer)).toEqual([...ANSWERS]);
		expect(piece).toContain('class="knob"');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/else return;\s*event\.preventDefault/);
	});

	it('draws the same scene every time, and stays small', () => {
		expect(art.skull.ink.length).toBeGreaterThan(1000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
		expect(JSON.stringify(art).length).toBeLessThan(60_000);
	});

	it('is on the trial page', () => {
		expect(page).toContain("import WheelAnatomy from '../components/figures/conditionals2/wheel/wheel-anatomy.tsrx';");
		expect(page).toContain('<WheelAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by wheel.test.ts from wheel.ts. Run the figure tests with -u to refresh.
import type { drawing } from './wheel.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./wheel.art.ts');
	});
});
