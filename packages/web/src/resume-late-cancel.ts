import { marklessElementAt } from './resume-anchor-census.ts';
import { nodesBetweenAnchors, readBranchArm, wiredBranchArm } from './resume-branches.ts';
import { containsElement } from './resume-locators.ts';
import type {
	LateCancel,
	ResumeArmRegistration,
	ResumeBranchRecord,
	ResumeDomElement,
	ResumeEventRecord,
	ResumeKeyedRepeatRecord,
	ResumeRuntimeInput,
} from './resume-types.ts';

type Addressed = Pick<ResumeEventRecord, 'eventName' | 'syncPolicy'> & {
	readonly hostPath: ReadonlyArray<number>;
	readonly arm?: unknown;
};

function addressedCancel(
	from: unknown,
	events: ReadonlyArray<Addressed>,
	target: ResumeDomElement,
	eventName: string,
): ReturnType<LateCancel> {
	return events.find((event) => {
		// A row's own @if spells its addresses from inside that arm.
		if (!event.syncPolicy || event.arm || event.eventName !== eventName) return false;
		const host = marklessElementAt(from, event.hostPath);
		return !!host && containsElement(host, target);
	})?.syncPolicy;
}

/** The cancel a row's record declares for this press, before the row is wired. */
export function rowCancel(
	parent: ResumeDomElement | undefined,
	repeat: ResumeKeyedRepeatRecord | undefined,
	target: ResumeDomElement,
	eventName: string,
): ReturnType<LateCancel> {
	let row: ResumeDomElement | null | undefined = parent && target;
	while (row && row.parentElement !== parent) row = row.parentElement;
	return row && repeat ? addressedCancel(row, repeat.rowEvents, target, eventName) : undefined;
}

/** The same for the arm a branch shows and the lists in it. */
export function branchCancel(
	branch: ResumeBranchRecord,
	arm: number,
	lists: ReadonlyArray<ResumeKeyedRepeatRecord>,
	target: ResumeDomElement,
	eventName: string,
): ReturnType<LateCancel> {
	const shown = branch.armRecords?.[arm];
	if (!shown) return;
	const content = { childNodes: nodesBetweenAnchors(branch.startAnchor, branch.endAnchor) };
	const own = addressedCancel(content, shown.events, target, eventName);
	if (own) return own;
	for (const { repeatId, parentHostPath } of shown.repeatParents ?? []) {
		const policy = rowCancel(
			marklessElementAt(content, parentHostPath),
			lists.find((repeat) => repeat.id === repeatId),
			target,
			eventName,
		);
		if (policy) return policy;
	}
}

export { wiredBranchArm };

/** Lands flipped arms, which are pressable before their handlers and lists are wired; a press inside waits. */
export async function landHeldFlips(
	input: Pick<ResumeRuntimeInput, 'root' | 'graph' | 'view'>,
	elementsByHostId: ReadonlyMap<string, ResumeDomElement>,
	flipped: ReadonlyArray<ResumeBranchRecord>,
	land: () => Promise<void>,
): Promise<void> {
	const root = input.root as ResumeDomElement & { __marklessArmRegistering?: Set<ResumeArmRegistration> };
	const registering = (root.__marklessArmRegistering ??= new Set());
	const lists = input.view.keyedRepeats ?? [];
	const landed = land();
	const entry: ResumeArmRegistration = {
		settled: landed.then(
			() => true,
			() => false,
		),
		holds: (node) =>
			flipped.some((branch) =>
				nodesBetweenAnchors(branch.startAnchor, branch.endAnchor).some(
					(own) => own.nodeType === 1 && containsElement(own as ResumeDomElement, node as ResumeDomElement),
				),
			),
		cancelAt(target, eventName) {
			for (const branch of flipped) {
				const policy = branchCancel(branch, readBranchArm(input.graph, branch), lists, target, eventName);
				if (policy) return policy;
			}
			for (const repeat of lists) {
				const policy = rowCancel(elementsByHostId.get(repeat.parentHostNodeId), repeat, target, eventName);
				if (policy) return policy;
			}
		},
	};
	registering.add(entry);
	try {
		await landed;
	} finally {
		registering.delete(entry);
	}
}
