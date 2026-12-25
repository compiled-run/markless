import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeCall, ruleOf, tagOf } from './model.ts';
import { drawing } from './rex.ts';
import { scopeOf } from './scopes.ts';

const scopes = { ann: await scopeOf('src/ann.tsrx'), bo: await scopeOf('src/bo.tsrx') };
const art = drawing(scopes);
const page = readFileSync(new URL('../../../../pages/_styling-files-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./two-rex-anatomy.tsrx', import.meta.url), 'utf8');

describe('two dogs called Rex, one owner from each file', () => {
	it('shows the class the compiler really adds, one per file', () => {
		expect(scopes.ann).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.bo).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.ann).not.toBe(scopes.bo);
	});

	it('names the added class only once the owner has whistled', () => {
		expect(ruleOf('ann', scopes, false)).toBe('.rex');
		expect(ruleOf('ann', scopes, true)).toBe('.rex.' + scopes.ann);
		expect(tagOf('bo', scopes, false)).toBe('');
		expect(tagOf('bo', scopes, true)).toBe(scopes.bo);
		expect(describeCall('ann', scopes, true)).toContain('Only her own Rex');
		expect(describeCall('bo', scopes, false)).toBe('Bo lets her Rex go back to the stick.');
	});

	it('puts each Rex nearer the other owner, so the nearest dog is never the one that comes', () => {
		expect(art.dogs.ann.run).toBeGreaterThan(0);
		expect(art.dogs.bo.run).toBeLessThan(0);
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes two-rex-/);
	});

	it('draws the same every time', () => {
		expect(JSON.stringify(drawing(scopes))).toBe(JSON.stringify(art));
		expect(art.dogs.ann.play.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(art).length).toBeLessThan(130_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import TwoRexAnatomy from '../components/figures/styling/two-rex/two-rex-anatomy.tsrx';");
		expect(page).toContain('<TwoRexAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by two-rex.test.ts from rex.ts. Run the figure tests with -u to refresh.
import type { drawing } from './rex.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./two-rex.art.ts');
	});
});
