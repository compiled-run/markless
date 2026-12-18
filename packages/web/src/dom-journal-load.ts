import type { DomJournalEntry, DomJournalListener } from '@markless/runtime';

declare const __MARKLESS_ARM_TEXT__: boolean;

type RangeJournal = typeof import('./dom-journal.ts');
// Even an evaluated module's import() costs a task.
let rangeJournal: RangeJournal | undefined;
let rangeJournalLoad: Promise<RangeJournal> | undefined;

// A text written past a range's start anchor (an arm's own text node) needs the range journal's anchor lookup.
export function isDirectJournalEntry(entry: DomJournalEntry): boolean {
	return (
		(entry.type === 'setText' || entry.type === 'setAttr' || entry.type === 'setProp') &&
		!((typeof __MARKLESS_ARM_TEXT__ === 'undefined' || __MARKLESS_ARM_TEXT__) && entry.locator.endsWith(':start'))
	);
}

/** The journal that moves ranges, loaded once for every applier; a promise only while it still loads. */
export function loadRangeJournal(): RangeJournal | Promise<RangeJournal> {
	return (
		rangeJournal ??
		(rangeJournalLoad ??= import('./dom-journal.ts').then(
			(module) => (rangeJournal = module),
			(error: unknown) => {
				rangeJournalLoad = undefined;
				throw error;
			},
		))
	);
}

/** Tells the pass to wait for the range journal before its commits land, while `entries` need it and it has not arrived. */
export function withRangeJournalCode(
	listener: (entries: ReadonlyArray<DomJournalEntry>) => Promise<void>,
): DomJournalListener {
	return Object.assign(listener, {
		code: (entries: ReadonlyArray<DomJournalEntry>) =>
			entries.every(isDirectJournalEntry) ? undefined : loadRangeJournal(),
	});
}
