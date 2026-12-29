import type {
	ProtocolSyncPolicy,
	ProtocolSyncPolicyBranch,
	ProtocolSyncPolicyCondition,
} from '../protocol.ts';

/**
 * The attribute the server writes on each served element that hosts an event
 * record. The inline boot reads it from the event target up, so it finds a
 * press's handler and sync policy without parsing a payload or knowing the
 * element's position. Grammar: entries joined by `;`, each
 * `name[:ref][!policy]`, where `ref` is the record's index in its region's event
 * list (or `-` for an event an external delegate owns) and `policy` is `p`, `s`,
 * `ps`, `f` (prevent a POST the runtime sends in place), `g` (prevent a GET the runtime follows as a link), `fg`
 * (both), an index into the container's sync-policy table, or, on a row a
 * streamed arm brought, `a…` naming a policy in that arm's `rowPolicies`.
 */
export const PROTOCOL_EVENT_HOST_ATTRIBUTE = 'm:on';
/** The inert script holding each distinct conditional sync policy of a container once. */
export const PROTOCOL_SYNC_POLICY_TABLE_TYPE = 'markless/policy';

export const PROTOCOL_EVENT_HOST_ENTRY_SEPARATOR = ';';
export const PROTOCOL_EVENT_HOST_REF_SEPARATOR = ':';
export const PROTOCOL_EVENT_HOST_POLICY_SEPARATOR = '!';
export const PROTOCOL_EVENT_HOST_DELEGATED_REF = '-';

export type ProtocolConstantSyncPolicyCode = 'p' | 's' | 'ps' | 'f' | 'g' | 'fg';

const CONSTANT_CODES: ReadonlySet<string> = new Set<ProtocolConstantSyncPolicyCode>([
	'p',
	's',
	'ps',
	'f',
	'g',
	'fg',
]);

/** A key of a streamed arm's `rowPolicies`, spelled so that the shell's own boot finds nothing under it. */
export type ProtocolArmRowPolicyKey = `a${string}`;

export type ProtocolEventHostEntry = {
	readonly name: string;
	readonly ref?: number | typeof PROTOCOL_EVENT_HOST_DELEGATED_REF;
	readonly policy?: ProtocolConstantSyncPolicyCode | ProtocolArmRowPolicyKey | number;
};

export function formatEventHostEntries(entries: ReadonlyArray<ProtocolEventHostEntry>): string {
	return entries
		.map(
			(entry) =>
				entry.name +
				(entry.ref === undefined ? '' : PROTOCOL_EVENT_HOST_REF_SEPARATOR + entry.ref) +
				(entry.policy === undefined ? '' : PROTOCOL_EVENT_HOST_POLICY_SEPARATOR + entry.policy),
		)
		.join(PROTOCOL_EVENT_HOST_ENTRY_SEPARATOR);
}

export function parseEventHostEntries(value: string): ProtocolEventHostEntry[] {
	return value
		.split(PROTOCOL_EVENT_HOST_ENTRY_SEPARATOR)
		.filter(Boolean)
		.map((text) => {
			const [head = '', policy] = text.split(PROTOCOL_EVENT_HOST_POLICY_SEPARATOR);
			const [name = '', ref] = head.split(PROTOCOL_EVENT_HOST_REF_SEPARATOR);
			return {
				name,
				...(ref === undefined
					? {}
					: { ref: ref === PROTOCOL_EVENT_HOST_DELEGATED_REF ? ref : Number(ref) }),
				...(policy === undefined
					? {}
					: {
							policy: CONSTANT_CODES.has(policy) || policy.startsWith('a')
								? (policy as ProtocolConstantSyncPolicyCode | ProtocolArmRowPolicyKey)
								: Number(policy),
						}),
			};
		});
}

/**
 * The inline spelling of a policy that acts on every event, or undefined when the
 * policy reads the event or the graph and so needs the table.
 */
export function constantSyncPolicyCode(
	policy: ProtocolSyncPolicy,
): ProtocolConstantSyncPolicyCode | undefined {
	const branches = 'branches' in policy ? policy.branches : [policy];
	if (isInPlaceSubmitPolicy(policy)) {
		const methods = policy.when.methods ?? ['post'];
		return `${methods.includes('post') ? 'f' : ''}${methods.includes('get') ? 'g' : ''}` as ProtocolConstantSyncPolicyCode;
	}
	let prevent = false;
	let stop = false;
	for (const branch of branches) {
		if (branch.when.type !== 'constant-truthy') return undefined;
		if (!branch.when.value) continue;
		prevent ||= branch.actions.includes('preventDefault');
		stop ||= branch.actions.includes('stopPropagation');
	}
	if (prevent && stop) return 'ps';
	if (prevent) return 'p';
	if (stop) return 's';
	return undefined;
}

/** Whether a policy can never act, so its host needs no policy entry at all. */
export function syncPolicyNeverActs(policy: ProtocolSyncPolicy): boolean {
	const branches = 'branches' in policy ? policy.branches : [policy];
	return branches.every(
		(branch) =>
			branch.actions.length === 0 ||
			(branch.when.type === 'constant-truthy' && !branch.when.value),
	);
}

/** The policy the analyzer gives a form the runtime sends in place: prevent the browser's submit when it would be a same-origin POST here. */
export const IN_PLACE_SUBMIT_POLICY = {
	when: { type: 'submits-in-place' },
	actions: ['preventDefault'],
} as const satisfies ProtocolSyncPolicy;

/** The policy of a form a GET submit may leave and no POST is sent in place from: only a same-origin GET is prevented, and followed as a link. */
export const IN_PLACE_GET_POLICY = {
	when: { type: 'submits-in-place', methods: ['get'] },
	actions: ['preventDefault'],
} as const satisfies ProtocolSyncPolicy;

/** The policy of a form the runtime sends in place that may also be submitted as a GET, which it follows as a link. */
export const IN_PLACE_POST_OR_GET_POLICY = {
	when: { type: 'submits-in-place', methods: ['post', 'get'] },
	actions: ['preventDefault'],
} as const satisfies ProtocolSyncPolicy;

export function isInPlaceSubmitPolicy(
	policy: ProtocolSyncPolicy,
): policy is ProtocolSyncPolicyBranch & {
	readonly when: Extract<ProtocolSyncPolicyCondition, { readonly type: 'submits-in-place' }>;
} {
	return (
		!('branches' in policy) &&
		policy.when.type === 'submits-in-place' &&
		policy.actions.length === 1 &&
		policy.actions[0] === 'preventDefault'
	);
}
