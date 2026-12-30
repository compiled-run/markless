import { marklessElementAt } from './resume-anchor-census.ts';
import { armHostId, type BranchWiring } from './resume-branches.ts';
import type { ArmCommitUpdate } from './resume-commit-arm.ts';
import { drawnRows } from './resume-drawn-rows.ts';
import type { PaintSnapshot, ResumeBranchRecord, ResumeDomNode, ResumeKeyedRepeatRecord } from './resume-types.ts';

type ArmLists = NonNullable<NonNullable<ResumeBranchRecord['armRecords']>[number]['repeatParents']>;

/** What a flip draws its arm's lists from, taken before the arm lands. */
export const drawnLists = (
	input: BranchWiring,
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
	input: BranchWiring,
	branch: ResumeBranchRecord & {
		readonly armLists?: ReadonlyArray<ResumeKeyedRepeatRecord>;
		readonly armComputed?: ArmCommitUpdate['computed'];
	},
	armIndex: number,
	lists: ArmLists,
	armNodes: ReadonlyArray<ResumeDomNode>,
	committed: ReadonlyArray<{ readonly id: string }> = [],
	/** What the rows were drawn from: a write that lands before this wiring applies over them. */
	drawn?: PaintSnapshot,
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
	await (await input.armRegistrationDeps({ events: [], behaviors: [] })).registerKeyedRepeats!(records, drawn, undefined, branch.armComputed);
}
