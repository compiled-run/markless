import type { Node } from '@markless/yuku/yuku';
import { staticKey } from '../../ast/nodes.ts';
import type { SemanticComponentPropDeclaration } from '../../artifacts.ts';
import { bindingDeclaredAt, usedAs, type ModuleSemantics } from './shared-ast.ts';

export type ServerOnlyPropReads = {
	readonly reads: ReadonlyArray<string>;
	readonly wholeRead?: true;
};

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
		const binding = start === undefined ? undefined : bindingDeclaredAt(semantic, start);
		if (!binding) {
			whole = true;
			continue;
		}
		for (const reference of binding.references) {
			const { node } = reference;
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

// The static member keys read off a value, or null when it goes where no member read can be named.
function membersReadOff(semantic: ModuleSemantics, node: Node): ReadonlyArray<string> | null {
	const { value, parent } = usedAs(semantic, node);
	if (parent?.type === 'MemberExpression' && parent.object === value) {
		const key = staticKey(parent.property, parent.computed);
		return key === null ? null : [key];
	}
	if (
		parent?.type !== 'VariableDeclarator' ||
		parent.init !== value ||
		parent.id.type !== 'ObjectPattern'
	)
		return null;
	const keys: string[] = [];
	for (const property of parent.id.properties) {
		const key =
			property.type === 'Property' ? staticKey(property.key, property.computed) : null;
		if (key === null) return null;
		keys.push(key);
	}
	return keys;
}
