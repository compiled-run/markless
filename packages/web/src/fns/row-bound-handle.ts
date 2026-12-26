import { marklessPageSpaceId, type MarklessWidgetRegistry } from './instance-scope.ts';
import {
	marklessRowBoundGraphNodeId,
	marklessRowBoundPath,
	type RowBoundRow,
} from './row-bound-path.ts';

/** The host path a bound row's own element() handles are filed under: the dispatching record's, less the rows inside the part. `/` says it is whole, so no scope above adds its own. */
export function marklessRowBoundHostScope(
	bound: RowBoundRow,
	graph: { readonly marklessRowHostPath?: string } | undefined,
): string | undefined {
	return bound.rowPieces && marklessRowBoundPath(bound, graph) !== bound.instancePath
		? '/' + graph!.marklessRowHostPath!.replace(/(r:[^:]*:)+$/, '')
		: undefined;
}

/** The id of a widget's element() handle, placed as `marklessRowBoundGraphNodeId` places the widget's nodes; a component's own handle keeps its id. */
export function marklessRowBoundHandleId(
	handleId: string,
	path: string,
	rowedPath: string,
	registry: MarklessWidgetRegistry,
): string {
	return marklessPageSpaceId(handleId)
		? marklessRowBoundGraphNodeId(handleId, path, rowedPath, registry)
		: handleId;
}
