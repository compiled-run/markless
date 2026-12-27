import type { Expression, MemberExpression, Node } from '@markless/yuku/yuku';
import { getElementTagNode, type ElementNode } from '../../ast/tsrx.ts';
import { memberKey, propertyKey, unwrapTypeAssertion } from '../../ast/nodes.ts';
import { moduleFunctionWrites, resolvedSymbolAt } from './collect-expressions.ts';
import { constInitializer, type ModuleBinding } from './shared-ast.ts';
import type { WalkState } from './types.ts';

/** The module-level name of the component a tag's own name stands for, when a constant that holds it can be followed: `const Row = list[0]`. */
export function tagTarget(element: ElementNode, tagName: string, state: WalkState): string {
	const known = state.memberTagTargets.get(tagName);
	if (known) return known;
	const tag = getElementTagNode(element);
	return (tag.type === 'JSXIdentifier' && componentNamed(tag, state, new Set())) || tagName;
}

/** Whether the tag names something made in the component or by the file that no component can be followed from. */
export function tagNamesValue(element: ElementNode, state: WalkState): boolean {
	const tag = getElementTagNode(element);
	return tag.type === 'JSXIdentifier' && !!bindingOf(tag, state) && !componentNamed(tag, state, new Set());
}

function bindingOf(name: Node, state: WalkState): ModuleBinding | undefined {
	const semantic = state.semantic();
	const id = resolvedSymbolAt(semantic, name.start);
	return id === null ? undefined : semantic.bindings[id];
}

function componentNamed(
	node: Node | null | undefined,
	state: WalkState,
	seen: Set<ModuleBinding>,
): string | undefined {
	const value = unwrapTypeAssertion(node);
	if (value?.type === 'MemberExpression')
		return importedPart(value, state) ?? componentNamed(entryOf(value, state), state, seen);
	if (value?.type !== 'Identifier' && value?.type !== 'JSXIdentifier') return undefined;
	const binding = bindingOf(value, state);
	if (!binding || seen.has(binding)) return undefined;
	seen.add(binding);
	const { rootScope } = state.semantic();
	if (binding.import || (binding.scope === rootScope && state.moduleComponents.has(binding.name)))
		return binding.name;
	return componentNamed(constInitializer(binding, state.semantic()), state, seen);
}

function importedPart(member: MemberExpression, state: WalkState): string | undefined {
	const object = unwrapTypeAssertion(member.object);
	const holder = object.type === 'Identifier' ? bindingOf(object, state) : undefined;
	return holder?.import && !member.computed ? `${holder.name}.${memberKey(member)}` : undefined;
}

// What `list[0]` or `by.card` reads, when the file writes the list or object out and nothing changes it.
function entryOf(member: MemberExpression, state: WalkState): Expression | undefined {
	const key = memberKey(member);
	const held = key === null ? undefined : unwrapTypeAssertion(writtenOut(member.object, state));
	if (held?.type === 'ArrayExpression') {
		const at = Number(key);
		if (held.elements.slice(0, at).some((entry) => entry?.type === 'SpreadElement')) return undefined;
		const element = held.elements[at];
		return element?.type === 'SpreadElement' ? undefined : (element ?? undefined);
	}
	if (held?.type !== 'ObjectExpression') return undefined;
	let found: Expression | undefined;
	for (const property of held.properties) {
		if (property.type !== 'Property' || property.computed) return undefined;
		if (propertyKey(property) === key) found = property.value;
	}
	return found;
}

function writtenOut(holder: Expression, state: WalkState): Expression | null | undefined {
	const object = unwrapTypeAssertion(holder);
	if (object.type === 'MemberExpression') return entryOf(object, state);
	const binding = object.type === 'Identifier' ? bindingOf(object, state) : undefined;
	return binding && !moduleFunctionWrites(state).changesValue(binding, false, true)
		? constInitializer(binding, state.semantic())
		: undefined;
}
