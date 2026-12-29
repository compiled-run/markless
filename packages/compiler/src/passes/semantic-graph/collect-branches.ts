import type { JSXIfExpression, JSXSwitchExpression } from '@markless/yuku';
import { walk, type Expression, type Node, type SwitchCase } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { isFunctionExpressionNode, type FunctionExpressionNode } from '../../ast/nodes.ts';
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
	memberReadPath,
	mintTemplateExpressionComputed,
	pureCompositeReadSources,
	type GraphReadSource,
} from './composite-reads.ts';
import { readRoot } from './collect-expressions.ts';
import { readsShadowingRowItem } from './collect-repeat.ts';
import { elseIfLink, ifChainOf } from './if-chain.ts';
import { collectRowLocalReads } from './row-local-reads.ts';
import { bodyLocalTest, bodyScopedSource, inlineNestedTemplateLocals, nestedLocalTest } from './render-local-inline.ts';
import { propTestOf, startTestOf } from './prop-test.ts';
import {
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
 *
 * So does a member of a value worked out on the spot, as in
 * `(order?.lines ?? []).length` or `rows.filter((row) => row.on).length`.
 */
const BRANCH_CONDITION_READ_OPTIONS: CompositeReadOptions = {
	throughTypeAssertions: true,
	unaryOperators: true,
	methodCalls: true,
	readsIntoProps: true,
	arrowArguments: true,
	literalBranches: true,
	workedOutMembers: true,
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
	test: Expression,
	state: WalkState,
): {
	readonly testSource: string;
	readonly testComputedGraphNodeId?: string;
	readonly testReadPath?: string;
	readonly testReadsRowItem?: true;
} {
	const testSource = expressionSource(test, state.source);
	if (readsShadowingRowItem(test, state)) return { testSource, testReadsRowItem: true };
	const composite = collectCompositeTemplateExpression(
		test,
		state,
		BRANCH_CONDITION_READ_OPTIONS,
	);
	if (composite) return { testSource, testComputedGraphNodeId: composite.graphNodeId };
	const local = bodyLocalTest([test], (sourceOf) => `(${sourceOf(test, state)})`, state);
	if (local.testComputedGraphNodeId) return { testSource, ...local };
	refuseUnreadableFunctionCondition([test], state);
	const testReadPath = memberReadPath(test, BRANCH_CONDITION_READ_OPTIONS);
	return testReadPath && testReadPath !== testSource ? { testSource, testReadPath } : { testSource };
}

function presenceTestOf(
	test: Expression,
): { readonly name: string; readonly presentArm: 0 | 1 } | undefined {
	const node = unparenthesized(test);
	if (node.type === 'Identifier' && node.name !== 'undefined')
		return { name: node.name, presentArm: 0 };
	if (node.type === 'UnaryExpression' && node.operator === '!') {
		const inner = presenceTestOf(node.argument);
		return inner && { name: inner.name, presentArm: inner.presentArm === 0 ? 1 : 0 };
	}
	if (node.type !== 'BinaryExpression') return undefined;
	const { operator } = node;
	if (operator !== '===' && operator !== '==' && operator !== '!==' && operator !== '!=')
		return undefined;
	const left = unparenthesized(node.left);
	const right = unparenthesized(node.right);
	const local = isAbsent(right) ? left : isAbsent(left) ? right : undefined;
	if (local?.type !== 'Identifier' || isAbsent(local)) return undefined;
	const equal = operator === '===' || operator === '==';
	return { name: local.name, presentArm: equal ? 1 : 0 };
}

const isAbsent = (node: Node): boolean =>
	is.NullLiteral(node) || (node.type === 'Identifier' && node.name === 'undefined');

function unparenthesized(node: Node): Node {
	let current = node;
	while (current.type === 'ParenthesizedExpression') current = current.expression;
	return current;
}

// A function the condition passes whose body hides its reads would leave a condition over state that never updates.
function refuseUnreadableFunctionCondition(tests: ReadonlyArray<Node>, state: WalkState): void {
	// A row of a keyed @for decides its own branches when it renders, as text in a row does.
	if (state.currentKeyedRepeatScopeIds.length > 0) return;
	for (const test of tests) {
		const functions: FunctionExpressionNode[] = [];
		walk(test, {
			enter(node, path) {
				if (!isFunctionExpressionNode(node)) return;
				functions.push(node);
				path.skip();
			},
		});
		const unreadable = functions.find(
			(node) =>
				node.type === 'FunctionExpression' ||
				arrowReadSources(node, state, BRANCH_CONDITION_READ_OPTIONS) === null,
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
	}
}

function readsGraphValue(test: Node, state: WalkState): boolean {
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

const branchKeywordSpan = ({ start }: Node, keyword: string, { filename }: WalkState) => ({
	keywordSpan: { filename, start, end: start + keyword.length },
});

type TestSourceReader = (test: Node, state: WalkState) => string | null;

// A const declared in a row or an arm is not in scope where the test runs, so the test carries its definition.
const nestedLocalSource = (test: Node, state: WalkState) =>
	inlineNestedTemplateLocals(test, state, state.currentKeyedRepeatScopeIds.length > 0);
const namesNestedLocal = (test: Node, state: WalkState) => nestedLocalSource(test, state) !== null;

// Records @if/@switch sites as first-class branch records sharing the unified
// document-order comment-anchor allocator with async boundaries. The
// public-render plan gates which sites become reactive; ungated sites keep
// their static render.
export function collectBranchSite(
	node: JSXIfExpression | JSXSwitchExpression,
	state: WalkState,
): void {
	if (node.type === 'JSXIfExpression') {
		const { test } = node;
		if (elseIfLink(node) || namesNestedLocal(test, state)) {
			collectIfChainSite(node, state);
			return;
		}
		collectBranchConditionAssignments(
			test,
			`@if (${expressionSource(test, state.source)})`,
			state,
		);
		const ifTest = branchTest(test, state);
		collectRowLocalReads(test, state, 'condition');
		const propTested = ifTest.testReadsRowItem ? undefined : test;
		const ifPropTest = propTestOf(propTested, state);
		const presenceTest = ifTest.testReadsRowItem ? undefined : presenceTestOf(test);
		state.graph.branchSites.push({
			id: `branch-site:${state.nextBranchSiteId++}`,
			kind: 'if',
			armCount: node.alternate ? 2 : 1,
			...ifTest,
			...(NATIVE_FACTS && state.nativeFacts
				? { testExpression: nativeCollectors(state.nativeFacts).expression(test) }
				: {}),
			...(ifPropTest ? { propTest: ifPropTest } : {}),
			...(NATIVE_FACTS ? startTestOf(propTested, state) : {}),
			...(presenceTest ? { presenceTest } : {}),
			anchorOrder: state.nextAnchorOrder++,
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			...branchKeywordSpan(node, '@if', state),
			...branchAsyncBoundary(state),
			...branchRow(state),
		});
		return;
	}

	const { discriminant, cases } = node;
	collectBranchConditionAssignments(
		discriminant,
		`@switch (${expressionSource(discriminant, state.source)})`,
		state,
	);
	const literalArmTests = namesNestedLocal(discriminant, state) ? null : switchArmTests(cases);
	const switchTest = literalArmTests
		? branchTest(discriminant, state)
		: switchArmIndexTest(node, state);
	for (const read of [discriminant, ...cases.flatMap(({ test }) => test ?? [])]) collectRowLocalReads(read, state, 'condition');
	const propTested = switchTest.testReadsRowItem || !literalArmTests ? undefined : discriminant;
	const switchPropTest = propTestOf(propTested, state);
	state.graph.branchSites.push({
		id: `branch-site:${state.nextBranchSiteId++}`,
		kind: 'switch',
		armCount: cases.length,
		...switchTest,
		...(switchPropTest ? { propTest: switchPropTest } : {}),
		...(NATIVE_FACTS ? startTestOf(propTested, state) : {}),
		anchorOrder: state.nextAnchorOrder++,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		armTests: literalArmTests ?? cases.map((_, index) => index),
		...(NATIVE_FACTS && state.nativeFacts
			? {
					armTestExpressions: nativeCollectors(state.nativeFacts).switchArmTests(
						discriminant,
						cases,
					),
				}
			: {}),
		...branchKeywordSpan(node, '@switch', state),
		...branchAsyncBoundary(state),
		...branchRow(state),
	});
}

// An `@else if` chain is one site picked by index; a missing final `@else` is an empty last arm.
function collectIfChainSite(node: JSXIfExpression, state: WalkState): void {
	const chain = ifChainOf(node);
	for (const test of chain.tests)
		collectBranchConditionAssignments(
			test,
			`@if (${expressionSource(test, state.source)})`,
			state,
		);
	for (const test of chain.tests) collectRowLocalReads(test, state, 'condition');
	const sources = chain.tests.map((test) => expressionSource(test, state.source));
	const indexOf = (sourceOf: TestSourceReader) =>
		chain.tests
			.map((test, index) => `(${sourceOf(test, state)}) ? ${index} : `)
			.join('')
			.concat(String(chain.tests.length));
	const indexSource = indexOf(bodyScopedSource);
	state.graph.branchSites.push({
		id: `branch-site:${state.nextBranchSiteId++}`,
		kind: 'if',
		armCount: chain.tests.length + (chain.arms[chain.arms.length - 1] ? 1 : 0),
		testSource: sources.join(', '),
		armIndexSource: indexSource,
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
		...(state.currentArmGuards.length ? { insideArm: true as const } : {}),
		...(NATIVE_FACTS && state.nativeFacts
			? {
					armTestExpressions: nativeCollectors(state.nativeFacts).ifArmTests(
						chain.tests,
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
	{ discriminant, cases }: JSXSwitchExpression,
	state: WalkState,
): {
	readonly testSource: string;
	readonly armIndexSource: string;
	readonly testComputedGraphNodeId?: string;
	readonly testReadsRowItem?: true;
} {
	const discriminantSource = expressionSource(discriminant, state.source);
	const defaultIndex = cases.findIndex((switchCase) => !switchCase.test);
	const fallback = defaultIndex === -1 ? cases.length : defaultIndex;
	const tests = cases.flatMap(({ test }, index) => (test ? [{ index, test }] : []));
	const indexOf = (sourceOf: TestSourceReader) =>
		tests
			.map(
				({ index, test }) =>
					`(${sourceOf(discriminant, state)}) === (${sourceOf(test, state)}) ? ${index} : `,
			)
			.join('')
			.concat(String(fallback));
	return {
		testSource: discriminantSource,
		armIndexSource: indexOf(bodyScopedSource),
		...armIndexTest(
			[discriminant, ...tests.map(({ test }) => test)],
			indexOf,
			state,
			armIndexTree(
				tests.map(({ index, test }) => ({
					index,
					test: {
						type: 'BinaryExpression',
						operator: '===',
						left: discriminant,
						right: test,
						start: test.start,
						end: test.end,
					},
				})),
				fallback,
			),
		),
	};
}

// The index computed over every read the arm decision makes, or the row-item mark when a test reads the row.
function armIndexTest(
	reads: ReadonlyArray<Node>,
	indexOf: (sourceOf: TestSourceReader) => string,
	state: WalkState,
	// The index as one expression tree over the authored tests, for the value table a saved value shows from.
	indexTree: Expression,
): { readonly testComputedGraphNodeId?: string; readonly testReadsRowItem?: true } {
	if (reads.some((read) => readsShadowingRowItem(read, state))) return { testReadsRowItem: true };
	if (reads.some((read) => namesNestedLocal(read, state))) return nestedLocalTest(reads, indexOf, state);
	const readSources: GraphReadSource[] = [];
	for (const read of reads) {
		const sources = pureCompositeReadSources(read, state, BRANCH_CONDITION_READ_OPTIONS);
		if (!sources) {
			const local = bodyLocalTest(reads, indexOf, state);
			if (local.testComputedGraphNodeId) return local;
			refuseUnreadableFunctionCondition(reads, state);
			return {};
		}
		readSources.push(...sources);
	}
	const minted = mintTemplateExpressionComputed(
		indexOf(bodyScopedSource),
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
	const local = bodyLocalTest(reads, indexOf, state);
	if (local.testComputedGraphNodeId) return local;
	refuseUnreadableFunctionCondition(reads, state);
	return {};
}

// `t0 ? 0 : t1 ? 1 : fallback`, built from the authored test nodes.
function armIndexTree(
	tests: ReadonlyArray<{ readonly index: number; readonly test: Expression }>,
	fallback: number,
): Expression {
	const end = tests.at(-1)?.test.end ?? 0;
	return tests.reduceRight<Expression>(
		(alternate, { index, test }) => ({
			type: 'ConditionalExpression',
			test,
			consequent: indexLiteral(index, test),
			alternate,
			start: test.start,
			end: test.end,
		}),
		indexLiteral(fallback, { start: end, end }),
	);
}

const indexLiteral = (value: number, { start, end }: Pick<Node, 'start' | 'end'>): Expression => ({
	type: 'Literal',
	value,
	raw: String(value),
	start,
	end,
});

function switchArmTests(cases: ReadonlyArray<SwitchCase>): ReadonlyArray<unknown> | null {
	const tests: unknown[] = [];
	for (const { test } of cases) {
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
	condition: Expression,
	branchSource: string,
	state: WalkState,
): void {
	walk(condition, {
		AssignmentExpression({ left }) {
			const root = readRoot(left);
			if (root.type !== 'Identifier' || !namesGraphValue(root.name, state)) return;
			state.graph.diagnostics.push(
				stateWriteInTemplateDiagnostic({
					source: branchSource,
					target: expressionSource(left, state.source),
					targetSpan: sourceSpan(left, state.filename),
					filename: state.filename,
					branchCondition: true,
				}),
			);
		},
	});
}

const namesGraphValue = (name: string, { graph }: WalkState): boolean =>
	graph.graphBindings.some((binding) => binding.name === name) ||
	graph.aliases.some((alias) => alias.name === name);
