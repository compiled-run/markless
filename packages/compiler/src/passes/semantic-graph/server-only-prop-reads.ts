import { asNodes, unwrapTypeAssertion, type AnyNode } from '../../ast/nodes.ts';
import type { SemanticComponentPropDeclaration } from '../../artifacts.ts';
import type { ModuleSemantics } from './shared-ast.ts';

export type ServerOnlyPropReads = {
	readonly reads: ReadonlyArray<string>;
	readonly wholeRead?: true;
};

type Binding = ModuleSemantics['bindings'][number];

/** The members of a server-only prop a component's code reads, from the analyzer's references to each binding that holds the prop. */
export function serverOnlyPropReads(
	semantic: ModuleSemantics,
	declarations: ReadonlyArray<SemanticComponentPropDeclaration>,
	propName: string,
): ServerOnlyPropReads {
	const reads = new Set<string>();
	let whole = false;
	const record = (keys: ReadonlyArray<string> | null) => {
		if (keys === null) whole = true;
		else for (const key of keys) reads.add(key);
	};
	for (const declaration of declarations) {
		const [first, member] = declaration.propPath;
		if (first !== undefined && first !== propName) continue;
		if (member !== undefined) {
			reads.add(member);
			continue;
		}
		const start = declaration.sourceSpan?.start;
		const binding = bindingDeclaredAt(semantic, start);
		if (!binding) {
			whole = true;
			continue;
		}
		for (const reference of binding.references) {
			const node = reference.node as unknown as AnyNode;
			if (reference.inTypePosition || node.start === start) continue;
			if (reference.isWrite) whole = true;
			else if (first === propName) record(membersReadOff(semantic, node));
			else {
				// The whole props object: only a read of the prop itself matters.
				const { value, parent } = usedAs(semantic, node);
				const props = membersReadOff(semantic, node);
				if (props === null) whole = true;
				else if (!props.includes(propName)) continue;
				else if (parent?.type === 'MemberExpression' && parent.object === value)
					record(membersReadOff(semantic, parent));
				else whole = true;
			}
		}
	}
	return { reads: [...reads].sort(), ...(whole ? { wholeRead: true as const } : {}) };
}

function bindingDeclaredAt(
	semantic: ModuleSemantics,
	start: number | undefined,
): Binding | undefined {
	if (start === undefined) return undefined;
	return semantic.bindings.find((binding) => binding.declarations[0]?.start === start);
}

// Casts and parentheses around a value leave it the same value.
function usedAs(
	semantic: ModuleSemantics,
	node: AnyNode,
): { readonly value: AnyNode; readonly parent: AnyNode | null } {
	let value = node;
	let parent = semantic.parentOf(value as never) as unknown as AnyNode | null;
	while (parent && unwrapTypeAssertion(parent) !== parent && parent.expression === value) {
		value = parent;
		parent = semantic.parentOf(value as never) as unknown as AnyNode | null;
	}
	return { value, parent };
}

// The static member keys read off a value, or null when it goes where no member read can be named.
function membersReadOff(semantic: ModuleSemantics, node: AnyNode): ReadonlyArray<string> | null {
	const { value, parent } = usedAs(semantic, node);
	if (parent?.type === 'MemberExpression' && parent.object === value) {
		const key = staticMemberKey(parent);
		return key === null ? null : [key];
	}
	const pattern = parent?.id as AnyNode | undefined;
	if (
		parent?.type !== 'VariableDeclarator' ||
		parent.init !== value ||
		pattern?.type !== 'ObjectPattern'
	)
		return null;
	const keys: string[] = [];
	for (const property of asNodes(pattern.properties)) {
		const key = property.type === 'Property' ? propertyKey(property) : null;
		if (key === null) return null;
		keys.push(key);
	}
	return keys;
}

function staticMemberKey(member: AnyNode): string | null {
	const property = member.property as AnyNode | undefined;
	if (!property) return null;
	if (member.computed !== true)
		return property.type === 'Identifier' ? (property.name as string) : null;
	return literalString(property);
}

function propertyKey(property: AnyNode): string | null {
	const key = property.key as AnyNode | undefined;
	if (!key) return null;
	if (property.computed !== true && key.type === 'Identifier') return key.name as string;
	return literalString(key);
}

function literalString(node: AnyNode): string | null {
	return (node.type === 'Literal' || node.type === 'StringLiteral') &&
		typeof node.value === 'string'
		? node.value
		: null;
}
