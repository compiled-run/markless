import type { Node } from '@markless/yuku/yuku';
import { getIdentifierName } from './nodes.ts';

/** The prop a component reads its passed-in children from. */
export const PROJECTION_PROP_NAME = 'children' as const;

export function isProjectedChildren(value: Node | undefined): boolean {
	const read = value?.type === 'MemberExpression' ? value.property : value;
	return getIdentifierName(read) === PROJECTION_PROP_NAME;
}
