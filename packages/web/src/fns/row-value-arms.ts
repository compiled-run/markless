import {
	marklessComposedGraphNodeId,
	marklessComposedInstancePath,
} from './composition.ts';
import { marklessSsrComposeView, type MarklessSsrComposedChild } from './ssr.ts';
import {
	PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS,
} from '../../../serializer/src/protocol/constants.ts';

/**
 * A row's values have no route up to the page: a kept row child's own prop cell
 * holds them and takes the new item, so what its @if blocks and lists read is read there.
 */
export function marklessSsrFollowRowValues<C extends MarklessSsrComposedChild>(
	children: ReadonlyArray<C>,
): ReadonlyArray<C> {
	return children.map((child) => {
		const instancePath = marklessComposedInstancePath(child);
		// A child that keeps nothing is built again with its row.
		const { cells, computed } = child.output?.state ?? {};
		if (!/(?:^|:)r:/.test(instancePath) || !(computed?.length || cells?.some(({ graphNodeId }) => !graphNodeId.endsWith(PROPS))))
			return child;
		const graphNodeId = marklessComposedGraphNodeId(PROPS, instancePath);
		return {
			...child,
			rowCellProps: child.graphProps?.map((prop) =>
				prop.kind === 'opaque' ? { name: prop.name, kind: 'graph-reference', graphNodeId, path: [prop.name] } : prop,
			),
		};
	});
}

const compose: typeof marklessSsrComposeView = (structure, view, children, ...rest) =>
	marklessSsrComposeView(structure, view, marklessSsrFollowRowValues(children), ...rest);

/** What a render-data definition carries for a component whose rows pass their values to a child. */
export const marklessRowValues = { compose, follow: marklessSsrFollowRowValues };
