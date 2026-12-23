import { describe, expect, test } from 'vitest';
import { blockComments, servedBetween, servedNodes } from '../src/resume-anchor-census.ts';
import type { ResumeDomComment, ResumeDomNode } from '../src/resume-types.ts';

const comment = (data?: string) => ({ nodeType: 8, data }) as ResumeDomComment;

describe('a block comment is found', () => {
	const block = (id: string, index: number) => ({ id, startAnchor: { index } });
	const page = (...names: string[]) => {
		const childNodes = names.map((name) => comment(name));
		return { root: { nodeType: 1, childNodes } as unknown as ResumeDomNode, childNodes };
	};
	const branch = (id: string) => [`markless:branch:${id}`, `/markless:branch:${id}`];

	test('at its served place', () => {
		const { root, childNodes } = page(...branch('b'), ...branch('c'));
		const at = blockComments(root, 'branch', [block('b', 0), block('c', 2)]);
		expect([at('b', 0), at('b', 1, true), at('c', 2), at('c', 3, true)]).toEqual(childNodes);
	});

	test('by an island block, whose comments leave out the island, though another island has the same', () => {
		const blocks = [block('m1:b', 0), block('m2:b', 2)];
		const served = page(...branch('b'), ...branch('b'));
		const added = page('outside', ...branch('b'), 'outside', ...branch('b'));
		for (const [{ root }, first, second] of [
			[served, served.childNodes[0], served.childNodes[2]],
			[added, added.childNodes[1], added.childNodes[4]],
		] as const) {
			const at = blockComments(root, 'branch', blocks);
			expect(at('m1:b', 0)).toBe(first);
			expect(at('m2:b', 2)).toBe(second);
		}
	});

	test('nowhere when two could be it, or none is', () => {
		const { root } = page(...branch('b'), ...branch('b'), ...branch('c'));
		const at = blockComments(root, 'branch', [block('m1:b', 2), block('m2:b', 4), block('c', 0), block('d', 6)]);
		expect(at('m1:b', 2)).toBeUndefined();
		expect(at('d', 6)).toBeUndefined();
		expect(at('c', 0)?.data).toBe('markless:branch:c');
	});
});

test('a repaired parent answers its served nodes, an untouched one its own', () => {
	const [open, served, added, close] = [comment('o'), comment('s'), comment('a'), comment('c')];
	const untouched = { childNodes: [open, served, close] };
	const repaired = { childNodes: [open, added, served, close], __marklessNodes: () => [open, served, close] };
	expect(servedNodes(untouched)).toBe(untouched.childNodes);
	expect(servedNodes(repaired)).toEqual([open, served, close]);
	expect(servedBetween({ parentNode: untouched }, close)).toBeUndefined();
	const [start, end] = [Object.assign(open, { parentNode: repaired }), close];
	expect(servedBetween(start, end)).toEqual([served]);
});
