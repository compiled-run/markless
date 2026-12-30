import type { JSXForExpression } from '@markless/yuku';
import type { Identifier, JSXElement, Node } from '@markless/yuku/yuku';
import {
	childNodes,
	getIdentifierName,
	isFunctionExpressionNode,
	isFunctionNode,
	unwrapTypeAssertion,
} from '../../ast/nodes.ts';
import {
	getElementTagName,
	isHostTagName,
	isSpreadAttribute,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import {
	joinReadSources,
	mintTemplateExpressionComputed,
	pureCompositeReadSources,
	type GraphReadSource,
} from './composite-reads.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import {
	collectDefinitionReads,
	inlineRenderLocals,
	namesBodyFunction,
	readsServerOnlyProp,
	writesOutside,
} from './render-local-inline.ts';
import { splitStaticGraphPath } from '../../artifact-helpers/graph-paths.ts';
import { rowChildHandlerName } from './handler-props.ts';
import type { SemanticKeyedRepeat } from '../../artifacts.ts';
import type { WalkState } from './types.ts';
import { aliasedItemPath } from './repeat-item-binding.ts';

// Row handlers take their item from the repeat's graph node, so an off-graph collection
// they sit under is lifted into a synthetic computed when the browser can recompute it.
export type RowHandlerCollection =
	| { readonly kind: 'no-row-handlers' | 'writes-row-item' }
	| { readonly kind: 'lifted'; readonly graphNodeId: string }
	| { readonly kind: 'unliftable'; readonly handlerName: string; readonly reason: UnwiredReason };

export type UnwiredReason =
	| { readonly kind: 'nested'; readonly enclosingItemName: string }
	| { readonly kind: 'render-local'; readonly name: string }
	| { readonly kind: 'opaque' };

export function enclosingKeyedRepeat(state: WalkState): SemanticKeyedRepeat | undefined {
	const enclosingId = state.currentKeyedRepeatScopeIds.at(-1);
	return enclosingId
		? state.graph.keyedRepeats.find((repeat) => repeat.id === enclosingId)
		: undefined;
}

// `group.items` (or `group` itself) inside `@for (const group of ...)`: each enclosing row reads its own rows.
export function enclosingRowItemPath(
	collectionSource: string,
	enclosing: SemanticKeyedRepeat,
): ReadonlyArray<string> | null {
	const [root, ...path] = splitStaticGraphPath(collectionSource);
	if (root === enclosing.itemName) return path;
	const aliased = aliasedItemPath(enclosing.itemAliases, collectionSource);
	return aliased?.length ? aliased : null;
}

// Each enclosing row wires its own instance of a nested repeat, found through the enclosing
// row, so a nested repeat whose enclosing rows have no record cannot be wired at all.
export function nestedRowHandlers(
	forNode: JSXForExpression,
	enclosing: SemanticKeyedRepeat,
): RowHandlerCollection | null {
	if (enclosing.collectionGraphNodeId || enclosing.enclosingItemPath) return null;
	const handlerName = firstRowHandlerName(forNode.body);
	return handlerName
		? {
				kind: 'unliftable',
				handlerName,
				reason: { kind: 'nested', enclosingItemName: enclosing.itemName },
			}
		: null;
}

export function liftRowHandlerCollection(
	forNode: JSXForExpression,
	collectionNode: Node,
	itemName: string,
	state: WalkState,
): RowHandlerCollection {
	const handlerName =
		firstRowHandlerName(forNode.body) ?? rowChildHandlerName(forNode, itemName, state);
	if (!handlerName) {
		// A row-bound element() handle walks the repeat's rows, and a row's attach starts per row, so both need a graph collection too.
		if (!rowHostBinds(forNode.body, 'el') && !rowHostBinds(forNode.body, 'attach'))
			return { kind: 'no-row-handlers' };
		const lifted = liftStaticCollection(forNode, collectionNode, itemName, state);
		return lifted.kind === 'lifted' ? lifted : { kind: 'no-row-handlers' };
	}
	const lifted = liftStaticCollection(forNode, collectionNode, itemName, state);
	return lifted.kind === 'unliftable' ? { ...lifted, handlerName } : lifted;
}

export type LiftedCollection =
	| { readonly kind: 'writes-row-item' }
	| { readonly kind: 'lifted'; readonly graphNodeId: string }
	| { readonly kind: 'unliftable'; readonly reason: UnwiredReason };

const COLLECTION_READ_OPTIONS = {
	methodCalls: true,
	literalBranches: true,
	arrowArguments: true,
	workedOutMembers: true,
} as const;

// An off-graph collection as a synthetic computed, so its rows get the records a graph-backed repeat's rows get.
export function liftStaticCollection(
	forNode: JSXForExpression,
	collectionNode: Node,
	itemName: string,
	state: WalkState,
): LiftedCollection {
	// Writing into a plain array's row has no graph element to land on; the symbol
	// modules pass already refuses that, naming the row rather than a lifted node.
	if (writesItem(forNode.body, itemName, forNode, state)) return { kind: 'writes-row-item' };
	const collection = unwrapTypeAssertion(collectionNode);
	const inlined = inlineRenderLocals(collection, state, { inlineFunctions: namesBodyFunction(collection, state) });
	if (inlined.kind !== 'inlined')
		return {
			kind: 'unliftable',
			reason:
				inlined.kind === 'row-item'
					? { kind: 'nested', enclosingItemName: inlined.name }
					: { kind: 'render-local', name: inlined.name },
		};
	if (inlined.definitions.some((definition) => writesOutside(definition, state)))
		return { kind: 'unliftable', reason: { kind: 'opaque' } };
	// Rows of a server-only prop behind a cast stay with the server, as its text does.
	const throughTypeAssertions = !collectGraphDependencies(collection, state).some((dependency) =>
		readsServerOnlyProp(dependency, state),
	);
	// A collection spelled with body locals reads what their definitions read.
	const readSources =
		inlined.definitions.length === 0
			? (pureCompositeReadSources(collection, state, { ...COLLECTION_READ_OPTIONS, throughTypeAssertions }) ??
				dependencySources([collection], state))
			: dependencySources([collection, ...inlined.definitions], state);
	const lifted = mintTemplateExpressionComputed(
		inlined.source,
		readSources,
		state,
		undefined,
		true,
	);
	if (lifted)
		for (const definition of new Set(inlined.definitions))
			if (isFunctionNode(definition)) collectDefinitionReads(definition, state);
	return lifted
		? { kind: 'lifted', graphNodeId: lifted.graphNodeId }
		: { kind: 'unliftable', reason: { kind: 'opaque' } };
}

function dependencySources(
	nodes: ReadonlyArray<Node>,
	state: WalkState,
): ReadonlyArray<GraphReadSource> {
	return joinReadSources(nodes.map((node) => collectGraphDependencies(node, state)))!;
}

/** The name of the first attribute with a value on a host element of the row that `matches`. */
function rowHostAttribute(node: Node, matches: (name: string) => boolean): string | null {
	if (isFunctionExpressionNode(node)) return null;
	if (node.type === 'JSXElement') {
		const own = hostAttributeNames(node).find(matches);
		if (own) return own;
	}
	for (const child of node.type === 'JSXElement' ? node.children : childNodes(node)) {
		const found = rowHostAttribute(child, matches);
		if (found) return found;
	}
	return null;
}

function hostAttributeNames(element: JSXElement): string[] {
	const tagName = getElementTagName(element);
	if (!tagName || !isHostTagName(tagName)) return [];
	return element.openingElement.attributes.flatMap((attribute) => {
		if (isSpreadAttribute(attribute) || !unwrapExpressionContainer(attribute.value)) return [];
		return getIdentifierName(attribute.name) ?? [];
	});
}

const firstRowHandlerName = (body: Node) => rowHostAttribute(body, (name) => /^on[A-Z]/.test(name));

const rowHostBinds = (body: Node, attribute: 'el' | 'attach') =>
	rowHostAttribute(body, (name) => name === attribute) !== null;

function writesItem(node: Node, name: string, forNode: JSXForExpression, state: WalkState): boolean {
	const target =
		node.type === 'AssignmentExpression'
			? node.left
			: node.type === 'UpdateExpression'
				? node.argument
				: null;
	const root = target && rootIdentifier(target);
	if (root && root.name === name && namesItemOf(forNode, root, state)) return true;
	if (node.type === 'JSXElement')
		for (const attribute of node.openingElement.attributes)
			if (!isSpreadAttribute(attribute) && attribute.value && writesItem(attribute.value, name, forNode, state))
				return true;
	return childNodes(node).some((child) => writesItem(child, name, forNode, state));
}

// A variable of a handler may have the name of the row's item.
function namesItemOf({ left }: JSXForExpression, name: Identifier, state: WalkState): boolean {
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, name.start);
	const declared = symbolId === null ? undefined : semantic.bindings[symbolId]!.declarations[0];
	return !declared || (declared.start >= left.start && declared.end <= left.end);
}

function rootIdentifier(node: Node): Identifier | null {
	let current = unwrapTypeAssertion(node);
	while (current.type === 'MemberExpression') current = unwrapTypeAssertion(current.object);
	return current.type === 'Identifier' ? current : null;
}
