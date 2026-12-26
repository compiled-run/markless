import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { candidates, inkSheet, termCandidates } from './card-ink.ts';
import { IDEAS, inkName, KEYWORD_INK, type Keyword, liveInk, type Term, TERM_IDEAS, TERM_INK, termName } from './card-ink-picks.ts';
import { GLOSSARY } from './term-glossary.ts';

const all = candidates();
const terms = termCandidates();
const keywords = Object.keys(KEYWORD_INK) as Keyword[];
const css = readFileSync(new URL('../../styles/global.css', import.meta.url), 'utf8');

describe('keyword card drawings', () => {
	it('has four candidates for the async three and each rework, two for the rest, each a different idea in one line', () => {
		for (const keyword of keywords) {
			const count = ['@pending', '@try', '@catch', '@if', '@for', '@{'].includes(keyword) ? 4 : 2;
			expect(all[keyword], keyword).toHaveLength(count);
			expect(new Set(IDEAS[keyword]).size, keyword).toBe(count);
			for (const { idea, sketch } of all[keyword]) {
				expect(idea.length, idea).toBeLessThan(90);
				expect(sketch.ink.length, idea).toBeGreaterThan(1000);
				expect(sketch.labels, idea).toEqual([]);
			}
		}
	});

	it('picks a drawn candidate for every keyword, and only a live pick marks a tip', () => {
		for (const keyword of keywords) {
			const { pick, live } = KEYWORD_INK[keyword];
			expect(all[keyword][pick - 1], keyword).toBeDefined();
			expect(liveInk(keyword)).toBe(live ? inkName(keyword) : undefined);
		}
		expect(liveInk('@nope')).toBeUndefined();
		expect(liveInk('toString')).toBeUndefined();
	});

	it('paints each keyword sheet from global.css by its file, never through a variable', () => {
		for (const keyword of keywords) expect(css).toContain(`.tsui-tip[data-ink='${inkName(keyword)}'] > .tsui-tip-title::before {\n\tmask-image: url(/card-ink/${inkName(keyword)}.svg);`);
		for (const declaration of css.match(/[^;{}]*url\(\/card-ink[^;]*;/g) ?? []) expect(declaration).not.toContain('var(');
	});

	it('keeps each sheet small enough to fetch on the first hover', () => {
		for (const keyword of keywords) for (const { idea, sketch } of all[keyword]) expect(inkSheet(sketch).length, idea).toBeLessThan(32_000);
	});
});

describe('glossary term drawings', () => {
	it('has two candidates for every glossary term without a sketch, each its own idea', () => {
		for (const term of Object.keys(TERM_IDEAS) as Term[]) {
			expect(GLOSSARY[term], term).toBeTruthy();
			expect(terms[term], term).toHaveLength(['prop', 'handle'].includes(term) ? 4 : 2);
			expect(terms[term][TERM_INK[term].pick - 1], term).toBeDefined();
			if (TERM_INK[term].live) expect(css).toContain(`.ink-sheet[data-ink='${termName(term)}']::after {\n\tmask-image: url(/card-ink/${termName(term)}.svg);`);
			for (const { idea, sketch } of terms[term]) {
				expect(sketch.ink.length, idea).toBeGreaterThan(800);
				expect(inkSheet(sketch).length, idea).toBeLessThan(32_000);
			}
		}
	});
});

describe('frozen keyword sheets', () => {
	it('freezes every pick and every trial candidate into public/card-ink (run with -u after editing)', async () => {
		for (const keyword of keywords) {
			const name = inkName(keyword);
			await expect(inkSheet(all[keyword][KEYWORD_INK[keyword].pick - 1]!.sketch)).toMatchFileSnapshot(`../../public/card-ink/${name}.svg`);
			for (const [i, { sketch }] of all[keyword].entries()) await expect(inkSheet(sketch)).toMatchFileSnapshot(`../../public/card-ink/trial/${name}-${i + 1}.svg`);
		}
		for (const term of Object.keys(terms) as Term[]) {
			await expect(inkSheet(terms[term][TERM_INK[term].pick - 1]!.sketch)).toMatchFileSnapshot(`../../public/card-ink/${termName(term)}.svg`);
			for (const [i, { sketch }] of terms[term].entries()) await expect(inkSheet(sketch)).toMatchFileSnapshot(`../../public/card-ink/trial/${termName(term)}-${i + 1}.svg`);
		}
	});
});
