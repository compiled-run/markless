import {
	constantSyncPolicyCode,
	isInPlaceSubmitPolicy,
	PROTOCOL_EVENT_HOST_DELEGATED_REF,
	type ProtocolEventHostEntry,
	type ProtocolSyncPolicy,
	type ProtocolSyncPolicyBranch,
	type ProtocolSyncPolicyCondition,
} from '@markless/serializer/protocol';

// A press walk before the runtime stops at the innermost host, so that host's served policy also says what the hosts around it do.

type Parents = ReadonlyArray<{ readonly parent: number }>;
type HostMarks = ReadonlyMap<number, ReadonlyArray<ProtocolEventHostEntry>>;

const branchesOf = (policy: ProtocolSyncPolicy) =>
	'branches' in policy ? policy.branches : [policy];
const always = (branch: ProtocolSyncPolicyBranch) =>
	branch.when.type === 'constant-truthy' && !!branch.when.value;

// The browser lets these be cancelled but sends them to their own element only, so no host around it has a say.
const OWN_ELEMENT_ONLY: ReadonlySet<string> = new Set(['beforetoggle', 'cancel', 'invalid']);

/** The nearest host around `index` whose entry for `eventName` the walk stops at. */
export function enclosingHost(
	elements: Parents,
	marks: HostMarks,
	index: number,
	eventName: string,
): { readonly index: number; readonly entry: ProtocolEventHostEntry } | undefined {
	if (OWN_ELEMENT_ONLY.has(eventName)) return undefined;
	for (let at = elements[index]?.parent ?? -1; at >= 0; at = elements[at]!.parent) {
		const entry = marks
			.get(at)
			?.find(
				(candidate) =>
					candidate.name === eventName &&
					(candidate.ref !== undefined || candidate.policy !== undefined),
			);
		// The running page's walk also ends at a host another system owns.
		if (entry)
			return entry.ref === PROTOCOL_EVENT_HOST_DELEGATED_REF
				? undefined
				: { index: at, entry };
	}
	return undefined;
}

/** What `inner` then `outer` do to one event: `outer` counts only where `inner` let the event through. */
export function throughPolicies(
	inner: ProtocolSyncPolicy | undefined,
	outer: ProtocolSyncPolicy | undefined,
): ProtocolSyncPolicy | undefined {
	if (!outer || isInPlaceSubmitPolicy(outer)) return inner;
	if (!inner) return outer;
	if (isInPlaceSubmitPolicy(inner)) return inner;
	const own = branchesOf(inner);
	const stops = own.filter((branch) => branch.actions.includes('stopPropagation'));
	if (stops.some(always)) return inner;
	const passes = stops.map((branch): ProtocolSyncPolicyCondition => ({
		type: 'not',
		condition: branch.when,
	}));
	const branches = [
		...own,
		...branchesOf(outer).map((branch): ProtocolSyncPolicyBranch =>
			passes.length
				? { ...branch, when: { type: 'and', conditions: [...passes, branch.when] } }
				: branch,
		),
	];
	// An action that happens anyway needs no condition beside it, so a plain preventDefault stays the short code.
	const certain = new Set(branches.filter(always).flatMap((branch) => branch.actions));
	const kept = branches.flatMap((branch) => {
		const actions = always(branch)
			? branch.actions
			: branch.actions.filter((action) => !certain.has(action));
		return actions.length ? [{ ...branch, actions }] : [];
	});
	const policy = { branches: kept };
	const same = constantSyncPolicyCode(inner);
	return same && same === constantSyncPolicyCode(policy) ? inner : policy;
}
