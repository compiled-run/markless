import type { RuntimeGraph } from '@markless/runtime';
import type { PaintSnapshot, ResumeArmRecordSet, ResumeBranchUpdate, ResumeKeyedRepeatRecord } from './resume-types.ts';

/** A value the arm brings itself: absent or stale in the graph until the arm registers. */
type OwnValue = { readonly graphNodeId: string; readonly value?: unknown; readonly directValue?: unknown };
type DrawnUpdate = Pick<ResumeBranchUpdate, 'cells' | 'computed' | 'drawn'>;

/** What an arm's lists were drawn from, so a write landing while the arm registers is applied over these rows. */
export async function drawnRows(
	graph: Pick<RuntimeGraph, 'read'>,
	rows: ReadonlyArray<ResumeKeyedRepeatRecord>,
	update: DrawnUpdate = {},
): Promise<PaintSnapshot | undefined> {
	if (!rows.length) return;
	const own = new Map<string, unknown>(
		[...(update.cells ?? []), ...(update.computed ?? [])].map((each: OwnValue) => [each.graphNodeId, each.value ?? each.directValue]),
	);
	const collections = new Map<string, ReadonlyArray<unknown>>();
	// Before the first await.
	for (const { id, collectionGraphNodeId: node, collectionPath, enclosingRow } of rows) {
		if (!node || enclosingRow) continue;
		const items = update.drawn?.get(id) ?? (own.has(node) ? undefined : graph.read(node, collectionPath));
		if (Array.isArray(items)) collections.set(id, items);
	}
	const { movedSincePaint } = await import('./resume-keyed-repeats-lazy.ts');
	let isDrawn = true;
	const moved = movedSincePaint(
		{
			read: (node, path = []) =>
				isDrawn && own.has(node) ? path.reduce((value: any, key) => value?.[key], own.get(node)) : graph.read(node, path),
		},
		rows,
	);
	isDrawn = false;
	return { moved, collections };
}

/** The lists of an arm and of the @if arms it shows. */
export function armRows(records: ResumeArmRecordSet | undefined): ReadonlyArray<ResumeKeyedRepeatRecord> {
	return [
		...(records?.keyedRepeats ?? []),
		...(records?.branches ?? []).flatMap((branch) => armRows(branch.servedArmRecords)),
	];
}
