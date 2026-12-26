import { readFileSync } from 'node:fs';
import { renderToString, type SsrRenderable } from '@markless/core';
import { describe, expect, it } from 'vitest';
import Subtitle from './subtitle.tsui';
import Term from './term.tsui';
import TermParagraph from './term-paragraph.tsui';
import { GLOSSARY, PICTURES, PLACES } from './term-glossary.ts';
import { drawing } from './term-ink.ts';
import { splitTerms } from './term-split.ts';
import { spriteArt } from '../figures/ink/sprite.ts';

const sketches = drawing();
const source = readFileSync(new URL('./term.tsui', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../pages/index.mdx', import.meta.url), 'utf8');

// The compiled module is an SSR artifact; its editor type is the authored component.
const render = (component: unknown, props: Record<string, unknown>) =>
	renderToString(component as SsrRenderable, { props });

const tag = (html: string, pattern: RegExp) => html.match(pattern)?.[0] ?? '';

describe('Term', () => {
	it('explains a word that has no sketch with its caption alone', async () => {
		const html = await render(Term, { word: 'state' });
		expect(html).toContain(GLOSSARY.state);
		expect(html).toMatch(/class="sketch none[" ]/);
	});

	it('defines every glossary word in one plain sentence', () => {
		const pictured = Object.entries(PICTURES).map(([word, entry]) => [word, entry.caption] as const);
		for (const [word, caption] of [...Object.entries(GLOSSARY), ...pictured]) {
			expect(caption.length, word).toBeLessThan(120);
			expect(caption.trim().endsWith('.'), word).toBe(true);
		}
	});

	it('is a focusable button in the text that controls its caption popup', async () => {
		const html = await render(Term, { word: 'elements' });
		const button = tag(html, /<button[^>]*>elements<\/button>/);
		const tip = tag(html, /<div[^>]*data-term="elements"[^>]*>/);
		const id = tip.match(/\bid="([^"]+)"/)?.[1];
		expect(button).toContain('type="button"');
		expect(id).toBeTruthy();
		expect(button).toContain(`aria-controls="${id}"`);
		expect(button).toContain('aria-expanded="false"');
		expect(tip).toContain('aria-label="elements"');
		expect(html).toContain(GLOSSARY.elements);
	});

	it('serves the popup hidden, with the drawing hidden from screen readers', async () => {
		const html = await render(Term, { word: 'events' });
		const tip = tag(html, /<div[^>]*data-term="events"[^>]*>/);
		expect(tip).toContain('hidden');
		expect(tip).toContain('role="dialog"');
		expect(tag(html, /<svg[^>]*>/)).toContain('aria-hidden="true"');
		expect(html).toContain(GLOSSARY.events);
		expect(html).toContain('>onClick</text>');
	});

	it('labels the elements sketch with the tags that draw it', async () => {
		const html = await render(Term, { word: 'elements' });
		for (const label of ['&lt;h1&gt;', '&lt;p&gt;', '&lt;button&gt;']) expect(html).toContain(`>${label}</text>`);
	});

	it('draws a component as one Avatar placed three times', async () => {
		const html = await render(Term, { word: 'component' });
		expect(html).toContain(GLOSSARY.component);
		expect(html).toContain('>&lt;Avatar /&gt;</text>');
		expect(sketches.component.ink.length).toBeGreaterThan(500);
		expect(sketches.component.pink).toBe('');
	});

	it('is built on the headless popover, so a tap opens it and Escape or a press outside closes it', () => {
		expect(source).toContain("import { popover } from '@markless/ui'");
		expect(source).toContain('<popover.root');
		expect(source).not.toContain('tooltip');
		expect(source).toMatch(/onPointerover=/);
		expect(source).toMatch(/onFocus=/);
	});

	it('shows a word from an example with that example\'s own drawing, in each of its poses, and no glossary link', async () => {
		for (const [word, { caption, picture }] of Object.entries(PICTURES)) {
			expect(readFileSync(new URL('../../public' + picture.src, import.meta.url), 'utf8'), word).toMatch(/^<svg/);
			const html = await render(Term, { word });
			expect(html).toContain(caption);
			expect(html.match(new RegExp(`<img[^>]*src="${picture.src}"`, 'g')), word).toHaveLength(picture.poses.length);
			for (const pose of picture.poses) expect(html).toContain(`>${pose.label}</span>`);
			expect(html).toMatch(/<span class="picture[^"]*" aria-hidden="true">/);
			expect(html).not.toContain('In the glossary');
			expect(html).not.toContain('class="sketch"');
			expect(picture.width).toBeGreaterThanOrEqual(5);
			expect(picture.width).toBeLessThanOrEqual(7);
		}
		expect(await render(Term, { word: 'state' })).toContain('In the glossary');
	});

	it('names the plunger and the flipper on the pinball table', async () => {
		const elements = readFileSync(new URL('../../pages/build/elements.mdx', import.meta.url), 'utf8');
		expect(elements).toContain('<TermParagraph text="Pull the plunger, then press a flipper as the ball reaches it." terms="plunger flipper" />');
		for (const word of ['plunger', 'flipper']) expect(elements).toContain(`url(${PICTURES[word]!.picture.src})`);
		const html = await render(TermParagraph, { text: 'Pull the plunger, then press a flipper as the ball reaches it.', terms: 'plunger flipper' });
		expect(html).toContain('role="paragraph"');
		expect(html.match(/aria-controls=/g)).toHaveLength(2);
		expect(html.replace(/<div[^>]*hidden[\s\S]*?<\/div>/g, '').replace(/<[^>]*>/g, '')).toContain('Pull the plunger, then press a flipper as the ball reaches it.');
	});

	it('draws a picked glossary word from its one shared sheet, not inline', async () => {
		const html = await render(Term, { word: 'resume' });
		expect(html).toMatch(/<span class="ink-sheet[^"]*" data-ink="term-resume" aria-hidden="true"><\/span>/);
		expect(html).toMatch(/class="sketch none[" ]/);
		expect(await render(Term, { word: 'plunger' })).not.toContain('ink-sheet');
	});

	it('underlines the word with a dotted ink line', () => {
		expect(source).toContain('text-decoration: underline dotted var(--ink);');
	});

	it('writes captions with no em dashes or semicolons', () => {
		for (const caption of Object.values(GLOSSARY)) expect(caption).not.toMatch(/[—;]/);
	});

	it('keeps each code fragment in a caption on one line', () => {
		for (const caption of Object.values(GLOSSARY)) expect(caption).not.toMatch(/\{ |[(=] |\w = /);
	});

	it('draws with filled ink only: no filters, patterns, hrefs or dy', () => {
		const drawing = source.slice(source.indexOf('<svg'), source.indexOf('</svg>'));
		expect(drawing.length).toBeGreaterThan(100);
		expect(drawing).not.toMatch(/<(filter|pattern)\b|\bhref=(?!\{INK \+ )|\bdy=/);
		for (const sketch of [sketches.elements, sketches.events]) {
			expect(sketch.ink.length).toBeGreaterThan(500);
			expect(sketch.pink).toMatch(/^M/);
		}
	});
});

describe('Subtitle', () => {
	it('keeps a plain text line as a paragraph', async () => {
		const html = await render(Subtitle, { text: 'Stacked sections.' });
		expect(html).toMatch(/<p class="page-subtitle[^"]*">Stacked sections\.<\/p>/);
	});

	it('turns listed words into terms and leaves the wording as written', async () => {
		const text = 'Write elements and events in JavaScript. Markless is designed to compile them to any device.';
		expect(splitTerms(text, 'elements events').map((piece) => piece.text).join('')).toBe(text);
		expect(splitTerms(text, 'events elements').filter((piece) => piece.term).map((piece) => piece.text)).toEqual(['elements', 'events']);
		const html = await render(Subtitle, { text, terms: 'elements events' });
		expect(html).toContain('role="paragraph"');
		expect(html.match(/aria-controls=/g)).toHaveLength(2);
		expect(html.replace(/<[^>]*>/g, '')).toContain('Write elements and events in JavaScript.');
	});

	it('explains values and instructions on the reading page', async () => {
		const reading = readFileSync(new URL('../../pages/start/reading-tsui.mdx', import.meta.url), 'utf8');
		expect(reading).toContain('<Subtitle text="TSUI is TypeScript with user interface elements. A .tsui file is made of two things: values and instructions." terms="values instructions" />');
		for (const word of ['values', 'instructions'] as const) {
			const html = await render(Term, { word });
			expect(html).toContain(GLOSSARY[word]);
			expect(html).toContain('aria-controls=');
		}
		expect(sketches.values.ink.length).toBeGreaterThan(100);
		expect(sketches.instructions.ink.length).toBeGreaterThan(100);
	});

	it('opens one plain-text popup on the Pages page phrase', async () => {
		const text = 'Every address in your app, like `/menu`, is a file in the pages folder.';
		const pages = readFileSync(new URL('../../pages/router/pages.mdx', import.meta.url), 'utf8');
		expect(pages).toContain(`<Subtitle text="${text}" terms={['pages folder']} />`);
		const html = await render(Subtitle, { text, terms: ['pages folder'] });
		expect(html.match(/aria-controls=/g)).toHaveLength(1);
		expect(tag(html, /<button[^>]*>[\s\S]*?<\/button>/)).not.toContain('<code');
		expect(html).toContain(PLACES['pages folder']);
	});

	it('opens a popup on a phrase with code in it, with no glossary card', async () => {
		const text = 'Every address in your app, like `/menu`, is a file in the `pages` folder.';
		const html = await render(Subtitle, { text, terms: ['`pages` folder'] });
		expect(html.match(/aria-controls=/g)).toHaveLength(1);
		expect(tag(html, /<div[^>]*data-term="pages folder"[^>]*>/)).toContain('aria-label="pages folder"');
		expect(tag(html, /<button[^>]*>[\s\S]*?<\/button>/).replace(/<!--[^>]*-->/g, '')).toMatch(/<code[^>]*>pages<\/code><span[^>]*> folder<\/span>/);
		expect(html).toMatch(/<code[^>]*>\/menu<\/code>/);
		expect(html).toContain(PLACES['pages folder']);
		expect(html).toMatch(/<svg class="sketch[ "]/);
		expect(html).not.toContain('In the glossary');
		expect(html.replace(/<div[^>]*hidden[\s\S]*?<\/div>/g, '').replace(/<[^>]*>/g, '')).toContain(text.replaceAll('`', ''));
	});

	it('draws the pages folder with only its file names and the addresses they make', () => {
		expect(sketches.pagesFolder.labels.map((label) => label.text)).toEqual(['pages', 'menu.tsui', 'shop', 'hats.tsui', '/menu', '/shop/hats']);
		expect(sketches.pagesFolder.ink.length).toBeGreaterThan(500);
		expect(sketches.pagesFolder.pink).toBe('');
	});

	it('is what the intro page uses', () => {
		expect(page).toContain(
			'subtitle="Why write the same app three times? Markless turns the elements, events and CSS you already know into web pages and native screens." terms="elements events">',
		);
	});
});

describe('frozen art', () => {
	it('freezes the sketches into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const sprite = spriteArt({ sketches, none: { paper: '', pink: '', hatch: '', cover: '', fine: '', ink: '' } });
		const module = `// Written by term.test.ts from term-ink.ts. Run \`vp test -u\` to refresh.
import type { drawing } from './term-ink.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(sprite.art.sketches, null, '\t')};

/** The sprite id of an empty outline, for a card with no sketch. */
export const BLANK_INK = ${JSON.stringify(sprite.art.none.paper)};
`;
		await expect(module).toMatchFileSnapshot('./term-art.ts');
		await expect(sprite.svg).toMatchFileSnapshot('./term-art.ink.svg');
	});
});
