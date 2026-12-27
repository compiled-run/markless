import type { PrerenderDataDefinition } from '../prerender/evaluator.ts';
import { marklessElementBoundKey, widgetInstanceTokenOf } from './element-handle-roster.ts';
import { edgeChildProps, readPath } from './shared-seed.ts';

/**
 * Files the ids an author gave a widget's elements, ahead of the plain `true` its
 * roster files, so a part that names an element writes that id whichever is drawn
 * first. The build puts this on a component that gives such an id, and nowhere else.
 */
export const marklessFileOwnIds: NonNullable<PrerenderDataDefinition['fileOwnIds']> = (
	context,
	edges,
	read,
	seeds,
) => {
	for (const edge of edges)
		for (const [handle, from] of edge.ownIds ?? []) {
			const id =
				typeof from === 'string'
					? from
					: readPath(edgeChildProps(context, context.surface, edge, read), from);
			const key = marklessElementBoundKey(widgetInstanceTokenOf(seeds, handle), handle);
			if (id && !seeds.has(key)) seeds.set(key, id);
		}
};
