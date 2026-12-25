import { describe, expect, it } from 'vitest';
import {
	CARD_ASKING,
	CARD_CLOSED,
	CARD_SHOWN,
	CARD_WAITING,
	cardOf,
	RENAME_APPLYING,
	RENAME_CLOSED,
	RENAME_FINDING,
	RENAME_NAMING,
	shiftSpans,
	transitionCard,
	transitionRename,
	type CardState,
	type RenameState,
} from './info-card.ts';

describe('the info card lifecycle', () => {
	const closed: CardState = { phase: CARD_CLOSED };
	const waiting: CardState = { phase: CARD_WAITING, offset: 4, timer: 0 };
	const asking = (reason: 'pointer' | 'key'): CardState => ({ phase: CARD_ASKING, reason, offset: 4, ask: 1 });
	const shown = (reason: 'pointer' | 'key' | 'problem'): CardState => ({
		phase: CARD_SHOWN,
		reason,
		start: 2,
		end: 6,
		card: { title: 'x', kind: '', body: '' },
	});

	it('waits on a resting pointer, asks, then shows', () => {
		expect(transitionCard(closed, waiting)).toBe(waiting);
		expect(transitionCard(waiting, asking('pointer')).phase).toBe(CARD_ASKING);
		expect(transitionCard(asking('pointer'), shown('pointer')).phase).toBe(CARD_SHOWN);
		expect(transitionCard(shown('pointer'), waiting)).toBe(waiting);
	});

	it('stays shown over the same span, as a scroll redraws it', () => {
		expect(transitionCard(shown('pointer'), shown('pointer')).phase).toBe(CARD_SHOWN);
		expect(transitionCard(shown('key'), shown('key')).phase).toBe(CARD_SHOWN);
		expect(() => transitionCard(shown('key'), { ...shown('key'), start: 9 } as CardState)).toThrow();
	});

	it('asks at once for the key, from any state, and shows a problem only when nothing else is up', () => {
		for (const from of [closed, waiting, shown('problem'), shown('pointer')]) expect(transitionCard(from, asking('key')).phase).toBe(CARD_ASKING);
		expect(transitionCard(closed, shown('problem')).phase).toBe(CARD_SHOWN);
		expect(transitionCard(shown('problem'), shown('problem')).phase).toBe(CARD_SHOWN);
		expect(() => transitionCard(shown('key'), shown('problem'))).toThrow();
		expect(() => transitionCard(asking('key'), shown('problem'))).toThrow();
	});

	it('closes from anywhere and refuses the moves its lifecycle has not got', () => {
		for (const from of [closed, waiting, asking('key'), shown('key')]) expect(transitionCard(from, closed)).toBe(closed);
		expect(() => transitionCard(closed, asking('pointer'))).toThrow();
		expect(() => transitionCard(closed, shown('pointer'))).toThrow();
		expect(() => transitionCard(asking('key'), shown('pointer'))).toThrow();
		expect(() => transitionCard(asking('pointer'), waiting)).not.toThrow();
	});
});

describe('the card a refused key shows', () => {
	it('opens from closed with its reason, as a problem card does, and closes on the next move', () => {
		const refused = { phase: CARD_SHOWN, reason: 'refused', start: 3, end: 3, card: { title: 'Nothing here can be renamed.', kind: '', body: '' } } as const;
		expect(transitionCard({ phase: CARD_CLOSED }, refused)).toBe(refused);
		expect(transitionCard(refused, { phase: CARD_CLOSED }).phase).toBe(CARD_CLOSED);
	});
});

describe('the card a token shows', () => {
	it('is the static blocks’ title and sentence for a documented token', () => {
		expect(cardOf({ start: 0, end: 3, token: '@if', kind: 'Conditional', doc: 'Shows its block while the test is true.', fromLastGood: false })).toEqual({
			title: '@if',
			kind: 'Conditional',
			body: 'Shows its block while the test is true.',
		});
	});

	it('says where a name is declared, and the module an import comes from', () => {
		expect(cardOf({ start: 0, end: 4, token: 'cart', kind: 'Watched value', doc: '', declared: { file: 'cart.tsrx', line: 4 }, fromLastGood: false }).body).toBe(
			'Declared in `cart.tsrx`, line 4.',
		);
		expect(
			cardOf({ start: 0, end: 4, token: 'Badge', kind: 'import', doc: '', from: './badge.tsrx', declared: { file: 'badge.tsrx', line: 1 }, fromLastGood: false }).body,
		).toBe('Imported from `./badge.tsrx`. Declared in `badge.tsrx`, line 1.');
	});
});

describe('keeping problem spans on their code while the reader types', () => {
	const spans = [
		{ start: 10, end: 14 },
		{ start: 30, end: 33 },
	];

	it('moves the spans after an edit by its length and keeps the ones before it', () => {
		const before = 'a'.repeat(40);
		const after = `${before.slice(0, 20)}xyz${before.slice(20)}`;
		expect(shiftSpans(spans, before, after)).toEqual([
			{ start: 10, end: 14 },
			{ start: 33, end: 36 },
		]);
	});

	it('drops a span the edit touched', () => {
		const before = `${'a'.repeat(12)}b${'a'.repeat(27)}`;
		const after = `${'a'.repeat(12)}${'a'.repeat(27)}`;
		expect(shiftSpans(spans, before, after)).toEqual([{ start: 29, end: 32 }]);
	});
});

describe('the rename lifecycle', () => {
	const naming: RenameState = { phase: RENAME_NAMING, start: 1, end: 4, name: 'cart', caret: 2 };
	it('finds the name, takes the new one, applies it, and goes back to naming on a refusal', () => {
		const finding = transitionRename({ phase: RENAME_CLOSED }, { phase: RENAME_FINDING, ask: 1 });
		expect(transitionRename(finding, naming)).toBe(naming);
		const applying = transitionRename(naming, { ...naming, phase: RENAME_APPLYING });
		expect(transitionRename(applying, { ...naming, message: 'No.' }).phase).toBe(RENAME_NAMING);
		expect(transitionRename(applying, { phase: RENAME_CLOSED }).phase).toBe(RENAME_CLOSED);
	});

	it('refuses to apply a rename it never named, or to name without finding', () => {
		expect(() => transitionRename({ phase: RENAME_CLOSED }, naming)).toThrow();
		expect(() => transitionRename({ phase: RENAME_CLOSED }, { ...naming, phase: RENAME_APPLYING })).toThrow();
		expect(() => transitionRename(naming, { phase: RENAME_FINDING, ask: 2 })).toThrow();
	});
});
