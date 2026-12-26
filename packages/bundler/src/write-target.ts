import type { Node, SourceFile } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';

/** Whether code writes to `node`: assigns, updates or deletes it, or fills it by destructuring or a loop. */
export function isWriteTarget(file: SourceFile, node: Node): boolean {
	let target = node;
	let parent = file.parentOf(target);
	while (is.Wrapper(parent) || parent?.type === 'ChainExpression') {
		target = parent;
		parent = file.parentOf(target);
	}
	switch (parent?.type) {
		case 'UpdateExpression':
		case 'ArrayPattern':
		case 'RestElement':
			return true;
		case 'AssignmentExpression':
		case 'AssignmentPattern':
		case 'ForInStatement':
		case 'ForOfStatement':
			return parent.left === target;
		case 'UnaryExpression':
			return parent.operator === 'delete';
		case 'Property':
			return parent.value === target && file.parentOf(parent)?.type === 'ObjectPattern';
		default:
			return false;
	}
}
