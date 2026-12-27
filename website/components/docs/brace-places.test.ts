import { readFileSync } from 'node:fs';
import { renderToString, type SsrRenderable } from '@markless/core';
import { describe, expect, it } from 'vitest';
import { spriteArt } from '../figures/ink/sprite.ts';
import BracePlaces from './brace-places.tsui';
import { drawing } from './brace-places-ink.ts';
import { PLACES } from './term-glossary.ts';

const sketches = drawing();
const shared = ['term.tsui', 'term-art.ts', 'term-glossary.ts'].map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')).join('');

// The compiled module is an SSR artifact; its editor type is the authored component.
const render = (component: unknown) => renderToString(component as SsrRenderable, { props: { number: 'cool' } });

describe('the three places braces go', () => {
	it('opens a sketch and a caption on each place, with no glossary card', async () => {
		const html = await render(BracePlaces);
		expect(html.match(/aria-controls=/g)).toHaveLength(3);
		for (const word of ['in text', 'in an attribute', 'as a handler']) expect(html).toContain(`data-term="${word}"`);
		for (const label of ['40% cool', 'onClick={push}']) expect(html).toContain(`>${label}</text>`);
		expect(html).not.toMatch(/class="sketch none[" ]/);
		expect(html).not.toContain('In the glossary');
		expect(html.replace(/<div[^>]*hidden[\s\S]*?<\/div>/g, '').replace(/<(style|script)\b[\s\S]*?<\/\1>|<[^>]*>/g, '').replace(/\s+/g, ' ').trim()).toBe(
			'Braces go in three places: in text, in an attribute, and as a handler. All three below use one number, cool.',
		);
	});

	it('is the reading page that carries them, not the files every page with a term downloads', () => {
		const page = readFileSync(new URL('../../pages/start/reading-tsui.mdx', import.meta.url), 'utf8');
		expect(page).toContain('<BracePlaces number="cool" />');
		for (const key of Object.keys(sketches)) expect(shared).not.toContain(key);
		expect(Object.keys(PLACES)).toEqual(['pages folder']);
	});

	it('freezes the sketches into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const sprite = spriteArt(sketches);
		const module = `// Written by brace-places.test.ts from brace-places-ink.ts. Run \`vp test -u\` to refresh.
import type { drawing } from './brace-places-ink.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(sprite.art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./brace-places-art.ts');
		await expect(sprite.svg).toMatchFileSnapshot('./brace-places-art.ink.svg');
	});
});
