import { expect, test } from 'vitest';
import { materializeArmRecords } from '../src/resume-arm-records.ts';
import type {
	ResumeArmRecordSet,
	ResumeDomComment,
	ResumeDomElement,
	ResumeDomNode,
} from '../src/resume-types.ts';

const el = (tagName: string, childNodes: ResumeDomNode[] = []) =>
	({ nodeType: 1, tagName, childNodes }) as ResumeDomElement;
const comment = (data: string) => ({ nodeType: 8, data }) as unknown as ResumeDomComment;

const records = (index: number, tagName: string): ResumeArmRecordSet =>
	({
		locators: [{ hostNodeId: 'h1', strategy: 'dom-order', index, tagName }],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		keyedRepeats: [],
		branches: [],
		asyncBoundaries: [],
	}) as unknown as ResumeArmRecordSet;

// The served arm: <section><p/><!--async--><p pending/><!--/async--><aside><button/></aside></section>.
// The nested boundary's settled rows replace the pending <p> before the page wakes.
for (const shape of [
	{ name: 'more elements', settled: () => [el('OL', [el('LI'), el('LI')])] },
	{ name: 'no elements', settled: () => [] },
]) {
	test(`an arm served in the shell finds its elements after a nested arm streamed in ${shape.name}`, () => {
		const target = el('BUTTON');
		const pending = el('P');
		const nested: ResumeDomNode[] = [
			comment('markless:async:b:1'),
			pending,
			comment('/markless:async:b:1'),
		];
		const section = el('SECTION', [el('P'), ...nested, el('ASIDE', [target])]);
		const anchor = comment('markless:async:b:0');
		const root = el('MAIN', [anchor, section, comment('/markless:async:b:0')]);
		root.__marklessCensus = [
			root,
			section,
			section.childNodes![0] as ResumeDomElement,
			pending,
			section.childNodes![4] as ResumeDomElement,
			target,
		];
		(section.childNodes as ResumeDomNode[]).splice(2, 1, ...shape.settled());

		const arm = materializeArmRecords({
			root,
			startAnchor: anchor,
			armRecords: records(4, 'button'),
		});

		expect(arm.elementsByHostId.get('h1')).toBe(target);
	});
}

test('an arm whose elements the pinned census never listed indexes the live page', () => {
	const target = el('BUTTON');
	const anchor = comment('markless:async:b:0');
	const root = el('MAIN', [anchor, el('DIV', [el('SPAN'), target])]);
	root.__marklessCensus = [root];

	const arm = materializeArmRecords({
		root,
		startAnchor: anchor,
		armRecords: records(2, 'button'),
	});

	expect(arm.elementsByHostId.get('h1')).toBe(target);
});
