import type { ResumeDomElement } from '../resume-types.ts';
import { handedRows, type HandedRow } from './handed-rows.ts';
import { marklessHandsBack } from './hands-back.ts';
import { marklessWatchedGraph, type WritingGraph } from './number-field.ts';

type RowContext = { readonly graph?: object; readonly element?: unknown; readonly event?: unknown };

/**
 * `marklessHandsBack` for a component in a list row. Its props are drawn from the row's item, which comes out the same when
 * the callback refuses a change, so the page's list (row-handed-mint.ts) is asked to hand them to the component once more.
 */
export function marklessRowHandsBack<Context extends RowContext>(
	context: Context,
	states: ReadonlyArray<string>,
	computeds: ReadonlyArray<ReadonlyArray<string>>,
	handed: HandedRow,
): Context {
	const field = (context.element ?? (context.event as Event | undefined)?.target) as (ResumeDomElement & { readonly value?: unknown; readonly checked?: unknown }) | undefined;
	if (!field || !context.graph) return marklessHandsBack(context, states, computeds);
	let running = true;
	queueMicrotask(() => (running = false));
	const graph = marklessWatchedGraph(context.graph as WritingGraph, (write, { graphNodeId }) => {
		if (!running || !states.includes(graphNodeId)) return write();
		handedRows.set(field, { ...handed, typed: { value: field.value, checked: field.checked } });
		return write();
	});
	return marklessHandsBack({ ...context, graph }, states, computeds);
}
