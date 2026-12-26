import { expect, test } from 'vitest';
import { materializeElementHandles } from '../src/resume-locators.ts';
import type { ResumeDomElement, ResumeRowRoot, ResumeViewRecord } from '../src/resume-types.ts';

// An array handle bound in keyed rows holds the rows its list's runtime has on screen; until that list wires, the elements as served.

const element = (id: string): ResumeDomElement =>
	({ nodeType: 1, tagName: 'I', id, childNodes: [] }) as unknown as ResumeDomElement;

const repeat = {
	id: 'repeat:0',
	parentHostNodeId: 'h0',
	collectionGraphNodeId: 'state:tags',
	collectionPath: [],
	keyPath: [],
	itemName: 'tag',
	rowElementCount: 1,
	rowEvents: [],
	rowElementHandles: [{ hostPath: [], handleId: 'element:rows', name: 'rows', plural: true }],
} as unknown as NonNullable<ResumeViewRecord['keyedRepeats']>[number];

function handleOf(
	children: ReadonlyArray<ResumeDomElement>,
	onScreen?: () => ReadonlyArray<ResumeRowRoot>,
) {
	const parent = {
		nodeType: 1,
		tagName: 'SECTION',
		childNodes: children,
	} as unknown as ResumeDomElement;
	if (onScreen) parent.__marklessRepeatRows = new Map([[repeat.id, onScreen]]);
	const root = {
		nodeType: 1,
		tagName: 'MAIN',
		childNodes: [parent],
	} as unknown as ResumeDomElement;
	const ids = () =>
		(
			(materializeElementHandles(root, new Map([['h0', parent]]), [], [repeat]).get('rows') ??
				[]) as ResumeDomElement[]
		).map((member) => (member as unknown as { id: string }).id);
	return ids;
}

test('the handle holds exactly the rows the list has on screen, not the siblings beside them', () => {
	const [head, x, y, tail] = ['head', 'x', 'y', 'tail'].map(element);
	expect(handleOf([head!, x!, y!, tail!], () => [x!, y!])()).toEqual(['x', 'y']);
});

test('the handle follows the list as it changes', () => {
	const [x, y, z] = ['x', 'y', 'z'].map(element);
	let shown: ResumeDomElement[] = [x!, y!];
	const ids = handleOf([x!, y!, z!], () => shown);
	expect(ids()).toEqual(['x', 'y']);
	shown = [y!, z!];
	expect(ids()).toEqual(['y', 'z']);
});

test("before the list is wired the handle holds the parent's elements as served", () => {
	const [x, tail] = ['x', 'tail'].map(element);
	expect(handleOf([x!, tail!])()).toEqual(['x', 'tail']);
});

test('two copies of a widget each hold their own rows, and the id with no copy named holds both', () => {
	const handleId = 'shared:box.tsui#box/element:rows';
	const lists = ['c0:', 'c1:'].map((copy) => ({
		parent: { nodeType: 1, tagName: 'OL', childNodes: [element(copy)] } as unknown as ResumeDomElement,
		repeat: {
			...repeat,
			parentHostNodeId: copy,
			rowElementHandles: [{ hostPath: [], handleId: copy + handleId, name: 'rows', plural: true }],
		},
	}));
	const root = {
		nodeType: 1,
		tagName: 'MAIN',
		childNodes: lists.map((list) => list.parent),
	} as unknown as ResumeDomElement;
	const handles = materializeElementHandles(
		root,
		new Map(lists.map((list) => [list.repeat.parentHostNodeId, list.parent])),
		[],
		lists.map((list) => list.repeat),
	);
	const ids = (id: string) =>
		((handles.get(id) ?? []) as ResumeDomElement[]).map((member) => (member as unknown as { id: string }).id);
	expect(['c0:', 'c1:'].map((copy) => ids(copy + handleId))).toEqual([['c0:'], ['c1:']]);
	expect(ids(handleId)).toEqual(['c0:', 'c1:']);
});

// A list with no row code takes leaving rows out of the page but keeps them in its map.
test('a row the list took out of the page is not in the handle', () => {
	const [x, gone] = ['x', 'gone'].map(element);
	expect(handleOf([x!], () => [x!, gone!])()).toEqual(['x']);
});
