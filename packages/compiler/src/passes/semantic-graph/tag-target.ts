import { getElementTagNode } from '../../ast/tsrx.ts';
import { asNodes, getIdentifierName, unwrapTypeAssertion, type AnyNode } from '../../ast/nodes.ts';
import { moduleFunctionWrites, resolvedSymbolAt } from './collect-expressions.ts';
import { staticMemberName } from './composite-reads.ts';
import type { WalkState } from './types.ts';

/** The module-level name of the component a tag's own name stands for, when a constant that holds it can be followed: `const Row = list[0]`. */
export function tagTarget(element: AnyNode, tagName: string, state: WalkState): string {
	const known = state.memberTagTargets.get(tagName);
	if (known) return known;
	const tag = getElementTagNode(element);
	return (tag && tag.type !== 'JSXMemberExpression' && componentNamed(tag, state, new Set())) || tagName;
}

/** Whether the tag names something made in the component or by the file that no component can be followed from. */
export function tagNamesValue(element: AnyNode, state: WalkState): boolean {
	const tag = getElementTagNode(element);
	return !!tag && tag.type !== 'JSXMemberExpression' && !!bindingOf(tag, state) && !componentNamed(tag, state, new Set());
}

function bindingOf(name: AnyNode, state: WalkState) {
	const semantic = state.semantic();
	const id = typeof name.start === 'number' ? resolvedSymbolAt(semantic, name.start) : null;
	return id === null ? undefined : semantic.bindings[id];
}

function componentNamed(node: AnyNode | undefined, state: WalkState, seen: Set<unknown>): string | undefined {
	const value = unwrapTypeAssertion(node);
	if (!value) return undefined;
	if (value.type === 'MemberExpression') {
		const imported = importedPart(value, state);
		return imported ?? componentNamed(entryOf(value, state), state, seen);
	}
	if (value.type !== 'Identifier' && value.type !== 'JSXIdentifier') return undefined;
	const binding = bindingOf(value, state);
	if (!binding || seen.has(binding)) return undefined;
	seen.add(binding);
	if (binding.import) return binding.name;
	if (binding.scope === state.semantic().rootScope && state.moduleComponents.has(binding.name)) return binding.name;
	return componentNamed(constantOf(binding, state), state, seen);
}

type Binding = NonNullable<ReturnType<typeof bindingOf>>;

function constantOf(binding: Binding, state: WalkState): AnyNode | undefined {
	const semantic = state.semantic();
	const declared = binding.declarations[0];
	const declarator = declared && (semantic.parentOf(declared) as unknown as AnyNode | null);
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== (declared as unknown)) return undefined;
	const declaration = semantic.parentOf(declarator as never) as unknown as AnyNode | null;
	return declaration?.kind === 'const' ? unwrapTypeAssertion(declarator.init as AnyNode | undefined) : undefined;
}

function importedPart(member: AnyNode, state: WalkState): string | undefined {
	const object = unwrapTypeAssertion(member.object as AnyNode);
	const holder = object?.type === 'Identifier' ? bindingOf(object, state) : undefined;
	return holder?.import && member.computed !== true ? `${holder.name}.${staticMemberName(member)}` : undefined;
}

// What `list[0]` or `by.card` reads, when the file writes the list or object out and nothing changes it.
function entryOf(member: AnyNode, state: WalkState): AnyNode | undefined {
	const key = staticMemberName(member);
	const object = unwrapTypeAssertion(member.object as AnyNode);
	const binding = object?.type === 'Identifier' ? bindingOf(object, state) : undefined;
	const held = binding
		? moduleFunctionWrites(state).changesValue(binding, false, true)
			? undefined
			: constantOf(binding, state)
		: object?.type === 'MemberExpression'
			? unwrapTypeAssertion(entryOf(object, state))
			: undefined;
	if (key === null) return undefined;
	if (held?.type === 'ArrayExpression') {
		const elements = held.elements as ReadonlyArray<AnyNode | null>;
		const at = Number(key);
		return elements.slice(0, at + 1).some((element) => element?.type === 'SpreadElement') ? undefined : (elements[at] ?? undefined);
	}
	if (held?.type !== 'ObjectExpression') return undefined;
	const properties = asNodes(held.properties);
	if (properties.some((property) => property.type !== 'Property' || property.computed === true)) return undefined;
	const named = properties.filter((property) => (getIdentifierName(property.key as AnyNode) ?? (property.key as AnyNode).value) === key);
	return named.at(-1)?.value as AnyNode | undefined;
}
