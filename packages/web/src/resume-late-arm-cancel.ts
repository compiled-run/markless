import { boundaryArmRecordSet, materializeArmRecords } from './resume-arm-records.ts';
import { commentsBetween, type ArmCommitUpdate, type ArmRegistrationDeps } from './resume-commit-arm.ts';
import { branchCancel, rowCancel, wiredBranchArm } from './resume-late-cancel.ts';
import { containsElement } from './resume-locators.ts';
import type { LateCancel, ResumeArmRange, ResumeBranchRecord } from './resume-types.ts';

/** Reads an arm's hosts as it lands, so a press finds the cancel of a row, a nested @if or a nested @try wired later. */
export function lateArmCancels(
	deps: Pick<ArmRegistrationDeps, 'root' | 'graph'>,
	range: ResumeArmRange,
	update: Pick<ArmCommitUpdate, 'armRecords' | 'elementsByHostId'>,
): LateCancel {
	const { armRecords } = update;
	const arm = materializeArmRecords({ root: deps.root, ...range, ...update });
	const branches = (arm.branches as ReadonlyArray<ResumeBranchRecord>).filter(
		(branch) =>
			(branch.takenArm !== undefined || branch.testReads?.length) && branch.startAnchor && 'nodeType' in branch.startAnchor,
	);
	const inside = branches.flatMap((branch) =>
		branch.servedArmRecords ? [lateArmCancels(deps, branch, { armRecords: branch.servedArmRecords })] : [],
	);
	if (armRecords.asyncBoundaries?.length) {
		const comments = commentsBetween(range.startAnchor, range.endAnchor);
		for (const nested of armRecords.asyncBoundaries) {
			const records = boundaryArmRecordSet(nested.armRecords);
			const startAnchor = comments[nested.startAnchor.index];
			const endAnchor = comments[nested.endAnchor.index];
			if (records && startAnchor && endAnchor)
				inside.push(lateArmCancels(deps, { id: nested.id, startAnchor, endAnchor }, { armRecords: records }));
		}
	}
	return (target, eventName) => {
		for (const event of arm.events) {
			const host = event.syncPolicy && event.eventName === eventName && arm.elementsByHostId.get(event.hostNodeId);
			if (host && containsElement(host, target)) return event.syncPolicy;
		}
		for (const repeat of arm.keyedRepeats) {
			const policy = rowCancel(arm.elementsByHostId.get(repeat.parentHostNodeId), repeat, target, eventName);
			if (policy) return policy;
		}
		for (const branch of branches) {
			const policy = branchCancel(branch, wiredBranchArm(deps.graph!, branch), arm.keyedRepeats, target, eventName);
			if (policy) return policy;
		}
		for (const cancel of inside) {
			const policy = cancel(target, eventName);
			if (policy) return policy;
		}
	};
}
