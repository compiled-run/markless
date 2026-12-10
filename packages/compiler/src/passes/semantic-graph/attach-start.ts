import { PROTOCOL_VISIBLE_EVENT_NAME } from '@markless/serializer';
import { isEventAttribute } from '../../ast/events.ts';
import { asNodes, getIdentifierName, walkNode, type AnyNode } from '../../ast/nodes.ts';
import {
	getElementAttributes,
	getElementTagName,
	isHostTagName,
	isSpreadAttribute,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import { PROJECTION_PROP_NAME } from '../public-render/shared-seed-pass.ts';
import { attachHostHiddenDiagnostic } from './diagnostics.ts';
import type { WalkState } from './types.ts';

// A component, a spread or projected children inside could carry the starting handler, so each keeps today's start.
export function collectAttachDefaultStart(
	node: AnyNode,
	hostNodeId: string,
	tagName: string,
	state: WalkState,
): void {
	const hidden = literalHiddenReason(node);
	if (hidden) state.hiddenHostIds.add(hostNodeId);
	const attach = getElementAttributes(node).find(
		(attribute) =>
			!isSpreadAttribute(attribute) &&
			getIdentifierName(attribute.name as AnyNode | undefined) === 'attach',
	);
	const value = unwrapExpressionContainer(attach?.value as AnyNode | undefined);
	if (!value || mayStartAttach(node)) return;
	const hiddenBy =
		hidden ?? (hiddenAncestor(hostNodeId, state) ? 'an element around it is drawn hidden' : null);
	if (hiddenBy) {
		state.graph.diagnostics.push(attachHostHiddenDiagnostic(tagName, value, hiddenBy, state));
		return;
	}
	// Starts when the element is on screen, exactly as an empty onVisible on it would, and loads no handler.
	state.graph.events.push({
		id: `event:${state.nextEventId++}`,
		hostNodeId,
		eventName: PROTOCOL_VISIBLE_EVENT_NAME,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		handlerParameters: [],
		hasSyncPolicyCandidate: false,
	});
}

function hiddenAncestor(hostNodeId: string, state: WalkState): boolean {
	for (let at = state.hostParents.get(hostNodeId); at; at = state.hostParents.get(at))
		if (state.hiddenHostIds.has(at)) return true;
	return false;
}

// Only a literal the page can never change counts; a bound `hidden` or style may show the element later.
function literalHiddenReason(node: AnyNode): string | null {
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) continue;
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
		const value = unwrapExpressionContainer(attribute.value as AnyNode | undefined);
		if (name === 'hidden' && (!attribute.value || isLiteral(value, (literal) => literal !== false)))
			return 'it has the hidden attribute';
		if (name === 'style' && value?.type === 'ObjectExpression')
			for (const property of asNodes(value.properties)) {
				const key = property.key as AnyNode | undefined;
				const keyName = getIdentifierName(key) ?? (key?.type === 'Literal' ? key.value : null);
				if (keyName === 'display' && isLiteral(property.value as AnyNode, (literal) => literal === 'none'))
					return "its style sets display: 'none'";
			}
	}
	return null;
}

function isLiteral(node: AnyNode | undefined, test: (value: unknown) => boolean): boolean {
	return node?.type === 'Literal' && test(node.value);
}

function mayStartAttach(root: AnyNode): boolean {
	let starts = false;
	walkNode(root, (node) => {
		if (starts) return;
		if (node.type === 'JSXExpressionContainer') {
			starts = isProjectedChildren(node.expression as AnyNode | undefined);
			return;
		}
		if (node.type !== 'Element' && node.type !== 'JSXElement') return;
		const tagName = getElementTagName(node);
		if (tagName && !isHostTagName(tagName)) {
			starts = true;
			return;
		}
		starts = asNodes(getElementAttributes(node)).some((attribute) => {
			if (isSpreadAttribute(attribute)) return true;
			const name = getIdentifierName(attribute.name as AnyNode | undefined);
			return !!name && isEventAttribute(name);
		});
	});
	return starts;
}

export function isProjectedChildren(value: AnyNode | undefined): boolean {
	if (!value) return false;
	if (getIdentifierName(value) === PROJECTION_PROP_NAME) return true;
	return (
		value.type === 'MemberExpression' &&
		getIdentifierName(value.property as AnyNode | undefined) === PROJECTION_PROP_NAME
	);
}
