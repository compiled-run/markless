import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capOf, cardText, describeKey, ignoredKey } from './keycard-model.ts';
import { CARD, drawing } from './keycard.ts';
import { compactArt } from '../ink/compact-path.ts';

const keyArt = drawing();
const page = readFileSync(new URL('../../../pages/concepts/events.mdx', import.meta.url), 'utf8');
const piece = readFileSync(new URL('./keycard-anatomy.tsrx', import.meta.url), 'utf8');

describe('a key, its event card and the hand', () => {
	it('puts the event’s real key on the card', () => {
		expect(cardText('a')).toBe('key: "a"');
		expect(cardText('ArrowLeft')).toBe('key: "ArrowLeft"');
		expect(capOf('ArrowLeft')).toBe('Arrow');
		expect(capOf(' ')).toBe('␣');
		expect(describeKey('a')).toBe('The browser handed your handler an event: key is "a".');
	});

	it('leaves shortcuts, fields and dialogs alone', () => {
		const key = (k: string, mod = {}) => ({ key: k, metaKey: false, ctrlKey: false, altKey: false, ...mod });
		const nobody = { contains: () => false };
		expect(ignoredKey(key('a'), null, nobody)).toBe(false);
		expect(ignoredKey(key('k', { metaKey: true }), null, nobody)).toBe(true);
		expect(ignoredKey(key('a'), { tagName: 'INPUT' }, nobody)).toBe(true);
		expect(ignoredKey(key('a'), { tagName: 'DIV', isContentEditable: true }, nobody)).toBe(true);
		expect(ignoredKey(key('a'), { tagName: 'BUTTON', closest: () => ({}) }, nobody)).toBe(true);
		expect(ignoredKey(key('a'), { tagName: 'BODY', closest: () => null }, nobody)).toBe(false);
	});

	it('has three objects, and only a press sends a card', () => {
		for (const part of ['class="key"', 'class="card"', 'class="hand"']) expect(piece).toContain(part);
		expect(piece).toContain('key = event.key;');
		expect(piece).not.toMatch(/class="cord"|art\.wires|class="hand"[^>]*on[A-Z]/);
		expect(piece).toContain('{ threshold: 0.5 }');
		expect(piece).toContain('>type any key</p>');
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).toContain("if (event.key === 'Escape')");
	});

	it('hints at the throw in pencil until the first card lands', () => {
		expect(keyArt.ghost.card.length).toBeGreaterThan(300);
		expect(keyArt.ghost.arrow.length).toBeGreaterThan(300);
		expect(piece).toContain("<g class=\"ghost\" aria-hidden=\"true\">");
		expect(piece).toContain(".scene:not([data-beat='rest']) .ghost");
	});

	it('flies the card along the path the drawing sketches', () => {
		const at = (x: number, y: number) => `translate(${x}px, ${y}px)`;
		expect(piece).toContain(`${at(CARD.fromX, CARD.fromY)} rotate(4deg) scale(0.8)`);
		expect(piece).toContain(`${at(CARD.midX, CARD.midY)} rotate(${CARD.midTurn}deg)`);
		expect(piece).toContain(`${at(CARD.restX, CARD.restY)} rotate(${CARD.restTurn}deg)`);
	});

	it('draws the same scene every time', () => {
		expect(keyArt.hand.ink.length).toBeGreaterThan(300);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(keyArt));
	});

	it('is on the Events page under its own heading', () => {
		expect(page).toContain("import KeycardAnatomy from '../../components/figures/events/keycard-anatomy.tsrx';");
		const heading = page.indexOf("## Your function gets the browser's event");
		expect(heading).toBeGreaterThan(-1);
		expect(heading).toBeLessThan(page.indexOf('<KeycardAnatomy />'));
	});
});

describe('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const module = `// Written by keycard.test.ts from keycard.ts. Run the figure tests with -u to refresh.
import type { drawing } from './keycard.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(compactArt(keyArt), null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./keycard.art.ts');
	});
});
