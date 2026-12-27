import type { RuntimeGraph } from '@markless/runtime';
import { rowSlotReads, textOf } from '../resume-keyed-repeats.ts';
import type { PaintSnapshot, ResumeArmRecordSet, ResumeKeyedRepeatRecord, SlotRead } from '../resume-types.ts';

type Graph = Pick<RuntimeGraph, 'read'>;
type Owned = ReadonlyArray<{ readonly graphNodeId: string }>;

function readText(graph: Graph, { graphNodeId, path }: SlotRead) {
	try {
		return textOf(graph.read(graphNodeId, path));
	} catch {}
}

/** Notes on each list an `@if` or `@switch` arm drew what its rows show, so a write made before they are wired reaches them. */
export function marklessNoteDrawnRows<
	T extends { readonly armRecords?: ResumeArmRecordSet; readonly cells?: Owned; readonly computed?: Owned },
>(rendered: T, graph: Graph): T {
	const { armRecords, cells = [], computed = [] } = rendered;
	if (!armRecords?.keyedRepeats) return rendered;
	// The arm's own values are absent or stale until it registers.
	const owned = new Set([...cells, ...computed].map((each) => each.graphNodeId));
	const keyedRepeats = armRecords.keyedRepeats.map((repeat) => {
		const { collectionGraphNodeId: node, collectionPath, enclosingRow } = repeat;
		const items = node && !enclosingRow && !owned.has(node) && graph.read(node, collectionPath);
		return {
			...repeat,
			drawn: {
				slots: rowSlotReads(repeat).map((read) => readText(graph, read)),
				items: Array.isArray(items) ? items : undefined,
				painted: paintedAsDrawn,
			},
		};
	});
	return { ...rendered, armRecords: { ...armRecords, keyedRepeats } };
}

/** The state `records` were drawn from. Taken once: rows wired again later stand as the page then shows them. */
export function paintedAsDrawn(graph: Graph, records: ReadonlyArray<ResumeKeyedRepeatRecord>): PaintSnapshot {
	const slots = new Map<string, unknown>();
	const collections = new Map<string, ReadonlyArray<unknown>>();
	for (const record of records) {
		const { drawn } = record;
		if (!drawn) continue;
		if (drawn.items) collections.set(record.id, drawn.items);
		rowSlotReads(record).forEach((read, at) => slots.set(JSON.stringify(read), drawn.slots[at]));
		delete record.drawn;
	}
	return {
		moved: (read) => slots.has(JSON.stringify(read)) && slots.get(JSON.stringify(read)) !== readText(graph, read),
		collections,
	};
}
