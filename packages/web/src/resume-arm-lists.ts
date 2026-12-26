import { marklessElementAt } from './resume-anchor-census.ts';
import { armHostId } from './resume-branches.ts';
import { drawnRows } from './resume-drawn-rows.ts';
import type { PaintSnapshot, ResumeBranchRecord, ResumeDomNode, ResumeKeyedRepeatRecord } from './resume-types.ts';

type ArmLists = NonNullable<NonNullable<ResumeBranchRecord['armRecords']>[number]['repeatParents']>;

/** What a flip draws its arm's lists from, taken before the arm lands. */
export const drawnLists = (
	input: any,
	branch: { readonly armLists?: ReadonlyArray<ResumeKeyedRepeatRecord> },
	lists: ArmLists,
): Promise<PaintSnapshot | undefined> =>
	drawnRows(
		input.graph,
		[...(branch.armLists ?? []), ...(input.view.keyedRepeats ?? [])].filter(
			({ id, enclosingRow }: ResumeKeyedRepeatRecord) => enclosingRow || lists.some((list) => list.repeatId === id),
		),
	);

// The lists whose parent element a showing arm renders, each filed and wired under an arm-scoped id page wiring never looks up.
export async function wireArmLists(
	input: any,
	branch: ResumeBranchRecord & {
		readonly armLists?: ReadonlyArray<ResumeKeyedRepeatRecord>;
		readonly armComputed?: ReadonlyArray<{ readonly graphNodeId: string; readonly directValue?: unknown }>;
	},
	armIndex: number,
	lists: ArmLists,
	armNodes: ReadonlyArray<ResumeDomNode>,
	committed: ReadonlyArray<{ readonly id: string }> = [],
	drawn?: PaintSnapshot | true,
): Promise<void> {
	const records: ResumeKeyedRepeatRecord[] = [];
	for (const { repeatId, parentHostPath } of lists) {
		const record = [...(branch.armLists ?? []), ...(input.view.keyedRepeats ?? [])].find(
			(candidate: ResumeKeyedRepeatRecord) => candidate.id === repeatId,
		);
		const parent = record && marklessElementAt({ childNodes: armNodes }, parentHostPath);
		// Its own id: the arm's events may file the same element under the plain arm host id.
		const hostNodeId = `${armHostId(branch, armIndex, parentHostPath)}:list`;
		const shown = input.elementsByHostId.get(hostNodeId);
		// Already wired on this element or by the arm's own commit: a second wiring adds every new row twice.
		if (!parent || shown === parent || committed.some((each) => each.id === repeatId)) continue;
		// The arm's last showing wired it on an element this one replaced.
		if (shown) input.disposeHost(hostNodeId);
		input.fileHost(hostNodeId, parent);
		records.push({ ...record, parentHostNodeId: hostNodeId });
	}
	// The lists nested in their rows go with them; the page's own are found by the nested wiring.
	if (records.length) records.push(...(branch.armLists ?? []).filter((each) => each.enclosingRow));
	if (!records.length) return;
	// A write that lands before this wiring applies over rows adopted as drawn, not as it left them.
	const repeats = drawn === true && (await import('./resume-keyed-repeats-lazy.ts'));
	const collections = new Map<string, ReadonlyArray<unknown>>();
	for (const record of repeats ? records : []) {
		const items = record.collectionPath.reduce(
			(value: any, key) => value?.[key],
			branch.armComputed?.find((each) => each.graphNodeId === record.collectionGraphNodeId)?.directValue,
		);
		if (Array.isArray(items)) collections.set(record.id, items);
	}
	const painted = drawn !== true ? drawn : repeats && collections.size ? { moved: repeats.movedSincePaint(input.graph, input.view.keyedRepeats ?? []), collections } : undefined;
	await (await input.armRegistrationDeps({ events: [], behaviors: [] })).registerKeyedRepeats(records, painted, undefined, branch.armComputed);
}
