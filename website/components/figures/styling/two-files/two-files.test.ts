import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { colourOf, COLOURS, describeEdit } from './model.ts';
import { scopesOfFiles } from './scopes.ts';
import { drawing } from './two-files.ts';

const scopes = await scopesOfFiles();
const art = drawing(scopes);
const page = readFileSync(new URL('../../../../pages/_styling-files2-1.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./two-files-anatomy.tsrx', import.meta.url), 'utf8');

describe('two files that both write .card, above the page they make', () => {
	it('shows the class the compiler really adds, one per file', () => {
		expect(scopes.profile).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.product).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.profile).not.toBe(scopes.product);
	});

	it('steps each rule through its own colours, never one the other file uses', () => {
		expect(colourOf('profile', 0)).toBe('pink');
		expect(colourOf('product', 0)).toBe('khaki');
		expect(colourOf('profile', 1)).toBe('plum');
		expect(colourOf('profile', COLOURS.profile.length)).toBe('pink');
		for (const colour of COLOURS.profile) expect(COLOURS.product).not.toContain(colour);
		expect(describeEdit('product', 1, 0, scopes)).toBe(
			`product.tsrx now says background: palegreen. The product card is palegreen and the profile card stays pink, because Markless ends this rule with .${scopes.product}, a class only the product card has.`,
		);
	});

	it('gives each file its own swatch, its own added class on its rule and on its card', () => {
		expect(piece.match(/class="swatch"/g)).toHaveLength(2);
		expect(piece).toContain("<tspan class=\"added\">{'.' + art.scopes.profile}</tspan>");
		expect(piece).toContain("<tspan class=\"added\">{'.' + art.scopes.product}</tspan>");
		expect(piece).toContain("<tspan class=\"added\">{' ' + art.scopes.profile}</tspan>");
		expect(piece).toContain("<tspan class=\"added\">{' ' + art.scopes.product}</tspan>");
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes two-files-/);
	});

	it('draws the same every time and keeps every part inked', () => {
		expect(JSON.stringify(drawing(scopes))).toBe(JSON.stringify(art));
		for (const file of art.files) expect(file.sheet.ink.length).toBeGreaterThan(1500);
		for (const card of art.page.cards) expect(card.ink.length).toBeGreaterThan(1500);
		expect(JSON.stringify(art).length).toBeLessThan(260_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import TwoFilesAnatomy from '../components/figures/styling/two-files/two-files-anatomy.tsrx';");
		expect(page).toContain('<TwoFilesAnatomy />');
		expect(page).toContain(scopes.profile);
		expect(page).toContain(scopes.product);
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by two-files.test.ts from two-files.ts. Run the figure tests with -u to refresh.
import type { drawing } from './two-files.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./two-files.art.ts');
	});
});
