import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { scopesOfFiles } from '../two-files/scopes.ts';
import { drawing } from './inspector.ts';
import { describePick } from './model.ts';

const scopes = await scopesOfFiles();
const art = drawing(scopes);
const page = readFileSync(new URL('../../../../pages/_styling-files2-2.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./inspector-anatomy.tsrx', import.meta.url), 'utf8');

describe('the element inspector under a page with two .card elements', () => {
	it('shows the class the compiler really adds, one per file', () => {
		expect(scopes.profile).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.product).toMatch(/^mk-[0-9a-z]{5,7}$/);
		expect(scopes.profile).not.toBe(scopes.product);
	});

	it('says what the inspector shows for each pick', () => {
		expect(describePick('profile', scopes)).toBe(
			`Picked the profile card. The inspector shows <div class="card ${scopes.profile}">, and the one rule on it is .card.${scopes.profile}, from profile.tsrx line 4: background pink.`,
		);
		expect(describePick('product', scopes)).toContain(`.card.${scopes.product}, from product.tsrx line 4`);
	});

	it('lists both cards in the tree and one rule for the picked element, with its file', () => {
		expect(piece).toContain('<tspan class="added">{art.scopes.profile}</tspan>');
		expect(piece).toContain('<tspan class="added">{art.scopes.product}</tspan>');
		expect(piece).toContain("<tspan class=\"added\">{'.' + scope}</tspan>");
		expect(piece).toContain("{FILES[shown] + ':' + LINE}");
		expect(piece.match(/class="rule"/g)).toHaveLength(1);
	});

	it('is accessible and still until the reader acts', () => {
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: no-preference');
		expect(piece).not.toMatch(/<h[1-6]/);
		expect(piece).not.toMatch(/:hover/);
		expect(piece).not.toMatch(/!important/);
		for (const name of piece.match(/@keyframes [\w-]+/g) ?? []) expect(name).toMatch(/^@keyframes inspector-/);
	});

	it('draws the same every time and keeps every part inked', () => {
		expect(JSON.stringify(drawing(scopes))).toBe(JSON.stringify(art));
		expect(art.panes.elements.ink.length).toBeGreaterThan(1500);
		expect(art.panes.styles.ink.length).toBeGreaterThan(1500);
		for (const card of art.page.cards) expect(card.ring.length).toBeGreaterThan(1500);
		expect(JSON.stringify(art).length).toBeLessThan(260_000);
	});

	it('is on its trial page', () => {
		expect(page).toContain("import InspectorAnatomy from '../components/figures/styling/inspector/inspector-anatomy.tsrx';");
		expect(page).toContain('<InspectorAnatomy />');
		expect(page).toContain(scopes.profile);
		expect(page).toContain(scopes.product);
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by inspector.test.ts from inspector.ts. Run the figure tests with -u to refresh.
import type { drawing } from './inspector.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./inspector.art.ts');
	});
});
