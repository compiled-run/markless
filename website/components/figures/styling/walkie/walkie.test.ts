import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAMPS, describeCall, hear, turn } from './model.ts';
import { drawing, frozen } from './walkie.ts';

const art = drawing();
const page = readFileSync(new URL('../../../../pages/_styling-files-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./walkie-anatomy.tsrx', import.meta.url), 'utf8');

describe('two base radios on two channels', () => {
	it('turns between the two channels and remembers each one heard once', () => {
		expect(turn('lake')).toBe('hill');
		expect(turn('hill')).toBe('lake');
		expect(hear([], 'lake')).toEqual(['lake']);
		expect(hear(['lake'], 'lake')).toEqual(['lake']);
		expect(hear(['lake'], 'hill')).toEqual(['lake', 'hill']);
	});

	it('gives each file its own added class in the form the compiler writes', () => {
		for (const camp of CAMPS) expect(camp.scope).toMatch(/^mk-[0-9a-z]{6,7}$/);
		expect(new Set(CAMPS.map((camp) => camp.scope)).size).toBe(2);
		expect(describeCall('lake')).toBe('Base, come in. Only the base radio at the lake, on channel mk-1aofz8i, lights up. The one at the hill stays dark.');
	});

	it('shows the added class only after a call, and holds the talk button by pointer and by key', () => {
		expect(piece).toContain("data-heard={heard.join(' ')}");
		expect(piece).toContain('clip-path: inset(0 100% 0 0);');
		expect(piece).toContain('onPointerDown=');
		expect(piece).toContain('onKeyUp=');
		expect(piece).toContain("if (event.key !== ' ' && event.key !== 'Enter') return;");
		expect(piece).toContain('onClick={twist}');
	});

	it('is accessible and still until pressed', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes walkie-/);
	});

	it('draws the same scene every time', () => {
		expect(art.camps.map((camp) => camp.id)).toEqual(['lake', 'hill']);
		for (const camp of art.camps) expect(camp.ink.length).toBeGreaterThan(5000);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is on the trial page', () => {
		expect(page).toContain("import WalkieAnatomy from '../components/figures/styling/walkie/walkie-anatomy.tsrx';");
		expect(page).toContain('<WalkieAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		await expect(frozen(art)).toMatchFileSnapshot('./walkie.art.ts');
	});
});
