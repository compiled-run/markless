import { walk, type BinaryExpression, type CallExpression, type IfStatement, type Node } from '@markless/yuku/yuku';
import {
	childNodes,
	getIdentifierName,
	isFunctionNode,
	memberKey,
	walkNode,
	type FunctionNode,
} from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	uniqueBy,
} from '../../artifact-helpers/graph-paths.ts';
import type {
	SemanticGraphDiagnostic,
	SemanticSyncPolicy,
	SemanticSyncPolicyAction,
	SemanticSyncPolicyBranch,
	SemanticSyncPolicyCondition,
	SourceSpan,
} from '../../artifacts.ts';
import type { WalkState } from './types.ts';

// Lives here rather than beside the element walk because a browser-critical
// policy can also arrive as a callback PROP a part spreads onto its own
// element, and that edge is collected in collect-components.
export function unextractableSyncPolicyDiagnostic(
	attributeName: string,
	value: Node | undefined,
	handlers: ReadonlyArray<Node>,
	state: Pick<WalkState, 'filename' | 'source'>,
): SemanticGraphDiagnostic {
	const detached = firstDetachedSyncPolicyReference(...handlers);
	if (detached) {
		const source = state.source.slice(detached.start, detached.end).trim();
		return {
			code: 'MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
			severity: 'error',
			phase: 'sync-policy',
			title: 'Cannot extract synchronous event policy',
			passId: 'tsrx-semantic-graph',
			artifactKeys: ['semanticGraph'],
			message: `\`${source}\` detaches ${detached.action} from the event, so the compiler cannot prove when the default action is cancelled for ${attributeName}.`,
			why: 'preventDefault() and stopPropagation() must run before lazy handler symbols load; a detached reference hides which action runs and under what condition.',
			primarySpan: { filename: state.filename, start: detached.start, end: detached.end },
			suggestions: [
				{
					message: `Call it directly on the event parameter instead of detaching ${detached.action}.`,
				},
			],
			docsUrl: 'https://markless.dev/errors/MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
		};
	}

	const shadowed = handlers.map((handler) => shadowedSyncPolicyCall(handler)).find(Boolean);
	if (shadowed) return secondSyncPolicyCancelDiagnostic(attributeName, shadowed, state);

	const actionCall =
		handlers.map((handler) => firstSyncPolicyActionCall(handler)).find(Boolean) ??
		firstSyncPolicyActionCall(value);
	const actionLabel = actionCall?.action ?? 'preventDefault/stopPropagation';

	return {
		code: 'MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
		severity: 'error',
		phase: 'sync-policy',
		title: 'Cannot extract synchronous event policy',
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		message: `Cannot extract a synchronous ${actionLabel} policy for ${attributeName} because the guard is not limited to graph state, event fields, props, and constants.`,
		why: 'preventDefault() and stopPropagation() must run before lazy handler symbols load. The compiler can only emit a synchronous policy when the condition is fully represented in the resumable graph/event data plane.',
		primarySpan:
			(actionCall ? sourceSpan(actionCall.node, state.filename) : undefined) ??
			(value ? sourceSpan(value, state.filename) : undefined) ??
			fallbackSpan(state.filename),
		suggestions: [
			{
				message:
					"Write the guard from event fields, state, props and module constants, read as they are or compared with a literal (`event.key === 'Enter'`, `tab === 'show'`), joined with &&, || and !: either `if (event.key === 'Enter' && !busy) event.preventDefault()` or an early `if (event.key !== 'Enter') return;` before an unconditional `event.preventDefault()`. A condition that reads the DOM or a browser global (such as `event.target.closest('a')` or `location.pathname`) cannot run before the handler loads; keep what it decides in state or in a computed over state and props, and guard on that (`if (onThisPage) event.preventDefault()`), or remove the cancel from the lazy handler.",
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SYNC_POLICY_UNEXTRACTABLE',
	};
}

export type StraySyncPolicyCall = {
	readonly action: SemanticSyncPolicyAction;
	readonly node: Node;
	readonly eventParam: string;
	readonly reason: SyncPolicyRefusal;
};

// A cancel the policy does not run waits for the lazy symbol and never reaches
// the event, so it is refused rather than left silently inert.
export function secondSyncPolicyCancelDiagnostic(
	attributeName: string,
	stray: StraySyncPolicyCall,
	state: Pick<WalkState, 'filename'>,
): SemanticGraphDiagnostic {
	const call = `${stray.eventParam}.${stray.action}()`;
	const reasons: Record<SyncPolicyRefusal, { readonly message: string; readonly fix: string }> = {
		'unextractable-guard': {
			message: `This ${stray.action}() for ${attributeName} is guarded by a condition that is not limited to event fields, state, props and constants, so it cannot join the cancels that run before the handler loads, and it would never reach the event.`,
			fix: `Write its guard from event fields compared with literals, modifier flags, state, props and module constants joined with &&, || and !, e.g. \`if (${stray.eventParam}.key === 'ArrowDown') ${call}\`. Keep anything else the guard decides in state.`,
		},
		'guard-reads-written-state': {
			message: `This ${stray.action}() for ${attributeName} is guarded by state that an earlier statement in the handler can change, and the cancels run before the handler does, so the guard would be read before that change.`,
			fix: `Guard it with event fields only (\`if (${stray.eventParam}.key === 'ArrowUp') ${call}\`), or move it above the statement that changes the state.`,
		},
		'takes-typing': {
			message: `This condition decides whether ${call} runs for ${attributeName}, but it cannot be read before the handler loads. Without it the cancel would also take keys people type, so a letter would never reach the field it is typed into.`,
			fix: `Compare \`${stray.eventParam}.key\` with what the handler answers to first, and write the rest from modifier flags, state, props and constants, e.g. \`if (${stray.eventParam}.key !== 'b' || !${stray.eventParam}.metaKey) return;\`. Keep what a helper or the page decides in state.`,
		},
		'shadowed-event-name': {
			message: `This ${stray.action}() for ${attributeName} is called on a \`${stray.eventParam}\` that a nested function, block or catch declares again, so the compiler cannot tell whether it is the event, and a cancel that is would run after the event has finished.`,
			fix: `Rename the inner \`${stray.eventParam}\` so it no longer shares the event parameter's name, or cancel the event itself in a top-level statement, \`if (condition) ${call}\`.`,
		},
		'not-a-guard': {
			message: `This ${stray.action}() for ${attributeName} is not the body of a top-level \`if\` in the handler (it sits in a loop, switch, try, nested function or after other code decides whether it runs), so it cannot run before the handler loads, and it would never reach the event.`,
			fix: `Move it to its own top-level statement, \`if (condition) ${call}\`, with a condition built from event fields, state, props and constants.`,
		},
	};
	const reason = reasons[stray.reason];
	return {
		code: 'MARKLESS_SYNC_POLICY_SECOND_CANCEL',
		severity: 'error',
		phase: 'sync-policy',
		title: 'This cancel cannot run before the handler loads',
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		message: reason.message,
		why: 'preventDefault() and stopPropagation() take effect only while the event is dispatching. Each top-level `if (...) event.preventDefault()` in a handler becomes a policy the page applies before the handler symbol loads; a cancel the compiler cannot place there would run after the event has finished.',
		primarySpan: sourceSpan(stray.node, state.filename),
		suggestions: [{ message: reason.fix }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SYNC_POLICY_SECOND_CANCEL',
	};
}

function fallbackSpan(filename: string): SourceSpan {
	return { filename, start: 0, end: 0 };
}

export function extractSyncPolicy(
	node: Node | undefined,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
): SemanticSyncPolicy | undefined {
	return isFunctionNode(node)
		? locateSyncPolicy(node.body, eventParameter(node), state)?.policy
		: undefined;
}

const eventParameter = ({ params }: FunctionNode): string => getIdentifierName(params[0]) ?? 'event';

export function uncoveredSyncPolicyCall(
	attributeName: string,
	node: Node | undefined,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
): StraySyncPolicyCall | null {
	if (!isFunctionNode(node)) return null;

	const eventParam = eventParameter(node);
	const { body } = node;
	const located = locateSyncPolicy(body, eventParam, state);
	if (!located) return null;
	if (located.looseTyping && /key/i.test(attributeName))
		return { action: 'preventDefault', node: located.looseTyping, eventParam, reason: 'takes-typing' };

	const covered = new Set(located.calls);
	const stray = syncActionCallNodes(body, eventParam, ALL_SYNC_POLICY_ACTIONS).find(
		(call) => !covered.has(call),
	);
	if (!stray) return shadowedSyncPolicyCall(node);

	const action = syncActionCall(stray, eventParam);
	return action
		? { action, node: stray, eventParam, reason: located.refused.get(stray) ?? 'not-a-guard' }
		: null;
}

// A cancel on a nested binding that reuses the event parameter's name: it may or may not be the event, so it is refused.
function shadowedSyncPolicyCall(node: Node): StraySyncPolicyCall | null {
	if (!isFunctionNode(node)) return null;
	const eventParam = eventParameter(node);
	const { body } = node;
	const own = new Set(syncActionCallNodes(body, eventParam, ALL_SYNC_POLICY_ACTIONS));
	let found: StraySyncPolicyCall | null = null;
	walkNode(body, (candidate) => {
		if (found || candidate.type !== 'CallExpression' || own.has(candidate)) return;
		const action = syncActionCall(candidate, eventParam);
		if (action) found = { action, node: candidate, eventParam, reason: 'shadowed-event-name' };
	});
	return found;
}

const ALL_SYNC_POLICY_ACTIONS: ReadonlySet<SemanticSyncPolicyAction> = new Set([
	'preventDefault',
	'stopPropagation',
]);

const isSyncPolicyAction = (name: string | null): name is SemanticSyncPolicyAction =>
	name === 'preventDefault' || name === 'stopPropagation';

export function hasSyncEventPolicyCandidate(node: Node | undefined): boolean {
	return firstSyncPolicyActionCall(node) !== null;
}

export function firstSyncPolicyActionCall(
	node: Node | undefined,
): { readonly action: SemanticSyncPolicyAction; readonly node: CallExpression } | null {
	let found: { readonly action: SemanticSyncPolicyAction; readonly node: CallExpression } | null =
		null;

	walkNode(node, (candidate) => {
		if (found || candidate.type !== 'CallExpression') return;
		const callee = unwrapParens(candidate.callee);
		const action = callee.type === 'MemberExpression' ? memberKey(callee) : null;
		if (isSyncPolicyAction(action)) found = { action, node: candidate };
	});

	return found;
}

// The cancel calls the policy already runs, so the lazy handler can drop them.
export function extractedSyncPolicyActionCalls(
	node: Node | undefined,
	eventParam: string,
	actions: ReadonlySet<SemanticSyncPolicyAction>,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
): Node[] {
	if (!node || actions.size === 0) return [];
	// Calls after the first plain statement stay in the lazy handler, as they always have.
	const horizon = handlerStatements(node).find(
		(statement) =>
			statement.type !== 'IfStatement' &&
			!syncActionCall(statementExpression(statement), eventParam),
	);
	const end = horizon?.start ?? Number.POSITIVE_INFINITY;
	return (locateSyncPolicy(node, eventParam, state)?.calls ?? []).filter((call) => {
		const action = syncActionCall(call, eventParam);
		return action !== null && actions.has(action) && call.start < end;
	});
}

const handlerStatements = (body: Node): ReadonlyArray<Node> =>
	body.type === 'BlockStatement' ? body.body : [body];

const statementExpression = (statement: Node): Node =>
	statement.type === 'ExpressionStatement' ? statement.expression : statement;

export function firstDetachedSyncPolicyReference(...nodes: ReadonlyArray<Node>): {
	readonly action: SemanticSyncPolicyAction;
	readonly alias: string;
	readonly start: number;
	readonly end: number;
} | null {
	let detached: {
		action: SemanticSyncPolicyAction;
		alias: string;
		start: number;
		end: number;
	} | null = null;

	const visit = (candidate: Node): void => {
		if (detached || candidate.type !== 'VariableDeclarator' || !candidate.init) return;
		const alias = getIdentifierName(candidate.id);
		const target = unwrapParens(candidate.init);
		if (!alias || target.type !== 'MemberExpression') return;

		const action = memberKey(target);
		if (!isSyncPolicyAction(action) || !nodes.some((node) => callsIdentifier(node, alias))) return;

		detached = { action, alias, start: candidate.start, end: candidate.end };
	};
	for (const node of nodes) walkNode(node, visit);

	return detached;
}

type SyncPolicyLocation = {
	readonly policy: SemanticSyncPolicy;
	readonly calls: ReadonlyArray<Node>;
	readonly refused: ReadonlyMap<Node, SyncPolicyRefusal>;
	readonly looseTyping: Node | undefined;
};

export type SyncPolicyRefusal =
	| 'unextractable-guard'
	| 'guard-reads-written-state'
	| 'not-a-guard'
	| 'takes-typing'
	| 'shadowed-event-name';

type SyncPolicyScan = {
	readonly eventParam: string;
	readonly state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>;
	readonly branches: SemanticSyncPolicyBranch[];
	readonly calls: Node[];
	readonly refused: Map<Node, SyncPolicyRefusal>;
	/** The parts of the guards so far that no rule can hold. */
	readonly leftOut: Node[];
	/** The first of them behind a cancel that would then take a key people type. */
	looseTyping?: Node;
	mayHaveWritten: boolean;
};

// Every top-level guarded cancel joins the policy; the resumer evaluates all of
// them before the handler runs, so a guard is folded only when that is the same
// answer the handler would reach at that statement.
function locateSyncPolicy(
	body: Node | null | undefined,
	eventParam: string,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
): SyncPolicyLocation | undefined {
	if (!body || rebindsName(body, eventParam)) return undefined;

	const scan: SyncPolicyScan = {
		eventParam,
		state,
		branches: [],
		calls: [],
		refused: new Map(),
		leftOut: [],
		mayHaveWritten: false,
	};
	// A cancel after `if (guard) return;` runs only where every guard before it is false.
	const guards: SemanticSyncPolicyCondition[] = [];
	for (const statement of handlerStatements(body)) {
		if (statement.type === 'IfStatement') {
			scanIfStatement(statement, guards, scan, true);
		} else {
			const expression = statementExpression(statement);
			const action = syncActionCall(expression, eventParam);
			if (action) {
				addBranch(scan, guardedCondition(guards, { type: 'constant-truthy', value: true }), [action]);
				scan.calls.push(unwrapParens(expression));
				continue;
			}
			if (mayExitEarly(statement)) scan.leftOut.push(statement);
		}
		if (mayWrite(statement, eventParam)) scan.mayHaveWritten = true;
	}

	if (scan.branches.length === 0) return undefined;
	return {
		policy: foldedPolicy(scan.branches),
		calls: scan.calls,
		refused: scan.refused,
		looseTyping: scan.looseTyping,
	};
}

function addBranch(
	scan: SyncPolicyScan,
	when: SemanticSyncPolicyCondition,
	actions: ReadonlyArray<SemanticSyncPolicyAction>,
): void {
	scan.branches.push({ when, actions });
	if (scan.leftOut.length > 0 && actions.includes('preventDefault') && mayTakeTyping(when))
		scan.looseTyping ??= scan.leftOut[0];
}

/** Whether the rule could hold for a key that types a letter, digit or sign, whatever the state is. */
function mayTakeTyping(when: SemanticSyncPolicyCondition): boolean {
	return [TYPED_BY_NONE, ...typedKeys(when)].some((key) => holds(when, key) !== false);
}

// Stands for every key the rule does not name.
const TYPED_BY_NONE = '';

function typedKeys(condition: SemanticSyncPolicyCondition): string[] {
	if (condition.type === 'and' || condition.type === 'or')
		return condition.conditions.flatMap(typedKeys);
	if (condition.type === 'not') return typedKeys(condition.condition);
	return condition.type === 'event-equals' &&
		condition.field === 'key' &&
		typeof condition.value === 'string' &&
		condition.value !== ' ' &&
		[...condition.value].length === 1
		? [condition.value]
		: [];
}

// Null where the state, or what the event holds besides its key, decides.
function holds(condition: SemanticSyncPolicyCondition, key: string): boolean | null {
	switch (condition.type) {
		case 'constant-truthy':
			return Boolean(condition.value);
		case 'not': {
			const inner = holds(condition.condition, key);
			return inner === null ? null : !inner;
		}
		case 'and':
		case 'or': {
			const decides = condition.type === 'or';
			const parts = condition.conditions.map((part) => holds(part, key));
			if (parts.includes(decides)) return decides;
			return parts.includes(null) ? null : !decides;
		}
		case 'event-equals':
			if (condition.field === 'key') return condition.value === key;
			return HELD_BACK_WHILE_TYPING.has(condition.field) ? condition.value === false : null;
		default:
			return null;
	}
}

const HELD_BACK_WHILE_TYPING: ReadonlySet<string> = new Set(['ctrlKey', 'metaKey']);

function scanIfStatement(
	statement: IfStatement,
	guards: SemanticSyncPolicyCondition[],
	scan: SyncPolicyScan,
	topLevel: boolean,
): void {
	const { test, consequent, alternate } = statement;
	const actions = extractSyncActions(consequent, scan.eventParam);
	const alternateCancels = extractSyncActions(alternate, scan.eventParam).length > 0;
	if (actions.length === 0 && !alternateCancels) {
		if (!topLevel) return;
		if (alternate || !exitsAtEnd(consequent)) {
			if (mayExitEarly(statement)) scan.leftOut.push(statement);
			return;
		}
		// What the policy cannot read before the handler loads is taken as not leaving, so the cancel is never narrower than authored.
		guards.push(
			negatedCondition(approximateCondition(test, scan.eventParam, scan.state, false, scan.leftOut)),
		);
		return;
	}

	const when = extractSyncCondition(test, scan.eventParam, scan.state);
	const refusal: SyncPolicyRefusal | null = !when
		? 'unextractable-guard'
		: scan.branches.length > 0 && scan.mayHaveWritten && readsGraph(when)
			? 'guard-reads-written-state'
			: null;
	if (!when || refusal) {
		for (const call of syncActionCallNodes(statement, scan.eventParam, ALL_SYNC_POLICY_ACTIONS))
			scan.refused.set(call, refusal ?? 'unextractable-guard');
		return;
	}

	if (actions.length > 0) {
		addBranch(scan, guardedCondition(guards, when), actions);
		scan.calls.push(...syncActionCallNodes(consequent, scan.eventParam, new Set(actions)));
	}
	if (alternateCancels) {
		const otherwise = [...guards, negatedCondition(when)];
		if (alternate?.type === 'IfStatement') {
			scanIfStatement(alternate, otherwise, scan, false);
		} else {
			const alternateActions = extractSyncActions(alternate, scan.eventParam);
			addBranch(scan, guardedCondition(otherwise, { type: 'constant-truthy', value: true }), alternateActions);
			scan.calls.push(
				...syncActionCallNodes(alternate, scan.eventParam, new Set(alternateActions)),
			);
		}
	}
	if (topLevel && !alternate && exitsAtEnd(consequent)) guards.push(negatedCondition(when));
}

// Branches cancelling the same actions are one branch whose guard is any of theirs.
function foldedPolicy(branches: ReadonlyArray<SemanticSyncPolicyBranch>): SemanticSyncPolicy {
	const actionKey = (branch: SemanticSyncPolicyBranch) => [...branch.actions].sort().join(',');
	const first = branches[0]!;
	if (branches.every((branch) => actionKey(branch) === actionKey(first))) {
		return branches.length === 1
			? first
			: {
					when: combinedCondition(
						'or',
						branches.map((branch) => branch.when),
					),
					actions: first.actions,
				};
	}
	return { branches };
}

function readsGraph(condition: SemanticSyncPolicyCondition): boolean {
	if (condition.type === 'graph-truthy') return true;
	if (condition.type === 'and' || condition.type === 'or')
		return condition.conditions.some(readsGraph);
	return condition.type === 'not' ? readsGraph(condition.condition) : false;
}

// Anything that can change state before a later guard reads it: assignments,
// updates, deletes, and any call other than the event's own cancel methods.
function mayWrite(node: Node, eventParam: string): boolean {
	let writes = false;
	const cancels = new Set<Node>(syncActionCallNodes(node, eventParam, ALL_SYNC_POLICY_ACTIONS));
	walkNode(node, (candidate) => {
		if (writes) return;
		if (
			candidate.type === 'AssignmentExpression' ||
			candidate.type === 'UpdateExpression' ||
			(candidate.type === 'UnaryExpression' && candidate.operator === 'delete') ||
			(candidate.type === 'CallExpression' && !cancels.has(candidate)) ||
			candidate.type === 'NewExpression' ||
			candidate.type === 'AwaitExpression'
		)
			writes = true;
	});
	return writes;
}

function guardedCondition(
	guards: ReadonlyArray<SemanticSyncPolicyCondition>,
	when: SemanticSyncPolicyCondition,
): SemanticSyncPolicyCondition {
	return combinedCondition('and', [...guards, when]);
}

function combinedCondition(
	type: 'and' | 'or',
	parts: ReadonlyArray<SemanticSyncPolicyCondition>,
): SemanticSyncPolicyCondition {
	const absorbing = type === 'or';
	const conditions: SemanticSyncPolicyCondition[] = [];
	for (const part of parts) {
		if (part.type === 'constant-truthy') {
			if (Boolean(part.value) === absorbing)
				return { type: 'constant-truthy', value: absorbing };
			continue;
		}
		conditions.push(part);
	}
	if (conditions.length === 0) return { type: 'constant-truthy', value: !absorbing };
	if (conditions.length === 1) return conditions[0]!;
	return { type, conditions: flattenSyncConditions(type, conditions) };
}

function negatedCondition(condition: SemanticSyncPolicyCondition): SemanticSyncPolicyCondition {
	if (condition.type === 'constant-truthy')
		return { type: 'constant-truthy', value: !condition.value };
	return condition.type === 'not' ? condition.condition : { type: 'not', condition };
}

// `test ? a : b` is `(test && a) || (!test && b)`.
const chosenCondition = (
	test: SemanticSyncPolicyCondition,
	otherwise: SemanticSyncPolicyCondition,
	consequent: SemanticSyncPolicyCondition,
	alternate: SemanticSyncPolicyCondition,
): SemanticSyncPolicyCondition =>
	combinedCondition('or', [
		combinedCondition('and', [test, consequent]),
		combinedCondition('and', [otherwise, alternate]),
	]);

// The readable part of a guard, with every unreadable piece taken as `unreadable`.
function approximateCondition(
	input: Node,
	eventParam: string,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
	unreadable: boolean,
	leftOut: Node[],
): SemanticSyncPolicyCondition {
	const exact = extractSyncCondition(input, eventParam, state);
	if (exact) return exact;
	const node = unwrapParens(input);
	if (node.type === 'LogicalExpression' && node.operator !== '??')
		return combinedCondition(node.operator === '&&' ? 'and' : 'or', [
			approximateCondition(node.left, eventParam, state, unreadable, leftOut),
			approximateCondition(node.right, eventParam, state, unreadable, leftOut),
		]);
	if (node.type === 'UnaryExpression' && node.operator === '!')
		return negatedCondition(approximateCondition(node.argument, eventParam, state, !unreadable, leftOut));
	if (node.type === 'ConditionalExpression')
		return chosenCondition(
			approximateCondition(node.test, eventParam, state, unreadable, leftOut),
			negatedCondition(approximateCondition(node.test, eventParam, state, !unreadable, leftOut)),
			approximateCondition(node.consequent, eventParam, state, unreadable, leftOut),
			approximateCondition(node.alternate, eventParam, state, unreadable, leftOut),
		);
	if (!leftOut.includes(node)) leftOut.push(node);
	return { type: 'constant-truthy', value: unreadable };
}

// A `return` or `throw` the handler itself reaches; a nested function's own exits are not its.
function mayExitEarly(statement: Node): boolean {
	let exits = false;
	walk(statement, {
		enter(node, path) {
			if (node.type === 'ReturnStatement' || node.type === 'ThrowStatement') {
				exits = true;
				path.stop();
			} else if (isFunctionNode(node)) path.skip();
		},
	});
	return exits;
}

// Only a guard that always leaves is a guard: `if (x) { log(); return; }`, never `if (x) { if (y) return; }`.
function exitsAtEnd(node: Node): boolean {
	if (node.type === 'ReturnStatement' || node.type === 'ThrowStatement') return true;
	if (node.type !== 'BlockStatement') return false;
	const last = node.body.at(-1);
	if (!last || !exitsAtEnd(last)) return false;
	return node.body.slice(0, -1).every((statement) => !mayExitEarly(statement));
}

// Visits the nodes where `name` still means the handler's event: a nested function, block, loop or catch that binds it holds its own value.
function walkEventScope(
	node: Node | null | undefined,
	name: string,
	visit: (node: Node) => void,
): void {
	if (!node || rebindsName(node, name)) return;
	visit(node);
	for (const child of childNodes(node)) walkEventScope(child, name, visit);
}

function rebindsName(node: Node, name: string): boolean {
	if (isFunctionNode(node))
		return (
			node.params.some((parameter) => patternBindsName(parameter, name)) ||
			(node.body?.type === 'BlockStatement' &&
				(declaresName(node.body.body, name) || hoistsName(node.body, name)))
		);
	if (node.type === 'BlockStatement' || node.type === 'StaticBlock')
		return declaresName(node.body, name);
	if (node.type === 'SwitchStatement')
		return node.cases.some(({ consequent }) => declaresName(consequent, name));
	if (node.type === 'CatchClause') return patternBindsName(node.param, name);
	if (node.type === 'ForStatement') return declaresName([node.init], name);
	if (node.type === 'ForInStatement' || node.type === 'ForOfStatement')
		return declaresName([node.left], name);
	return false;
}

/** Whether one of these statements itself declares `name`. */
function declaresName(statements: ReadonlyArray<Node | null>, name: string): boolean {
	return statements.some((statement) => {
		if (statement?.type === 'FunctionDeclaration' || statement?.type === 'ClassDeclaration')
			return statement.id?.name === name;
		return (
			statement?.type === 'VariableDeclaration' &&
			statement.declarations.some(({ id }) => patternBindsName(id, name))
		);
	});
}

/** Whether a `var` in a nested block of a function's body declares `name` for the whole function. */
function hoistsName(body: Node, name: string): boolean {
	let hoisted = false;
	walk(body, {
		enter(node, path) {
			if (isFunctionNode(node)) path.skip();
			else if (node.type === 'VariableDeclaration' && node.kind === 'var')
				hoisted ||= declaresName([node], name);
		},
	});
	return hoisted;
}

function patternBindsName(pattern: Node | null, name: string): boolean {
	let binds = false;
	walkNode(pattern, (candidate) => {
		if (candidate.type === 'Identifier' && candidate.name === name) binds = true;
	});
	return binds;
}

function extractSyncActions(node: Node | null, eventParam: string): SemanticSyncPolicyAction[] {
	const calls = syncActionCallNodes(node, eventParam, ALL_SYNC_POLICY_ACTIONS);
	return uniqueBy(
		calls.flatMap((call) => syncActionCall(call, eventParam) ?? []),
		(action) => action,
	);
}

function syncActionCallNodes(
	node: Node | null | undefined,
	eventParam: string,
	actions: ReadonlySet<SemanticSyncPolicyAction>,
): CallExpression[] {
	const calls: CallExpression[] = [];
	walkEventScope(node, eventParam, (candidate) => {
		if (candidate.type !== 'CallExpression') return;
		const action = syncActionCall(candidate, eventParam);
		if (action && actions.has(action)) calls.push(candidate);
	});
	return calls;
}

function syncActionCall(input: Node, eventParam: string): SemanticSyncPolicyAction | null {
	const node = unwrapParens(input);
	const action = node.type === 'CallExpression' ? eventFieldName(node.callee, eventParam) : null;
	return isSyncPolicyAction(action) ? action : null;
}

// The parser keeps authored parentheses as nodes and the formatter re-adds them,
// so every classifier below must see through them or the same guard is refused
// with parentheses and accepted without.
function unwrapParens(node: Node): Node {
	let current = node;
	while (current.type === 'ParenthesizedExpression') current = current.expression;
	return current;
}

// DOM event fields that are always booleans, so reading one alone is `=== true`.
const BOOLEAN_EVENT_FIELDS: ReadonlySet<string> = new Set([
	'altKey',
	'ctrlKey',
	'metaKey',
	'shiftKey',
	'repeat',
	'isComposing',
]);

function extractSyncCondition(
	input: Node,
	eventParam: string,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
): SemanticSyncPolicyCondition | undefined {
	const node = unwrapParens(input);

	if (node.type === 'LogicalExpression') {
		if (node.operator === '??') return undefined;
		const left = extractSyncCondition(node.left, eventParam, state);
		const right = extractSyncCondition(node.right, eventParam, state);
		if (!left || !right) return undefined;

		const type = node.operator === '&&' ? 'and' : 'or';
		return { type, conditions: flattenSyncConditions(type, [left, right]) };
	}

	if (node.type === 'BinaryExpression') {
		const { operator } = node;
		if (operator === '!==' || operator === '!=') {
			const equality = extractSyncEquality(node, eventParam, state);
			return equality ? { type: 'not', condition: equality } : undefined;
		}
		if (operator !== '===' && operator !== '==') return undefined;

		return extractSyncEquality(node, eventParam, state);
	}

	if (node.type === 'UnaryExpression') {
		if (node.operator !== '!') return undefined;
		const condition = extractSyncCondition(node.argument, eventParam, state);
		return condition && { type: 'not', condition };
	}

	if (node.type === 'ConditionalExpression') {
		const test = extractSyncCondition(node.test, eventParam, state);
		const consequent = extractSyncCondition(node.consequent, eventParam, state);
		const alternate = extractSyncCondition(node.alternate, eventParam, state);
		return test && consequent && alternate
			? chosenCondition(test, negatedCondition(test), consequent, alternate)
			: undefined;
	}

	const field = eventFieldName(node, eventParam);
	if (field && BOOLEAN_EVENT_FIELDS.has(field))
		return { type: 'event-equals', field, value: true };

	const resolved = resolveGraphPath(
		expressionSource(node, state.source),
		graphBindingMap(state.graph, undefined, state.currentComponentName ?? undefined),
		semanticAliasMap(state.graph, undefined, state.currentComponentName ?? undefined),
	);
	if (!resolved) {
		const constant = syncPolicyConstantValue(node, state.graph.syncPolicyConstants ?? []);
		if (!constant.ok) return undefined;

		return {
			type: 'constant-truthy',
			value: constant.value,
		};
	}

	return {
		type: 'graph-truthy',
		graphNodeId: resolved.binding.id,
		path: resolved.path,
	};
}

// `a !== b` is `!(a === b)`, so both operators share one equality reader.
function extractSyncEquality(
	{ left, right }: BinaryExpression,
	eventParam: string,
	state: Pick<WalkState, 'graph' | 'source' | 'currentComponentName'>,
): SemanticSyncPolicyCondition | undefined {
	const leftField = eventFieldName(left, eventParam);
	const rightValue = literalValue(right);
	if (leftField && rightValue.ok) {
		return { type: 'event-equals', field: leftField, value: rightValue.value };
	}

	const rightField = eventFieldName(right, eventParam);
	const leftValue = literalValue(left);
	if (rightField && leftValue.ok) {
		return { type: 'event-equals', field: rightField, value: leftValue.value };
	}

	const constants = state.graph.syncPolicyConstants ?? [];
	const leftSyncValue = syncPolicyStaticValue(left, constants);
	const rightSyncValue = syncPolicyStaticValue(right, constants);
	if (leftSyncValue.ok && rightSyncValue.ok) {
		return { type: 'constant-truthy', value: leftSyncValue.value === rightSyncValue.value };
	}

	const graphSide = rightSyncValue.ok ? left : leftSyncValue.ok ? right : undefined;
	const compared = rightSyncValue.ok ? rightSyncValue : leftSyncValue;
	if (!graphSide || !compared.ok || !isComparablePrimitive(compared.value)) return undefined;
	const resolved = resolveGraphPath(
		expressionSource(graphSide, state.source),
		graphBindingMap(state.graph, undefined, state.currentComponentName ?? undefined),
		semanticAliasMap(state.graph, undefined, state.currentComponentName ?? undefined),
	);
	return resolved
		? {
				type: 'graph-truthy',
				graphNodeId: resolved.binding.id,
				path: resolved.path,
				equals: compared.value,
			}
		: undefined;
}

// `undefined` does not survive the JSON payload, and objects compare by identity.
function isComparablePrimitive(value: unknown): value is string | number | boolean | null {
	return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function syncPolicyStaticValue(
	node: Node,
	constants: ReadonlyArray<{ readonly name: string; readonly value: unknown }>,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	const literal = literalValue(node);
	return literal.ok ? literal : syncPolicyConstantValue(node, constants);
}

function callsIdentifier(node: Node, name: string): boolean {
	let found = false;
	walkNode(node, (candidate) => {
		if (candidate.type === 'CallExpression') found ||= getIdentifierName(candidate.callee) === name;
	});
	return found;
}

function syncPolicyConstantValue(
	node: Node,
	constants: ReadonlyArray<{ readonly name: string; readonly value: unknown }>,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	const path = staticExpressionPath(node);
	if (!path) return { ok: false };
	const [name, ...segments] = path;

	for (let index = constants.length - 1; index >= 0; index--) {
		const constant = constants[index];
		if (constant.name === name) {
			return { ok: true, value: readStaticPath(constant.value, segments) };
		}
	}

	return { ok: false };
}

function staticExpressionPath(input: Node): ReadonlyArray<string> | null {
	const node = unwrapParens(input);
	if (node.type === 'Identifier') return [node.name];
	if (node.type !== 'MemberExpression') return null;

	const parent = staticExpressionPath(node.object);
	const property = memberKey(node);
	return parent && property ? [...parent, property] : null;
}

export function readStaticPath(value: unknown, path: ReadonlyArray<string>): unknown {
	let current = value;

	for (const segment of path) {
		if (current == null) return undefined;
		current = (current as Record<string, unknown>)[segment];
	}

	return current;
}

function flattenSyncConditions(
	type: 'and' | 'or',
	conditions: ReadonlyArray<SemanticSyncPolicyCondition>,
): ReadonlyArray<SemanticSyncPolicyCondition> {
	return conditions.flatMap((condition) => {
		if (condition.type === type) return condition.conditions;
		return [condition];
	});
}

function eventFieldName(input: Node, eventParam: string): string | null {
	const node = unwrapParens(input);
	if (node.type !== 'MemberExpression') return null;
	return getIdentifierName(unwrapParens(node.object)) === eventParam ? memberKey(node) : null;
}

function literalValue(
	input: Node,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	const node = unwrapParens(input);
	return node.type === 'Literal' ? { ok: true, value: node.value } : { ok: false };
}
