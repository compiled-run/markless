import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtRule, describe as say, FILES, next, ORDER } from './model.ts';
import { drawing } from './built-css.ts';
import { compiled, scopes as compileScopes } from './scopes.ts';

const scopes = await compileScopes();
const art = drawing(scopes);
const page = readFileSync(new URL('../../../../pages/_styling-files2-3.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./built-css-anatomy.tsrx', import.meta.url), 'utf8');

describe('two files that both write .card, before and after the build', () => {
	it('shows the class the compiler really adds for each file, and the rule exactly as it ships', async () => {
		expect(scopes.profile).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.product).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.profile).not.toBe(scopes.product);
		for (const file of ORDER) {
			const { css } = await compiled(file);
			expect(css.replace(/\s+/g, '').replace(';}', '}')).toBe(builtRule(file, scopes).join(''));
			expect(art.built.rules.find((rule) => rule.file === file)?.added).toBe('.' + scopes[file]);
		}
	});

	it('goes from the source to the build, picks a pair, and lets go', () => {
		expect(next('source', 'profile')).toBe('source');
		expect(next('source', 'build')).toBe('built');
		expect(next('built', 'profile')).toBe('profile');
		expect(next('profile', 'product')).toBe('product');
		expect(next('product', 'product')).toBe('built');
		expect(next('profile', 'escape')).toBe('built');
		expect(next('built', 'escape')).toBe('source');
		expect(next('profile', 'build')).toBe('built');
		expect(say('profile', scopes)).toBe(`The rule .card.${scopes.profile} came from profile.tsrx. It styles only the profile card, whose class is card ${scopes.profile}.`);
		expect(say('built', scopes)).toContain(`.card.${scopes.product} and colours only the product card`);
	});

	it('keeps each source sheet reading .card with its own colour, and the cards in those colours', () => {
		expect(art.sources.map((sheet) => sheet.colour)).toEqual([FILES.profile.colour, FILES.product.colour]);
		expect(piece).toContain(`<tspan class="sel">.card</tspan>{' {'}`);
		expect(piece).toContain(`fill: ${FILES.profile.colour};`);
		expect(piece).toContain(`fill: ${FILES.product.colour};`);
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		expect(piece).not.toMatch(/#[0-9a-f]{3,6}\b|oklch\(/i);
	});

	it('draws the same every time and stays small', () => {
		expect(JSON.stringify(drawing(scopes))).toBe(JSON.stringify(art));
		for (const card of art.cards) expect(card.picture.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(art).length).toBeLessThan(70_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import BuiltCssAnatomy from '../components/figures/styling/built-css/built-css-anatomy.tsrx';");
		expect(page).toContain('<BuiltCssAnatomy />');
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by built-css.test.ts from built-css.ts. Run the figure tests with -u to refresh.
import type { drawing } from './built-css.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./built-css.art.ts');
	});
});
