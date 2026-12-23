import { asNodes, childNodes, walkNode, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import {
	arrowReadSources,
	type CompositeReadOptions,
	collectCompositeTemplateExpression,
	freeReadSources,
	mintTemplateExpressionComputed,
	pureCompositeReadSources,
	readsUnroutedGraphCell,
	type GraphReadSource,
} from './composite-reads.ts';
import { liftRenderLocalComposite, liftRenderLocalsTogether } from './render-local-inline.ts';
import { bodyLocalsNamed } from './row-local-reads.ts';
import { readsShadowingRowItem } from './collect-repeat.ts';
import { ifChainOf, isElseIfLink } from './if-chain.ts';
import { propTestOf } from './prop-test.ts';
import {
	branchConditionBodyValueDiagnostic,
	stateWriteInTemplateDiagnostic,
	templateExpressionUnsupportedDiagnostic,
} from './diagnostics.ts';
import type { WalkState } from './types.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';

/**
 * What counts as part of the read in a branch condition.
 *
 * A condition is a predicate, so the shapes a template text position deliberately
 * leaves out are the plainest way to write one: `!open` and `ticked.includes(id)`
 * have no shorter form, and `group.value === item.value` is the only way to say
 * "this row is the selected one". Left out, the condition resolved to no graph
 * node, the flip symbol was minted with an empty wake set, and the arm rendered
 * once and then froze while its siblings updated around it.
 *
 * A condition over PROPS alone mints too, a page's own props included: a parent
 * can pass a live graph reference, and with no minted node the site had an empty
 * wake set, so the served payload dropped the branch and the child's arm never
 * re-decided when the parent's cell moved. That holds for a condition reading into
 * an object or array prop (`opened.includes(post.id)`) too.
 */
const BRANCH_CONDITION_READ_OPTIONS: CompositeReadOptions = {
	unaryOperators: true,
	methodCalls: true,
	readsIntoProps: true,
	arrowArguments: true,
};

/**
 * What the branch site tests. A plain graph read is its own source. A recombined
 * condition becomes one synthetic computed - the same mint the attribute and prop
 * positions use - and the site records that node's id, so every read inside the
 * condition wakes the flip exactly as `@if (someComputed)` already does. A
 * condition that resolves to no graph node at all (a repeat local, an opaque call)
 * mints nothing.
 *
 * `testSource` stays the AUTHORED text in every case: it is what a diagnostic
 * quotes back at the author, and a generated name reads as noise there.
 */
function branchTest(
	test: AnyNode | undefined,
	state: WalkState,
): {
	readonly testSource: string;
	readonly testComputedGraphNodeId?: string;
	readonly testReadsRowItem?: true;
} {
	if (!test) return { testSource: '' };
	const testSource = expressionSource(test, state.source);
	if (readsShadowingRowItem(test, state)) return { testSource, testReadsRowItem: true };
	const composite = collectCompositeTemplateExpression(
		test,
		state,
		BRANCH_CONDITION_READ_OPTIONS,
	);
	if (composite) return { testSource, testComputedGraphNodeId: composite.graphNodeId };
	const lifted = liftRenderLocalComposite(test, state, BRANCH_CONDITION_READ_OPTIONS);
	if (lifted) return { testSource, testComputedGraphNodeId: lifted.graphNodeId };
	refuseUnfollowedCondition([test], state);
	return { testSource };
}

function presenceTestOf(
	test: AnyNode | undefined,
): { readonly name: string; readonly presentArm: 0 | 1 } | undefined {
	const node = unparenthesized(test);
	if (node?.type === 'Identifier' && typeof node.name === 'string' && node.name !== 'undefined')
		return { name: node.name, presentArm: 0 };
	if (node?.type === 'UnaryExpression' && node.operator === '!') {
		const inner = presenceTestOf(node.argument as AnyNode | undefined);
		return inner ? { name: inner.name, presentArm: inner.presentArm === 0 ? 1 : 0 } : undefined;
	}
	if (node?.type !== 'BinaryExpression') return undefined;
	const operator = node.operator;
	if (operator !== '===' && operator !== '==' && operator !== '!==' && operator !== '!=')
		return undefined;
	const left = unparenthesized(node.left as AnyNode | undefined);
	const right = unparenthesized(node.right as AnyNode | undefined);
	const local = isAbsent(right) ? left : isAbsent(left) ? right : undefined;
	if (local?.type !== 'Identifier' || typeof local.name !== 'string' || isAbsent(local))
		return undefined;
	const equal = operator === '===' || operator === '==';
	return { name: local.name, presentArm: equal ? 1 : 0 };
}

function isAbsent(node: AnyNode | undefined): boolean {
	return (
		(node?.type === 'Literal' && node.value === null && node.raw === 'null') ||
		(node?.type === 'Identifier' && node.name === 'undefined')
	);
}

function unparenthesized(node: AnyNode | undefined): AnyNode | undefined {
	let current = node;
	while (current?.type === 'ParenthesizedExpression') current = current.expression as AnyNode;
	return current;
}

// A condition over state that no computed could be made for would never update.
function refuseUnfollowedCondition(tests: ReadonlyArray<AnyNode>, state: WalkState): void {
	// A row of a keyed @for decides its own branches when it renders, as text in a row does.
	if (state.currentKeyedRepeatScopeIds.length > 0) return;
	if (refuseUnreadableFunctionCondition(tests, state)) return;
	refuseBodyValueCondition(tests, state);
}

// A value of the component body that no definition gives again: beside a state read, in any test of a chain, it leaves the whole decision unfollowed.
function refuseBodyValueCondition(tests: ReadonlyArray<AnyNode>, state: WalkState): void {
	const scope = {
		bindings: graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		aliases: semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
	};
	if (!tests.some((test) => readsUnroutedGraphCell(test, state, scope, BRANCH_CONDITION_READ_OPTIONS, true))) return;
	const test = tests.find((candidate) => bodyLocalsNamed(candidate, state).length > 0);
	if (!test) return;
	state.graph.diagnostics.push(
		branchConditionBodyValueDiagnostic({
			name: bodyLocalsNamed(test, state)[0]!.name,
			source: expressionSource(test, state.source),
			node: test,
			filename: state.filename,
		}),
	);
}

// A function the condition passes whose body hides its reads would leave a condition over state that never updates.
function refuseUnreadableFunctionCondition(tests: ReadonlyArray<AnyNode>, state: WalkState): boolean {
	let refused = false;
	for (const test of tests) {
		const functions: AnyNode[] = [];
		walkNode(test, (node) => {
			if (node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression')
				functions.push(node);
		});
		const unreadable = functions.find(
			(node) =>
				!functions.some(
					(outer) => outer !== node && outer.start! <= node.start! && node.end! <= outer.end!,
				) &&
				(node.type === 'FunctionExpression' ||
					arrowReadSources(node, state, BRANCH_CONDITION_READ_OPTIONS) === null),
		);
		if (!unreadable || !readsGraphValue(test, state)) continue;
		state.graph.diagnostics.push(
			templateExpressionUnsupportedDiagnostic({
				target: 'This branch condition',
				source: expressionSource(test, state.source),
				node: unreadable,
				filename: state.filename,
			}),
		);
		refused = true;
	}
	return refused;
}

function readsGraphValue(test: AnyNode, state: WalkState): boolean {
	const bindings = graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined);
	const aliases = semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined);
	return freeReadSources(test, state, true).some((source) => {
		const kind = resolveGraphPath(source, bindings, aliases)?.binding.kind;
		return kind === 'state' || kind === 'computed' || kind === 'prop';
	});
}

// A branch in a row of a repeat inside the same @try belongs to the row, which flips it per row.
function branchAsyncBoundary(
	state: WalkState,
): { readonly asyncBoundaryId?: string; readonly asyncBoundaryArm?: number } {
	if (!state.currentAsyncBoundaryId) return {};
	const rowId = state.currentKeyedRepeatScopeIds.at(-1);
	const row = rowId ? state.graph.keyedRepeats.find((repeat) => repeat.id === rowId) : undefined;
	if (row?.asyncBoundaryId === state.currentAsyncBoundaryId) return {};
	return {
		asyncBoundaryId: state.currentAsyncBoundaryId,
		asyncBoundaryArm: state.currentAsyncBoundaryArm ?? 0,
	};
}

function branchRow(state: WalkState): { readonly keyedRepeatId?: string } {
	const keyedRepeatId = state.currentKeyedRepeatScopeIds.at(-1);
	return keyedRepeatId ? { keyedRepeatId } : {};
}

function branchKeywordSpan(node: AnyNode, keyword: string, state: WalkState) {
	return typeof node.start === 'number'
		? { keywordSpan: { filename: state.filename, start: node.start, end: node.start + keyword.length } }
		: {};
}

// Records @if/@switch sites as first-class branch records sharing the unified
// document-order comment-anchor allocator with async boundaries. The
// public-render plan gates which sites become reactive; ungated sites keep
// their static render.
export function collectBranchSite(node: AnyNode, state: WalkState): void {
	if (node.type === 'JSXIfExpression') {
		const test = node.test as AnyNode | undefined;
		if (isElseIfLink(node.alternate as AnyNode | undefined)) {
			collectIfChainSite(node, state);
			return;
		}
		collectBranchConditionAssignments(
			test,
			`@if (${test ? expressionSource(test, state.source) : ''})`,
			state,
		);
		const ifTest = branchTest(test, state);
		const ifPropTest = ifTest.testReadsRowItem ? undefined : propTestOf(test, state);
		const presenceTest = ifTest.testReadsRowItem ? undefined : presenceTestOf(test);
		state.graph.branchSites.push({
			id: `branch-site:${state.nextBranchSiteId++}`,
			kind: 'if',
			armCount: (node.consequent ? 1 : 0) + (node.alternate ? 1 : 0),
			...ifTest,
			...(NATIVE_FACTS && test && state.nativeFacts
				? { testExpression: nativeCollectors(state.nativeFacts).expression(test as never) }
				: {}),
			...(ifPropTest ? { propTest: ifPropTest } : {}),
			...(presenceTest ? { presenceTest } : {}),
			anchorOrder: state.nextAnchorOrder++,
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			...branchKeywordSpan(node, '@if', state),
			...branchAsyncBoundary(state),
			...branchRow(state),
		});
		return;
	}

	if (node.type === 'JSXSwitchExpression') {
		const discriminant = node.discriminant as AnyNode | undefined;
		collectBranchConditionAssignments(
			discriminant,
			`@switch (${discriminant ? expressionSource(discriminant, state.source) : ''})`,
			state,
		);
		const literalArmTests = switchArmTests(node);
		const switchTest = literalArmTests
			? branchTest(discriminant, state)
			: switchArmIndexTest(node, state);
		const switchPropTest =
			switchTest.testReadsRowItem || !literalArmTests
				? undefined
				: propTestOf(discriminant, state);
		state.graph.branchSites.push({
			id: `branch-site:${state.nextBranchSiteId++}`,
			kind: 'switch',
			armCount: asNodes(node.cases).length,
			...switchTest,
			...(switchPropTest ? { propTest: switchPropTest } : {}),
			anchorOrder: state.nextAnchorOrder++,
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			armTests: literalArmTests ?? asNodes(node.cases).map((_, index) => index),
			...(NATIVE_FACTS && state.nativeFacts && discriminant
				? { armTestExpressions: nativeCollectors(state.nativeFacts).switchArmTests(discriminant as never, node.cases as never) }
				: {}),
			...branchKeywordSpan(node, '@switch', state),
			...branchAsyncBoundary(state),
			...branchRow(state),
		});
	}
}

// An `@else if` chain is one site picked by index; a missing final `@else` is an empty last arm.
function collectIfChainSite(node: AnyNode, state: WalkState): void {
	const chain = ifChainOf(node);
	for (const test of chain.tests)
		collectBranchConditionAssignments(
			test,
			`@if (${expressionSource(test, state.source)})`,
			state,
		);
	const sources = chain.tests.map((test) => expressionSource(test, state.source));
	const indexOf = (tests: ReadonlyArray<string>) =>
		tests
			.map((source, index) => `(${source}) ? ${index} : `)
			.join('')
			.concat(String(chain.tests.length));
	state.graph.branchSites.push({
		id: `branch-site:${state.nextBranchSiteId++}`,
		kind: 'if',
		armCount: chain.tests.length + (chain.arms[chain.arms.length - 1] ? 1 : 0),
		testSource: sources.join(', '),
		armIndexSource: indexOf(sources),
		...armIndexTest(
			chain.tests,
			indexOf,
			state,
			armIndexTree(
				chain.tests.map((test, index) => ({ index, test })),
				chain.tests.length,
			),
		),
		armTests: chain.arms.map((_, index) => index),
		...(NATIVE_FACTS && state.nativeFacts
			? {
					armTestExpressions: nativeCollectors(state.nativeFacts).ifArmTests(
						chain.tests as never,
						Boolean(chain.arms[chain.arms.length - 1]),
					),
				}
			: {}),
		anchorOrder: state.nextAnchorOrder++,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		...branchKeywordSpan(node, '@if', state),
		...branchAsyncBoundary(state),
		...branchRow(state),
	});
}

// A `@switch` with non-literal case tests is picked by index, comparing like `switch`; no match answers the `@default` arm or one past the last.
function switchArmIndexTest(
	node: AnyNode,
	state: WalkState,
): {
	readonly testSource: string;
	readonly armIndexSource: string;
	readonly testComputedGraphNodeId?: string;
	readonly testReadsRowItem?: true;
} {
	const discriminant = node.discriminant as AnyNode | undefined;
	const discriminantSource = discriminant ? expressionSource(discriminant, state.source) : '';
	const cases = asNodes(node.cases);
	const defaultIndex = cases.findIndex((switchCase) => !switchCase.test);
	const fallback = defaultIndex === -1 ? cases.length : defaultIndex;
	const tests = cases.flatMap((switchCase, index) =>
		switchCase.test ? [{ index, test: switchCase.test as AnyNode }] : [],
	);
	const indexOf = ([subject, ...cases]: ReadonlyArray<string>) =>
		cases
			.map((source, at) => `(${subject}) === (${source}) ? ${tests[at]!.index} : `)
			.join('')
			.concat(String(fallback));
	const indexSource = indexOf([discriminantSource, ...tests.map(({ test }) => expressionSource(test, state.source))]);
	return {
		testSource: discriminantSource,
		armIndexSource: indexSource,
		...armIndexTest(
			[...(discriminant ? [discriminant] : []), ...tests.map(({ test }) => test)],
			indexOf,
			state,
			discriminant &&
				armIndexTree(
					tests.map(({ index, test }) => ({
						index,
						test: { type: 'BinaryExpression', operator: '===', left: discriminant, right: test, start: test.start, end: test.end },
					})),
					fallback,
				),
		),
	};
}

// The index computed over every read the arm decision makes, or the row-item mark when a test reads the row.
function armIndexTest(
	reads: ReadonlyArray<AnyNode>,
	indexOf: (sources: ReadonlyArray<string>) => string,
	state: WalkState,
	// The index as one expression tree over the authored tests, for the value table a saved value shows from.
	indexTree?: AnyNode,
): { readonly testComputedGraphNodeId?: string; readonly testReadsRowItem?: true } {
	if (reads.some((read) => readsShadowingRowItem(read, state))) return { testReadsRowItem: true };
	const readSources: GraphReadSource[] = [];
	for (const read of reads) {
		const sources = pureCompositeReadSources(read, state, BRANCH_CONDITION_READ_OPTIONS);
		if (!sources) {
			refuseUnfollowedCondition(reads, state);
			return {};
		}
		readSources.push(...sources);
	}
	const minted = mintTemplateExpressionComputed(
		indexOf(reads.map((read) => expressionSource(read, state.source))),
		readSources,
		state,
		undefined,
		false,
		undefined,
		false,
		BRANCH_CONDITION_READ_OPTIONS.readsIntoProps,
		undefined,
		indexTree,
	);
	if (minted) return { testComputedGraphNodeId: minted.graphNodeId };
	const lifted = liftRenderLocalsTogether(reads, indexOf, state, BRANCH_CONDITION_READ_OPTIONS);
	if (lifted) return { testComputedGraphNodeId: lifted.graphNodeId };
	refuseUnfollowedCondition(reads, state);
	return {};
}

// `t0 ? 0 : t1 ? 1 : fallback`, built from the authored test nodes.
function armIndexTree(
	tests: ReadonlyArray<{ readonly index: number; readonly test: AnyNode }>,
	fallback: number,
): AnyNode {
	return tests.reduceRight<AnyNode>(
		(alternate, { index, test }) => ({
			type: 'ConditionalExpression',
			test,
			consequent: { type: 'Literal', value: index, start: test.start, end: test.end },
			alternate,
			start: test.start,
			end: test.end,
		}),
		{ type: 'Literal', value: fallback },
	);
}

function switchArmTests(node: AnyNode): ReadonlyArray<unknown> | null {
	const tests: unknown[] = [];
	for (const switchCase of asNodes(node.cases)) {
		const test = switchCase.test as AnyNode | undefined;
		if (!test) {
			tests.push(null);
			continue;
		}
		if (test.type !== 'Literal' || typeof test.value === 'object') return null;
		tests.push(test.value);
	}
	return tests;
}

function collectBranchConditionAssignments(
	node: AnyNode | undefined,
	branchSource: string,
	state: WalkState,
): void {
	if (!node) return;
	if (node.type === 'AssignmentExpression') {
		const target = assignmentTarget(node.left as AnyNode | undefined, state);
		if (target) {
			state.graph.diagnostics.push(
				stateWriteInTemplateDiagnostic({
					source: branchSource,
					target: target.source,
					targetSpan: sourceSpan(target.node, state.filename),
					filename: state.filename,
					branchCondition: true,
				}),
			);
		}
	}
	for (const child of childNodes(node))
		collectBranchConditionAssignments(child, branchSource, state);
}

function assignmentTarget(
	node: AnyNode | undefined,
	state: WalkState,
): { readonly node: AnyNode; readonly source: string } | null {
	if (!node) return null;
	const source = expressionSource(node, state.source);
	const root = source.split(/[.[?]/, 1)[0] ?? source;
	if (state.graph.graphBindings.some((binding) => binding.name === root)) return { node, source };
	if (state.graph.aliases.some((alias) => alias.name === root)) return { node, source };
	return null;
}
