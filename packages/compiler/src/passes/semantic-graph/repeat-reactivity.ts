import type { JSXForExpression } from '@markless/yuku';
import type { JSXAttributeItem, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { childNodes, getIdentifierName, isFunctionNode, walkNode } from '../../ast/nodes.ts';
import { isSpreadAttribute, unwrapExpressionContainer } from '../../ast/tsrx.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
} from '../../artifact-helpers/graph-paths.ts';
import { repeatRowBindsName } from './collect-repeat.ts';
import { resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { pureCompositeReadSources } from './composite-reads.ts';
import { inlineRenderLocals, keepsFirstValue } from './render-local-inline.ts';
import { repeatItemPattern } from './repeat-item-binding.ts';
import { parameterDefaults } from './row-local-reads.ts';
import type { WalkState } from './types.ts';

export type ReactiveRowRead = {
	readonly source: string;
	readonly kind: 'state' | 'computed' | 'prop';
	/** Set when a function of the component the row calls makes the read. */
	readonly inFunction?: true;
};

// The read set is the one `mintTemplateExpressionComputed` decomposes, so a row
// counts as reactive exactly when the compiler would have minted a reactive
// route for the same expression somewhere the graph can reach it.
const ROW_READ_OPTIONS = { methodCalls: true, unaryOperators: true, throughTypeAssertions: true } as const;

/**
 * The first read inside a `@for` row that a later write can move: a state cell,
 * a computed, a shared-instance member, or a component prop.
 *
 * Only render positions are asked. A handler body runs after the render and its
 * reads are live whatever the rows do, so a function is walked past rather than
 * into; the row's own item and index, and those of any enclosing or nested
 * repeat, are per-row bindings and never count.
 */
export function firstReactiveRowRead(
	forNode: JSXForExpression,
	state: WalkState,
	rowNames: ReadonlySet<string>,
): ReactiveRowRead | null {
	const scan: Scan = {
		state,
		...rowScopeMaps(state),
		found: null,
		expressions: [],
	};
	scanRowNode(forNode.body, rowNames, scan);
	scanRowNode(forNode.empty, rowNames, scan);
	if (scan.found) return scan.found;
	classifyFunctionReads(scan.expressions, scan);
	return scan.found && { ...(scan.found as ReactiveRowRead), inFunction: true };
}

// The reads of the component's functions that `nodes` call.
function classifyFunctionReads(nodes: ReadonlyArray<Node>, scan: Scan): void {
	for (const node of nodes) {
		const inlined = inlineRenderLocals(node, scan.state, { inlineFunctions: true, leaveRowItems: true });
		const definitions = inlined.kind === 'inlined' ? inlined.definitions : [];
		const called = calledDefinitions([node, ...definitions], scan.state);
		if (definitions.some((definition) => !called.has(definition) && keepsFirstValue(definition, scan.state))) continue;
		for (const definition of definitions.filter(isFunctionNode))
			for (const read of [definition, ...parameterDefaults(definition)])
				for (const { source } of collectGraphDependencies(read, scan.state))
					classifyRowRead(source, new Set(), scan);
	}
}

// What a called name is declared as: `make()` in `const read = make()` hands back a function, which reads when it is called.
function calledDefinitions(nodes: ReadonlyArray<Node>, state: WalkState): ReadonlySet<Node> {
	const semantic = state.semantic();
	const called = new Set<Node>();
	for (const node of nodes)
		walkNode(node, (candidate) => {
			if (candidate.type !== 'CallExpression' || candidate.callee.type !== 'Identifier') return;
			const symbol = resolvedSymbolAt(semantic, candidate.callee.start);
			for (const name of symbol === null ? [] : semantic.bindings[symbol]!.declarations) {
				const declarator = semantic.parentOf(name);
				if (declarator?.type === 'VariableDeclarator' && declarator.init) called.add(declarator.init);
			}
		});
	return called;
}

/** The first read a `@for` collection makes, itself or through a function of the component, that a later write can move. */
export function firstReactiveCollectionRead(
	collectionNode: Node,
	state: WalkState,
): ReactiveRowRead | null {
	const scan: Scan = { state, ...rowScopeMaps(state), found: null, expressions: [] };
	for (const { source } of collectGraphDependencies(collectionNode, state))
		classifyRowRead(source, new Set(), scan);
	classifyFunctionReads([collectionNode], scan);
	return scan.found;
}

function rowScopeMaps(state: WalkState): Pick<Scan, 'bindings' | 'aliases'> {
	const shared = state.currentSharedDefinitionId ?? null;
	const component = state.currentComponentName ?? undefined;
	return {
		bindings: graphBindingMap(state.graph, shared, component),
		aliases: semanticAliasMap(state.graph, shared, component),
	};
}

type Scan = {
	readonly state: WalkState;
	readonly bindings: ReturnType<typeof graphBindingMap>;
	readonly aliases: ReturnType<typeof semanticAliasMap>;
	found: ReactiveRowRead | null;
	/** The outermost expressions the row shows, in source order. */
	readonly expressions: Node[];
};

function scanRowNode(node: Node | null | undefined, rowNames: ReadonlySet<string>, scan: Scan): void {
	if (!node || scan.found) return;

	switch (node.type) {
		// A handler runs after the render that placed it, so its reads are live
		// however the rows around it were built.
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
		case 'FunctionDeclaration':
			return;
		case 'JSXElement':
			for (const attribute of node.openingElement.attributes) scanAttribute(attribute, rowNames, scan);
			for (const child of node.children) scanRowNode(child, rowNames, scan);
			return;
		case 'JSXExpressionContainer':
			scanRowNode(node.expression, rowNames, scan);
			return;
		case 'JSXForExpression': {
			// The nested collection is read by the row around it, so the outer names
			// still bind there; only the nested body sees the nested item.
			scanRowNode(node.right, rowNames, scan);
			const nested = new Set(rowNames);
			for (const bound of [repeatItemPattern(node), node.index]) {
				const name = getIdentifierName(bound);
				if (name) nested.add(name);
			}
			scanRowNode(node.body, nested, scan);
			scanRowNode(node.empty, nested, scan);
			return;
		}
	}

	if (is.Expression(node) && node.start >= (scan.expressions.at(-1)?.end ?? 0)) scan.expressions.push(node);
	const sources = pureCompositeReadSources(node,scan.state, ROW_READ_OPTIONS);
	if (sources) {
		for (const { source } of sources) classifyRowRead(source, rowNames, scan);
		return;
	}

	for (const child of childNodes(node)) {
		// A property name is not a read of anything.
		if (isPropertyKey(node, child)) continue;
		scanRowNode(child, rowNames, scan);
	}
}

function scanAttribute(attribute: JSXAttributeItem, rowNames: ReadonlySet<string>, scan: Scan): void {
	if (isSpreadAttribute(attribute)) return scanRowNode(attribute.argument, rowNames, scan);
	const name = getIdentifierName(attribute.name);
	if (name && /^on[A-Za-z]/.test(name)) return;
	scanRowNode(unwrapExpressionContainer(attribute.value), rowNames, scan);
}

function classifyRowRead(source: string, rowNames: ReadonlySet<string>, scan: Scan): void {
	if (scan.found || !source) return;

	const [rootName] = splitStaticGraphPath(source);
	if (rootName && rowNames.has(rootName)) return;
	if (repeatRowBindsName(source, scan.state)) return;

	const resolved =
		resolveGraphPath(source, scan.bindings, scan.aliases) ??
		resolveSharedInstanceGraphPath(source, scan.state.graph, scan.state.currentComponentName);
	const kind = resolved?.binding.kind;
	if (kind !== 'state' && kind !== 'computed' && kind !== 'prop') return;

	scan.found = { source, kind };
}

function isPropertyKey(parent: Node, child: Node): boolean {
	return parent.type === 'Property' && !parent.computed && child === parent.key;
}
