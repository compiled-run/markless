import type { Node } from '@markless/yuku/yuku';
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
