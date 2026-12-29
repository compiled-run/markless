import { expect, test } from 'vitest';
import { heldScriptTexts } from '../src/held-script.ts';
import { authoredRefilledFieldsSource, createInlineRefilledFieldsSource } from '../src/inline/refilled-fields.ts';
import { createSyncPolicyTable, renderToString, withArmEventHostMarks, withEventHostMarks, withPoliciesAroundArm } from '../src/render-to-string.ts';

const event = (hostNodeId: string, eventName: string, refill?: boolean) => ({
	hostNodeId,
	eventName,
	symbolId: 'symbol:0',
	captures: [],
	...(refill === undefined ? {} : { refill }),
});
const locators = [
	{ hostNodeId: 'form', index: 1 },
	{ hostNodeId: 'pick', index: 2 },
	{ hostNodeId: 'list', index: 3 },
];
const html = '<form><select></select><ul><li><input></li><li><input></li></ul></form>';
const marked = (view: object, refills?: boolean) =>
	withEventHostMarks({ locators, events: [], asyncBoundaries: [], ...view } as never, html, createSyncPolicyTable(), [], refills);

test('only an element whose handler may do more than change the page is marked', () => {
	expect(marked({ events: [event('pick', 'change', true)] })).toBe(html.replace('<select', '<select m:on="change:0"'));
	expect(marked({ events: [event('pick', 'change')] })).toBe(html.replace('<select', '<select m:back m:on="change:0"'));
	expect(marked({ events: [event('pick', 'click', false)] })).toBe(html.replace('<select', '<select m:back m:on="click:0"'));
	expect(marked({ events: [event('form', 'change'), event('pick', 'change', true)] })).toBe(
		html.replace('<form', '<form m:back m:on="change:0"').replace('<select', '<select m:on="change:1"'),
	);
	expect(marked({ events: [event('pick', 'click'), event('form', 'submit')] })).not.toContain('m:back');
	expect(marked({ events: [event('pick', 'change')] }, false)).toBe(html.replace('<select', '<select m:on="change:0"'));
});

test('each served row whose handler may do more is marked', () => {
	const rows = (refill?: boolean, ends: object | null = { rowEndOffset: 0 }) =>
		marked({
			keyedRepeats: [
				{ id: 'repeat:0', parentHostNodeId: 'list', rowStartOffset: 0, ...ends, rowEvents: [{ ...event('box', 'change', refill), hostPath: [0] }] },
			],
		});
	expect(rows(true)).not.toContain('m:back');
	expect(rows(undefined, null)).toBe(html.replace('<ul', '<ul m:back m:on="change"'));
	expect(rows()).toBe(html.replace('<ul', '<ul m:on="change"').replaceAll('<input', '<input m:back=""'));
});

test('a block streamed in later is marked as the page is, its rows included', () => {
	const arm = '<select></select><ul><li><input></li></ul>';
	const streamed = (refill?: boolean, refills = true) => {
		const armRecords = {
			locators: [
				{ hostNodeId: 'pick', index: 0 },
				{ hostNodeId: 'list', index: 1 },
			],
			events: [event('pick', 'change', refill)],
			keyedRepeats: [
				{ id: 'repeat:0', parentHostNodeId: 'list', rowStartOffset: 0, rowEndOffset: 0, rowEvents: [{ ...event('box', 'change', refill), hostPath: [0] }] },
			],
		};
		const around = withPoliciesAroundArm(
			armRecords as never,
			{
				html: `<main><!--markless:async:b0-->${arm}<!--/markless:async:b0--></main>`,
				structure: { anchors: [{ kind: 'async', id: 'b0', elementStart: 1, elementEnd: 5, html: arm }] },
			} as never,
			{ locators: [], events: [], asyncBoundaries: [{ id: 'b0', startAnchor: { strategy: 'dom-order-comment', index: 0 }, armRecords }] } as never,
			'b0',
		);
		expect(around.armRecords).not.toHaveProperty('rowPolicies');
		return withArmEventHostMarks(around.armRecords, arm, around.rowMarks, refills);
	};
	const heard = arm.replace('<select', '<select m:on="change:0"');
	expect(streamed(true)).toBe(heard);
	expect(streamed()).toBe(arm.replace('<select', '<select m:back m:on="change:0"').replace('<input', '<input m:back=""'));
	expect(streamed(undefined, false)).toBe(heard);
});

test('a page with no handler for an edit has no script for it', async () => {
	expect(createInlineRefilledFieldsSource([event('a', 'click'), event('a', 'submit')])).toBe('');
	expect(createInlineRefilledFieldsSource([event('a', 'input', true)])).toMatch(/\)\("m\\\\:back"\);$/);
	expect(createInlineRefilledFieldsSource([event('a', 'document.change')])).toMatch(/,1\);$/);
	expect(createInlineRefilledFieldsSource([event('a', 'input', true)], undefined, false)).toMatch(/,1\);$/);
	expect(createInlineRefilledFieldsSource([event('a', 'click')], undefined, false)).toBe('');
	const page = (name: string) => ({
		resumeModuleUrl: '/resume.js',
		renderSsr: () => ({
			html: '<input>',
			state: { version: 1, cells: [], computed: [] },
			view: {
				version: 1,
				locators: [{ hostNodeId: 'a', strategy: 'dom-order', index: 0, tagName: 'input' }],
				events: [event('a', name, true)],
				domUpdates: [],
				behaviors: [],
				elementHandles: [],
				asyncBoundaries: [],
			},
		}),
	});
	const served = (name: string, arrives?: true) => renderToString(page(name) as never, { arrives });
	expect(await served('keydown')).not.toContain('back_forward');
	expect(await served('input')).toContain('back_forward');
	expect(await served('input', true)).not.toContain('back_forward');
});

class FakeEvent {
	constructor(readonly type: string) {}
}
class FakeInputEvent extends FakeEvent {}
type Shown = { readonly value?: string; readonly checked?: boolean };

// One field of a page gone back to: how it was served, what it shows now and what the page itself wrote to it.
function goBack(field: { type: string; served: Shown; now: Shown; written?: Record<string, unknown>; putBack?: true }) {
	const heard: string[] = [];
	const empty = { value: '', checked: false };
	const live = {
		type: field.type,
		...empty,
		...field.served,
		...field.now,
		__mW: field.written && new Map(Object.entries(field.written)),
		cloneNode: () => ({ ...empty, ...field.served }),
		closest: () => field.putBack ?? null,
		dispatchEvent: (event: FakeEvent) => heard.push(`${event.type}${event instanceof FakeInputEvent ? ' typed' : ''}`),
	};
	const shown: Array<() => void> = [];
	const page = {
		performance: { getEntriesByType: () => [{ type: 'back_forward' }] },
		document: {
			currentScript: { closest: () => ({ querySelectorAll: () => [live] }) },
			// As in a form with a field named `reset`.
			createElement: () => ({ appendChild: (child: object) => child, reset: {} }),
		},
		addEventListener: (type: string, run: () => void) => type === 'pageshow' && shown.push(run),
		HTMLFormElement: class {
			reset() {}
		},
		Event: FakeEvent,
		InputEvent: FakeInputEvent,
	};
	new Function(...Object.keys(page), `(${authoredRefilledFieldsSource()})('m:back')`)(...Object.values(page));
	for (const run of shown) run();
	return { heard, value: live.value, checked: live.checked };
}

test('typed text is handed on as typing, a choice as a choice', () => {
	expect(goBack({ type: 'text', served: {}, now: { value: 'joe' } }).heard).toEqual(['input typed', 'change']);
	expect(goBack({ type: 'checkbox', served: {}, now: { checked: true } }).heard).toEqual(['input', 'change']);
	expect(goBack({ type: 'text', served: { value: 'a' }, now: { value: 'a' } }).heard).toEqual([]);
});

test('what the page wrote is no edit, a tick beside a written value is one', () => {
	expect(goBack({ type: 'number', served: { value: '1' }, now: { value: '20' }, written: { value: 20 } }).heard).toEqual([]);
	expect(goBack({ type: 'checkbox', served: {}, now: { checked: true }, written: { checked: true } }).heard).toEqual([]);
	const box = { type: 'checkbox', served: { value: 'a' }, now: { value: 'b', checked: true }, written: { value: 'b' } };
	expect(goBack(box).heard).toEqual(['input', 'change']);
	expect(goBack({ ...box, putBack: true })).toEqual({ heard: [], value: 'b', checked: false });
});

test('the file pages swapped in share does not hold the script, which only a whole document serves', () => {
	const sources = { event: '', syncPolicy: '', graphSyncPolicyOwner: '', fieldCapture: 'capture', refilledFields: 'refill' };
	expect(heldScriptTexts(sources as never)).toEqual(['capture']);
});
