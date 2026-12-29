import { expect, test } from 'vitest';
import { createInlineRefilledFieldsSource } from '../src/inline/refilled-fields.ts';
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
