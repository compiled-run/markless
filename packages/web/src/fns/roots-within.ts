import type { PrerenderDataDefinition } from '../prerender/evaluator.ts';

/** The widgets around what a row draws. Two of one family can stand in the row itself, so its content asks from its own place. */
export const marklessRootsWithin: NonNullable<PrerenderDataDefinition['rootsWithin']> = function (
	this: PrerenderDataDefinition,
	{ enclosing, graph, repeat },
	rowPath,
	{ marklessEnclosingWidgetRoots, marklessGraphWidgetRegistry },
) {
	const writtenInto = this.rowSurroundings?.[repeat.rowComponent!.rowChunkId ?? '']?.[0];
	return writtenInto
		? new Map([...enclosing.roots, ...marklessEnclosingWidgetRoots(rowPath + writtenInto, marklessGraphWidgetRegistry(graph))])
		: undefined;
};
