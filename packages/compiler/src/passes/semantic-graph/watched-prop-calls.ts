import type { Node } from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import { staticKey } from '../../ast/nodes.ts';
import type { SemanticComponentPropDeclaration, ServerOnlyProp } from '../../artifacts.ts';
import { bindingDeclaredAt, constInitializer, usedAs, type ModuleSemantics } from './shared-ast.ts';

/** Whether a component's code makes a call its host watches; a value that goes where it cannot be followed counts as one. */
export function makesWatchedCall(
	semantic: ModuleSemantics,
	declarations: ReadonlyArray<SemanticComponentPropDeclaration>,
	propName: string,
	{ path, methods, names }: NonNullable<ServerOnlyProp['watchedCalls']>,
): boolean {
	const steps = [propName, ...path];
	const followed = new Set<number>();

	// `depth`: how many of the steps lead to the value.
	const heldAt = (start: number, depth: number): boolean => {
		if (followed.has(start)) return false;
		followed.add(start);
		const binding = bindingDeclaredAt(semantic, start);
		if (!binding) return true;
		return binding.references.some(
			({ node, inTypePosition, isWrite }) =>
				!inTypePosition && node.start !== start && (isWrite || usedIn(node, depth)),
		);
	};
	const takenBy = (pattern: Node, depth: number): boolean => {
		if (pattern.type === 'Identifier') return heldAt(pattern.start, depth);
		if (pattern.type === 'AssignmentPattern') return takenBy(pattern.left, depth);
		if (pattern.type !== 'ObjectPattern' || depth === steps.length) return true;
		return pattern.properties.some((property) => {
			const key =
				property.type === 'Property' ? staticKey(property.key, property.computed) : null;
			if (key === null || property.type !== 'Property') return true;
			return key === steps[depth] && takenBy(property.value, depth + 1);
		});
	};
	const usedIn = (node: Node, depth: number): boolean => {
		const { value, parent } = usedAs(semantic, node, true);
		if (parent?.type === 'ExpressionStatement') return false;
		if (parent?.type === 'VariableDeclarator' && parent.init === value)
			return takenBy(parent.id, depth);
		if (parent?.type !== 'MemberExpression' || parent.object !== value) return true;
		const key = staticKey(parent.property, parent.computed);
		if (key === null) return true;
		if (depth < steps.length) return key === steps[depth] && usedIn(parent, depth + 1);
		return methods.includes(key) && !callsWithOtherName(parent);
	};
	const callsWithOtherName = (method: Node): boolean => {
		const { value, parent } = usedAs(semantic, method, true);
		if (parent?.type !== 'CallExpression' || parent.callee !== value) return false;
		const name = parent.arguments[0] && writtenText(semantic, parent.arguments[0]);
		return name !== undefined && !names.includes(name.toLowerCase());
	};

	return declarations.some((declaration) => {
		const depth = declaration.propPath.length;
		if (declaration.propPath.some((key, index) => index < steps.length && key !== steps[index]))
			return false;
		const start = declaration.sourceSpan?.start;
		return depth > steps.length || start === undefined || heldAt(start, depth);
	});
}

function writtenText(semantic: ModuleSemantics, argument: Node): string | undefined {
	const written = unwrap(argument);
	if (is.StringLiteral(written)) return written.value;
	if (written.type !== 'Identifier') return undefined;
	const binding = semantic.bindingOf(written);
	const held = binding && constInitializer(binding, semantic);
	const text = held && unwrap(held);
	return is.StringLiteral(text) ? text.value : undefined;
}
