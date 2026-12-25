import { expect, test } from 'vitest';
import { assertRowWidgetsResolved } from '../src/fns/row-component-mint.ts';

const repeat = { id: 'repeat:0' } as never;
const state = {
	sharedDefinitions: [{ id: 'shared:/bar.tsrx#bar', scope: 'subtree', graphNodeIds: [] }],
} as never;

test('a row part outside every widget of its family is drawn, as the server draws it', () => {
	expect(() => assertRowWidgetsResolved(repeat, state, { instancePath: '', roots: new Map() })).not.toThrow();
});

test('a row whose place among the live widgets is unknown is refused, for the widget it may have missed', () => {
	expect(() =>
		assertRowWidgetsResolved(repeat, state, { instancePath: '', roots: new Map(), unplaced: true }),
	).toThrow('MARKLESS_REPEAT_ROW_COMPONENT_WIDGET_UNRESOLVED');
	expect(() =>
		assertRowWidgetsResolved(repeat, state, {
			instancePath: '',
			roots: new Map([['shared:/bar.tsrx#bar', '']]),
			unplaced: true,
		}),
	).not.toThrow();
});
