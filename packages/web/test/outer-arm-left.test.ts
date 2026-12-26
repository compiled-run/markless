import { expect, test } from 'vitest';
import type { RuntimeGraph } from '@markless/runtime';
import { marklessPlacedBranchArm } from '../src/fns/placed-branch.ts';
import { outerArmLeft } from '../src/prerender/evaluator.ts';

// `branch-site:2` stands in the first arm of 1, which stands in a component's children in the first arm of 0.
const coordinate = { kind: 'comment-anchor', path: [0] };
const branch = (branchSiteId: string, armTemplateIds: ReadonlyArray<string | null>) => ({ kind: 'branch', branchSiteId, armTemplateIds, coordinate });
const chunk = (id: string, ...slots: ReadonlyArray<object>) => ({ id, slots });
const chunks = [
	chunk('root', branch('branch-site:0', ['a', 'b'])),
	chunk('a', { kind: 'child-component', componentEdgeId: 'component-edge:0', projectionChunkId: 'children', coordinate }),
	chunk('b'),
	chunk('children', branch('branch-site:1', ['c', null])),
	chunk('c', branch('branch-site:2', ['d', 'e'])),
	chunk('d'),
	chunk('e'),
] as never;
const drawn = (arms: Readonly<Record<string, number>>) =>
	Object.entries(arms).map(([id, arm]) => ({ kind: 'branch', id, arm })) as never;

test.each([
	['the @if right around it shows its other arm', { 'branch-site:0': 0, 'branch-site:1': 1 }, true],
	['an @if further out shows its other arm', { 'branch-site:0': 1 }, true],
	['every @if around it shows the arm it stands in', { 'branch-site:0': 0, 'branch-site:1': 0 }, false],
	['the render drew none of them', {}, false],
])('%s: nothing to draw is %s', (_, arms, left) => {
	expect(outerArmLeft(chunks, drawn(arms), 'branch-site:2', '')).toBe(left);
});

test('ids are read where the component stands on the page', () => {
	expect(outerArmLeft(chunks, drawn({ 'c1:branch-site:0': 1, 'branch-site:0': 0 }), 'branch-site:2', 'c1:')).toBe(true);
	expect(outerArmLeft(chunks, drawn({ 'branch-site:0': 1 }), 'branch-site:2', 'c1:')).toBe(false);
});

test('a branch with no @if around it, or one the page does not know, is never let go', () => {
	expect(outerArmLeft(chunks, drawn({ 'branch-site:1': 1 }), 'branch-site:0', '')).toBe(false);
	expect(outerArmLeft(chunks, drawn({ 'branch-site:0': 1 }), 'branch-site:9', '')).toBe(false);
});

test('a flip an outer @if took with it has no records to place', () => {
	const nothing = {};
	expect(marklessPlacedBranchArm(nothing, {} as RuntimeGraph, {})).toBe(nothing);
});
