import type { SemanticSharedReturnProperty } from '../../artifacts.ts';
import { moduleSemantics } from './shared-ast.ts';

/** Whether calling this method changes what its `shared()` holds, so a page calls it for that and not for a value. */
export function methodWritesState(
	method: Extract<SemanticSharedReturnProperty, { readonly kind: 'method' }>,
): boolean {
	const held = new Set(method.factoryLocals);
	if (held.size === 0) return false;
	const semantics = moduleSemantics(`({${method.source}})`, 'markless-shared-method.ts');
	return semantics.references.some(({ node, isWrite, binding }) => {
		if (node.type !== 'Identifier' || binding || !held.has(node.name)) return false;
		if (isWrite) return true;
		let target = node as typeof node | NonNullable<ReturnType<typeof semantics.parentOf>>;
		for (let parent = semantics.parentOf(target); parent; parent = semantics.parentOf(target)) {
			if (parent.type === 'MemberExpression' && parent.object === target) target = parent;
			else
				return (
					(parent.type === 'AssignmentExpression' && parent.left === target) ||
					(parent.type === 'UpdateExpression' && parent.argument === target)
				);
		}
		return false;
	});
}
