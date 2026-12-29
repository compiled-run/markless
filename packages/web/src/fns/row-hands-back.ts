import type { ResumeDomElement } from '../resume-types.ts';
import { protocolInstancePath, PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS } from '../../../serializer/src/protocol/constants.ts';
import { marklessHandsBack } from './hands-back.ts';
import { marklessWatchedGraph, type WritingGraph } from './number-field.ts';
import type { HandedRowRoot, RowHandsBack } from './row-component-mint.ts';
import { marklessRowRoot } from './row-locals.ts';

type HandedRow = {
	readonly itemName: string;
	readonly instance: string;
	readonly props: ReadonlyArray<string>;
	readonly copies: ReadonlyArray<ReadonlyArray<string>>;
};
type Field = ResumeDomElement & { value?: unknown; checked?: unknown };
type RowContext = { readonly graph?: object; readonly element?: unknown; readonly event?: unknown };

/**
 * `marklessHandsBack` for a component in a list row. Its props are drawn from the row's item, which comes out the same when
 * the callback refuses a change, so the row is asked to write what those props fill once more. The rest of its state stays.
 */
export function marklessRowHandsBack<Context extends RowContext>(
	context: Context,
	states: ReadonlyArray<string>,
	computeds: ReadonlyArray<ReadonlyArray<string>>,
	handed: HandedRow,
): Context {
	const from = context.element ?? (context.event as Event | undefined)?.target;
	const row = from && (marklessRowRoot(from as ResumeDomElement, handed.itemName) as HandedRowRoot | undefined);
	if (!row || !context.graph) return marklessHandsBack(context, states, computeds);
	let running = true;
	queueMicrotask(() => (running = false));
	const graph = marklessWatchedGraph(context.graph as WritingGraph, (write, { graphNodeId }) => {
		if (running && states.includes(graphNodeId)) row.__marklessHandsBack = (...drawn) => handedWrites(handed, ...drawn);
		return write();
	});
	return marklessHandsBack({ ...context, graph }, states, computeds);
}

const handedWrites = (handed: HandedRow, ...[graph, { rowSegment, rendered }, drawn, live]: Parameters<RowHandsBack>): void => {
	const inside = rowSegment + handed.instance;
	const { cells, computed } = rendered.state;
	for (const cell of cells)
		for (const [graphNodeId = '', ...path] of handed.copies) {
			const id = cell.graphNodeId;
			if (!id.startsWith(inside) || id.slice(protocolInstancePath(id).length) !== graphNodeId || graph.read(id, []) === undefined) continue;
			const value = path.reduce<unknown>((held, name) => Object(held)[name], (cell as { readonly directValue?: unknown }).directValue);
			if (!Object.is(graph.read(id, path), value)) graph.write({ graphNodeId: id, path, value });
		}
	// A field that shows such a prop itself holds what was typed, and nothing it reads has changed.
	const shows = (graphNodeId: string, path: ReadonlyArray<string>): boolean =>
		graphNodeId === inside + PROPS
			? path[0] === undefined || handed.props.includes(path[0])
			: !!computed.find((node) => node.graphNodeId === graphNodeId)?.dependencies?.some((read) => shows(read.graphNodeId, read.path));
	const [next, shown] = [drawn, live] as [Field[], Field[]];
	const places = new Map(rendered.view.locators.map(({ hostNodeId, index }) => [hostNodeId, index]));
	for (const { hostNodeId, graphNodeId, path, target } of rendered.view.domUpdates) {
		if (target?.kind !== 'property' || (target.name !== 'value' && target.name !== 'checked') || !shows(graphNodeId, path)) continue;
		const at = places.get(hostNodeId) ?? -1,
			field = shown[at],
			value = next[at]?.[target.name];
		if (field && field.tagName === next[at]?.tagName && field[target.name] !== value) field[target.name] = value;
	}
};
