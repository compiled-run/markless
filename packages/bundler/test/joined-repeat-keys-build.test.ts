import { expect, test } from 'vitest';
import type { RuntimePart } from '../src/build/runtime-parts.ts';
import {
	attached,
	board,
	build,
	builtOnce,
	cancelling,
	closedLists,
	heldRows,
	lateRest,
	mixedRows,
	notedPanel,
	page,
	picks,
	pickedRow,
	relayedCallback,
	shipsWhatItWasTold,
	unbuildable,
} from './helpers/runtime-part-apps.ts';

// A client build decides which optional runtime parts its app needs before it reads the runtime, so it builds once and
// ships what a build told the parts up front ships.
const joined = page('`${seat.row}${seat.n}`');
const seeded = picks('<PicksRoot chosen={[]}><PicksItem value="one" /></PicksRoot>');
// Each app beside a build of the same folder told up front which parts to ship, and one told none where that build is allowed.
const decidedAndTold = (source: string, parts: readonly RuntimePart[]) =>
	builtOnce(async () => {
		const decided = await build(source, { write: true });
		return { decided, told: await build(source, { root: decided.root, told: parts }) };
	});
const joinedKeysApp = decidedAndTold(joined, ['joinedRepeatKeys']);
const boardApp = decidedAndTold(board, ['nestedRowCollections']);
const seededApp = decidedAndTold(seeded, ['freshSharedSeeds', 'widgets']);
const attachedApp = decidedAndTold(attached, ['rowBehaviors']);
const unbuildableApp = decidedAndTold(unbuildable, ['unbuiltRows']);
const followedPanelApp = decidedAndTold(notedPanel('Tally', 'open'), ['armWidgets', 'widgets']);
const cancellingApp = decidedAndTold(cancelling, ['blockCancels']);
const pickedRowApp = decidedAndTold(pickedRow, ['rowPropValues']);
const heldRowsApp = decidedAndTold(heldRows, ['rowHandles']);
const relayedCallbackApp = decidedAndTold(relayedCallback, ['relayedCallbacks']);
const closedListsApp = decidedAndTold(closedLists, ['closedRowLists']);
const lateRestApp = decidedAndTold(lateRest, ['lateSpreads']);
const mixedRowsApp = decidedAndTold(mixedRows, ['elementProperties']);
const unbuildableUntold = builtOnce(async () => build(unbuildable, { root: (await unbuildableApp()).decided.root, told: [] }));

test.each([
	['a @for keyed by fields joined into a string', joinedKeysApp],
	['a nested @for over an expression of its enclosing rows', boardApp],
	['an arm holding a component that seeds shared() state', seededApp],
	['attach on an element in a @for row', attachedApp],
	['a list that cannot build a new row', unbuildableApp],
	['a row component handed a value of page state and the row', pickedRowApp],
	['an element handle on the rows of a @for', heldRowsApp],
	['a received callback handed on to a component that tests it', relayedCallbackApp],
	['a handler that cancels in an @if', cancellingApp],
	['a list row whose component holds a list in an @if', closedListsApp],
	['a rest of props handed on to a part an @if draws', lateRestApp],
	['a list row whose checkbox binds indeterminate', mixedRowsApp],
	['an @if holding a component with shared() state, whose owner is handed a value it follows', followedPanelApp],
])('an app with %s builds its client once, with the runtime part for it and no other', async (_shape, app) => {
	const pair = await app();
	expect(pair.decided.builds).toBe(1);
	shipsWhatItWasTold(pair);
	expect(pair.decided.unaccounted).toEqual([]);
});

test('a runtime part changes what ships, so an app shipping it differs from one without it', async () => {
	expect((await unbuildableApp()).decided.shipped).not.toEqual((await unbuildableUntold()).shipped);
});

test('an app with a list that cannot build a new row ships no development message', async () => {
	expect([...(await unbuildableApp()).decided.shipped.values()].join('\n')).not.toContain('is not on the page');
});
