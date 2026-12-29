import { walk, type Node } from '@markless/yuku/yuku';
import { isProjectedChildren } from '../../ast/projected-children.ts';
import {
	getDynamicTagExpression,
	getElementTagName,
	isHostTagName,
	isIgnorableJsxTextNode,
	isStaticTextNode,
	literalContainerText,
	moduleComponents,
	staticTextValue,
	type ElementNode,
} from '../../ast/tsrx.ts';
import { resolveImportedChildComponent } from './collect-components.ts';
import { tagNamesValue, tagTarget } from './tag-target.ts';
import type { WalkState } from './types.ts';

/** Whether what stands first and last in some markup is or may be text. */
export type TextEdges = {
	readonly start: boolean;
	readonly end: boolean;
	/** It may put nothing in the page, so its neighbours can touch. */
	readonly empty: boolean;
};

const SOLID: TextEdges = { start: false, end: false, empty: false };
const TEXT: TextEdges = { start: true, end: true, empty: false };
const NOTHING: TextEdges = { start: false, end: false, empty: true };
const UNKNOWN: TextEdges = { start: true, end: true, empty: true };

const componentsOf = new WeakMap<WalkState, ReadonlyMap<string, TextEdges | Node>>();

/** The edges of a component of this module; a component it cannot find may show text. */
export function componentTextEdges(name: string, state: WalkState): TextEdges {
	let known = componentsOf.get(state) as Map<string, TextEdges | Node> | undefined;
	if (!known) {
		known = new Map(moduleComponents(state.semantic().program).map((component) => [component.name, component.block]));
		componentsOf.set(state, known);
	}
	const found = known.get(name);
	if (!found) return UNKNOWN;
	if (!('type' in found)) return found;
	// A component that renders itself does so inside a block, which stands between comments.
	known.set(name, NOTHING);
	const edges = nodeTextEdges(found, state);
	known.set(name, edges);
	return edges;
}

/** The edges of the component an element places, read off its interface when another file declares it. */
export function placedTextEdges(element: ElementNode, tagName: string, state: WalkState): TextEdges {
	const { childComponentName, importSource } = resolveImportedChildComponent(tagTarget(element, tagName, state), state);
	if (!importSource.importSource)
		return tagNamesValue(element, state) ? UNKNOWN : componentTextEdges(childComponentName, state);
	const component = state.importedModuleInterfaces[importSource.importSource]?.render.components.find(
		(candidate) => candidate.componentName === childComponentName,
	);
	return component
		? { start: component.startsWithText === true, end: component.endsWithText === true, empty: false }
		: UNKNOWN;
}

const bareChildrenOf = new WeakMap<WalkState, Map<string, boolean>>();

/** Whether a component of this module shows its `{children}` once and with nothing of its own around them. */
export function showsBareChildren(name: string, state: WalkState): boolean {
	let known = bareChildrenOf.get(state);
	if (!known) bareChildrenOf.set(state, (known = new Map()));
	const found = known.get(name);
	if (found !== undefined) return found;
	known.set(name, false);
	const block = moduleComponents(state.semantic().program).find((component) => component.name === name)?.block;
	const bare = !!block?.render && childrenReads(block) === 1 && holdsBareChildren(block.render, state);
	known.set(name, bare);
	return bare;
}

/** As {@link showsBareChildren}, for the component an element places. */
export function placedShowsBareChildren(element: ElementNode, tagName: string, state: WalkState): boolean {
	const { childComponentName, importSource } = resolveImportedChildComponent(tagTarget(element, tagName, state), state);
	if (!importSource.importSource) return !tagNamesValue(element, state) && showsBareChildren(childComponentName, state);
	return (
		state.importedModuleInterfaces[importSource.importSource]?.render.components.find(
			(candidate) => candidate.componentName === childComponentName,
		)?.bareChildren === true
	);
}

function childrenReads(node: Node): number {
	let reads = 0;
	walk(node, {
		Identifier: (identifier) => {
			if (isProjectedChildren(identifier)) reads++;
		},
	});
	return reads;
}

function holdsBareChildren(node: Node, state: WalkState): boolean {
	if (node.type === 'JSXExpressionContainer') return isProjectedChildren(node.expression);
	if (node.type === 'JSXFragment') return node.children.some((child) => holdsBareChildren(child, state));
	if (node.type !== 'JSXElement') return false;
	const tagName = getElementTagName(node);
	if (getDynamicTagExpression(node) || !tagName || isHostTagName(tagName)) return false;
	return node.children.some((child) => holdsBareChildren(child, state)) && placedShowsBareChildren(node, tagName, state);
}

function nodeTextEdges(node: Node, state: WalkState): TextEdges {
	if (node.type === 'ExpressionStatement') return nodeTextEdges(node.expression, state);
	if (node.type === 'JSXCodeBlock') return node.render ? nodeTextEdges(node.render, state) : NOTHING;
	if (isIgnorableJsxTextNode(node)) return NOTHING;
	const text = isStaticTextNode(node) ? staticTextValue(node) : literalContainerText(node);
	if (text !== null) return text ? TEXT : NOTHING;
	if (node.type === 'JSXExpressionContainer') return node.expression.type === 'JSXEmptyExpression' ? NOTHING : TEXT;
	if (node.type === 'JSXFragment') return listTextEdges(node.children.map((child) => nodeTextEdges(child, state)));
	if (node.type === 'JSXForExpression') return NOTHING;
	// A block the build's target decides leaves its chosen part without comments around it.
	if (node.type === 'JSXIfExpression') return state.foldedIfs.has(node) ? UNKNOWN : SOLID;
	if (node.type === 'JSXSwitchExpression' || node.type === 'JSXTryExpression') return SOLID;
	if (node.type !== 'JSXElement') return NOTHING;
	const tagName = getElementTagName(node);
	return getDynamicTagExpression(node) || !tagName || isHostTagName(tagName)
		? SOLID
		: placedTextEdges(node, tagName, state);
}

function listTextEdges(edges: ReadonlyArray<TextEdges>): TextEdges {
	const reaches = (side: 'start' | 'end', from: ReadonlyArray<TextEdges>): boolean => {
		for (const edge of from) {
			if (edge[side]) return true;
			if (!edge.empty) return false;
		}
		return false;
	};
	return {
		start: reaches('start', edges),
		end: reaches('end', [...edges].reverse()),
		empty: edges.every((edge) => edge.empty),
	};
}
