import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { add, CAP, describe as say, flip, PRODUCT, SHOTS, START } from './model.ts';
import { drawing } from './wired.ts';
import { compactArt } from '../ink/compact-path.ts';

const cupArt = drawing();

const page = readFileSync(new URL('../../../pages/index.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./intro-anatomy.tsui', import.meta.url), 'utf8');
const between = (from: string, to: string) => {
	const at = piece.indexOf(from);
	return piece.slice(at, piece.indexOf(to, at));
};

describe('the Beanshop cup', () => {
	it('starts at three shots and adds one per press, starting a fresh cup once every box is ticked', () => {
		expect(START).toBe(3);
		expect(add(3)).toBe(4);
		expect(add(CAP)).toBe(0);
		expect(CAP).toBe(cupArt.shots.boxes.length);
	});

	it('flips the beat on every press so the press animations replay', () => {
		expect(flip('rest')).toBe('odd');
		expect(flip('odd')).toBe('even');
		expect(flip('even')).toBe('odd');
	});

	it('shows the count on the sticker once: one crossed-out number and one live number', () => {
		expect(piece.match(/class="crossed/g)).toHaveLength(1);
		expect(piece.match(/class="digit now/g)).toHaveLength(1);
		expect(between('{SHOTS}</text>', '</g>\n\t\t\t\t\t</g>')).toMatch(/<text class="digit now" x=\{SLOTS\[1\]\}>\{count\}<\/text>/);
	});

	it('speaks a plain sentence after each change', () => {
		expect(say(4, true)).toBe('Added a shot. The label now says 4 extra shots.');
		expect(say(1, true)).toBe('Added a shot. The label now says 1 extra shot.');
		expect(say(3, false)).toBe('The label now says 3 extra shots.');
		expect(say(0, true)).toBe('A fresh cup. The label now says 0 extra shots.');
	});

	it('runs no idle tour: the barista writing the name is the only thing that plays by itself, and CSS alone plays it', () => {
		expect(piece).not.toContain('setInterval');
		expect(piece).not.toContain('onVisible');
		expect(piece).not.toContain('written');
		const motion = between('@media (prefers-reduced-motion: no-preference)', '@keyframes write-in');
		expect(motion).toMatch(/\.write \{[^}]*animation: write-in 420ms var\(--d\) ease-out both;/);
		expect(motion).toMatch(/\.draw \{[^}]*animation: draw-on 300ms var\(--d\) ease-out both;/);
		expect(motion).toMatch(/animation-timeline: view\(\)/);
		expect(motion).toMatch(/@container style\(--seen: 0\) \{[^}]*\.write,[^}]*\.draw,[^}]*\.eyes \{\s*animation-play-state: paused;/);
	});

	it('never ties the name or the product line to the count', () => {
		const once = between('class="once"', '</g>');
		expect(once).toContain('{PRODUCT}');
		expect(once).not.toMatch(/(?<![.\w])count\b|newest|beat/);
		const name = between('class="name"', '<g class="shots">');
		expect(name).toContain('art.name.markless');
		expect(name).not.toMatch(/(?<![.\w])count\b|newest|beat/);
		expect(PRODUCT).toBe('LATTE · 12 OZ');
		expect(SHOTS).toBe('EXTRA SHOTS');
	});

	it('writes Marcus, doodles him, strikes him out, then writes Markless, in that order', () => {
		const { marcus, doodle, strike, markless } = cupArt.name;
		expect(marcus.map((g) => g.ch).join('')).toBe('Marcus');
		expect(markless.map((g) => g.ch).join('')).toBe('Markless');
		expect(doodle[0]!.delay).toBeGreaterThan(marcus.at(-1)!.delay);
		expect(strike.delay).toBeGreaterThan(doodle.at(-1)!.delay);
		expect(markless[0]!.delay).toBeGreaterThan(strike.delay);
	});

	it('draws no wires, no sheet and no margin note', () => {
		expect(piece).not.toMatch(/class="(pulse|cord|hand)/);
		expect(piece).not.toContain('WIRED BEFORE');
	});

	it('follows the homepage hero and precedes the breakfast playground', () => {
		expect(page).toContain("import IntroAnatomy from '../components/figures/intro/intro-anatomy.tsui';");
		const at = page.indexOf('<IntroAnatomy />');
		const hero = page.indexOf('</LandingHero>');
		expect(hero).toBeGreaterThan(0);
		expect(at).toBeGreaterThan(hero);
		expect(at).toBeLessThan(page.indexOf('title="breakfast.tsui"'));
	});

	it('inks every part: the cup, the doodle, the boxes, the sticker and the steam', () => {
		expect(cupArt.cup.body.ink.length).toBeGreaterThan(500);
		expect(cupArt.cup.body.tone.length).toBeGreaterThan(200);
		expect(cupArt.cup.lid.ink.length).toBeGreaterThan(300);
		expect(cupArt.name.doodle.length).toBeGreaterThanOrEqual(5);
		expect(cupArt.name.strike.length).toBeGreaterThan(10);
		expect(cupArt.shots.boxes.every((box) => box.length > 3 && box.ink.length > 50)).toBe(true);
		expect(cupArt.sticker.ink.length).toBeGreaterThan(100);
		expect(cupArt.steam).toHaveLength(3);
	});

	it('draws the same scene every time', () => {
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(cupArt));
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by wired.test.ts from wired.ts. Run \`vp test -u\` to refresh.
import type { drawing } from './wired.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(cupArt), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./wired.art.ts');
	});
});
