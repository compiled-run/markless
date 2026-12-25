import { PROTOCOL_IDLE_EVENT_NAME, PROTOCOL_VISIBLE_EVENT_NAME } from '@markless/serializer';
import { isEventAttribute, normalizeEventName } from '../../ast/events.ts';
import { getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { getElementAttributes, isSpreadAttribute, unwrapExpressionContainer } from '../../ast/tsrx.ts';
import { PROJECTION_PROP_NAME } from '../public-render/shared-seed-pass.ts';
import type { WalkState } from './types.ts';

// A spread on the host may carry onVisible or onIdle, so it keeps the start its spread gives.
export function collectAttachDefaultStart(node: AnyNode, hostNodeId: string, state: WalkState): void {
	let attach: AnyNode | undefined;
	for (const attribute of getElementAttributes(node)) {
		if (isSpreadAttribute(attribute)) return;
		const name = getIdentifierName(attribute.name as AnyNode | undefined);
		if (!name) continue;
		if (name === 'attach') attach = unwrapExpressionContainer(attribute.value as AnyNode | undefined);
		else if (isEventAttribute(name)) {
			const eventName = normalizeEventName(name);
			if (eventName === PROTOCOL_IDLE_EVENT_NAME || eventName === PROTOCOL_VISIBLE_EVENT_NAME) return;
		}
	}
	if (!attach) return;
	// Starts once the page is idle, exactly as an empty onIdle on it would, and loads no handler.
	state.graph.events.push({
		id: `event:${state.nextEventId++}`,
		hostNodeId,
		eventName: PROTOCOL_IDLE_EVENT_NAME,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		handlerParameters: [],
		hasSyncPolicyCandidate: false,
	});
}

export function isProjectedChildren(value: AnyNode | undefined): boolean {
	if (!value) return false;
	if (getIdentifierName(value) === PROJECTION_PROP_NAME) return true;
	return (
		value.type === 'MemberExpression' &&
		getIdentifierName(value.property as AnyNode | undefined) === PROJECTION_PROP_NAME
	);
}
