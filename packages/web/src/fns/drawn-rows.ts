import type { RuntimeGraph } from '@markless/runtime';
import { itemCopy, movedSincePaint } from '../resume-keyed-repeats.ts';
import type { ResumeArmRecordSet, ResumeKeyedRepeatRecord } from '../resume-types.ts';

type Graph = Pick<RuntimeGraph, 'read'>;
type Owned = ReadonlyArray<{ readonly graphNodeId: string }>;
type Drawn = NonNullable<ResumeKeyedRepeatRecord['drawn']>;
/** What one list's rows show, in the order its slots read it, since its ids are spelled for the page only later. */
type Note = { readonly shown: ReadonlyArray<unknown>; readonly items?: ReadonlyArray<unknown> | undefined };

const notes = new WeakMap<Drawn, Note>();

/** Notes on each list an `@if` or `@switch` arm drew what its rows show, so a write made before they are wired reaches them. */
export function marklessNoteDrawnRows<
	T extends { readonly armRecords?: ResumeArmRecordSet; readonly cells?: Owned; readonly computed?: Owned },
>(rendered: T, graph: Graph): T {
	const { armRecords, cells = [], computed = [] } = rendered;
	if (!armRecords?.keyedRepeats) return rendered;
	// The arm's own values are absent or stale until it registers.
	const owned = new Set([...cells, ...computed].map((each) => each.graphNodeId));
	const drawn = paintedAsDrawn();
	const keyedRepeats = armRecords.keyedRepeats.map((repeat) => {
		const { collectionGraphNodeId: node, collectionPath, enclosingRow } = repeat;
		const items = node && !enclosingRow && !owned.has(node) && graph.read(node, collectionPath);
		const own: Drawn = (...input) => drawn(...input);
		notes.set(own, { shown: shownBy(repeat, graph), items: Array.isArray(items) ? items : undefined });
		return { ...repeat, drawn: own };
	});
	return { ...rendered, armRecords: { ...armRecords, keyedRepeats } };
}

function shownBy(repeat: ResumeKeyedRepeatRecord, graph: Graph): ReadonlyArray<unknown> {
	const shown: unknown[] = [];
	const read: Graph['read'] = (graphNodeId, path) => {
		let value: unknown;
		try {
			value = itemCopy(graph.read(graphNodeId, path));
		} catch {}
		shown.push(value);
		return value;
	};
	movedSincePaint({ read }, [repeat]);
	return shown;
}

/** Answers once: rows wired again later stand as the page then shows them. */
function paintedAsDrawn(): Drawn {
	let taken = false;
	return (graph, records) => {
		if (taken) return;
		taken = true;
		const noted = records.flatMap((record) => {
			const note = record.drawn && notes.get(record.drawn);
			return note ? [{ record, note }] : [];
		});
		const shown = noted.flatMap(({ note }) => note.shown);
		// The first read of each slot answers what the rows show, every later one what the page holds.
		const read: Graph['read'] = (...at) => (shown.length ? shown.shift() : graph.read(...at));
		return {
			moved: movedSincePaint({ read }, noted.map(({ record }) => record)),
			collections: new Map(noted.flatMap(({ record, note }) => (note.items ? [[record.id, note.items] as const] : []))),
		};
	};
}
