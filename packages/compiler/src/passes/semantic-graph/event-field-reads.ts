import { protocolGlobalEvent } from '@markless/serializer/protocol-global-events';
import {
	FIELD_PROPERTIES,
	type FieldProperty,
	type FieldReads,
} from '@markless/web/fns/field-properties';
import { asNodes, getIdentifierName, unwrapTypeAssertion, type AnyNode } from '../../ast/nodes.ts';
import { isFunctionNode } from './handler-returns-promise.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import type { WalkState } from './types.ts';

type Binding = ModuleSemantics['bindings'][number];
type Reads = Set<FieldProperty>;

export const FIELD_TAGS: ReadonlySet<string> = new Set(['input', 'textarea', 'select']);
// The browser raises these on a field for every edit, so a handler that hands the event on is taken to read it.
const EDIT_EVENTS = new Set(['input', 'change']);
export const FOCUSED_FIELD_EVENTS: ReadonlySet<string> = new Set([
	...EDIT_EVENTS,
	'beforeinput',
	'keydown',
	'keypress',
	'keyup',
	'paste',
]);
// Raised at the form itself, whose value never changes under the visitor.
const FORM_EVENTS: ReadonlySet<string> = new Set(['submit', 'reset', 'formdata']);
const HANDED_ON: ReadonlyArray<FieldProperty> = ['value', 'checked'];
// The value stays inside the expression: a test, a comparison or a discarded result.
const KEEPS_VALUE = new Set<unknown>([
	'BinaryExpression',
	'ExpressionStatement',
	'IfStatement',
	'UnaryExpression',
	'WhileStatement',
]);

/**
 * The properties of the event's own form field that a handler reads or writes: through `event.target` or
 * `event.currentTarget`, a local that holds one, or an `element()` handle while the field has focus.
 * Later typing changes them before a handler whose code arrives late has run.
 */
export function eventFieldReads(
	semantic: ModuleSemantics,
	handler: AnyNode,
	eventName: string,
	hostTagName?: string,
): ReadonlyArray<FieldProperty> {
	const reads: Reads = new Set();
	// What a component calls its own callback with need not be an event, so only a member read says it is one.
	const handOn = () => {
		if (hostTagName !== undefined && EDIT_EVENTS.has(eventName))
			for (const property of HANDED_ON) reads.add(property);
	};
	if (!isFunctionNode(handler)) {
		handOn();
		return [...reads];
	}
	const hostMayBeField = hostTagName === undefined || FIELD_TAGS.has(hostTagName);
	const seen = new Set<Binding>();

	const eachUse = (name: AnyNode, use: (node: AnyNode) => void) => {
		const binding = bindingDeclaredAt(semantic, name.start as number);
		if (!binding || seen.has(binding)) return;
		seen.add(binding);
		for (const reference of binding.references)
			if (!reference.inTypePosition && !reference.isWrite)
				use(reference.node as unknown as AnyNode);
	};
	const property = (name: string | null) => {
		if (name === null) handOn();
		else if ((FIELD_PROPERTIES as ReadonlyArray<string>).includes(name))
			reads.add(name as FieldProperty);
	};
	// A pattern or a name that takes a value: destructured members, or the value under another name.
	const taken = (
		pattern: AnyNode | undefined,
		member: (name: string | null, into: AnyNode) => void,
		use: (node: AnyNode) => void,
	) => {
		if (pattern?.type === 'AssignmentPattern') pattern = pattern.left as AnyNode;
		if (pattern?.type === 'Identifier') return eachUse(pattern, use);
		if (pattern?.type !== 'ObjectPattern') return handOn();
		for (const entry of asNodes(pattern.properties)) {
			if (entry.type !== 'Property') handOn();
			else
				member(
					entry.computed ? null : keyName(entry.key as AnyNode),
					entry.value as AnyNode,
				);
		}
	};
	const used = (
		node: AnyNode,
		member: (name: string | null, at: AnyNode) => void,
		destructured: (name: string | null, into: AnyNode) => void,
		use: (node: AnyNode) => void,
	) => {
		const { value, parent } = usedAs(semantic, node);
		if (parent?.type === 'MemberExpression' && parent.object === value)
			return member(memberKey(parent), parent);
		if (parent?.type === 'VariableDeclarator' && parent.init === value)
			return taken(parent.id as AnyNode, destructured, use);
		if (parent?.type === 'CallExpression') {
			const called = functionNamed(semantic, parent.callee as AnyNode);
			const given = called && asNodes(called.params)[asNodes(parent.arguments).indexOf(value)];
			if (given && given.type !== 'RestElement') return taken(given, destructured, use);
		}
		if (parent && !KEEPS_VALUE.has(parent.type)) handOn();
	};

	const fieldMember = (name: string | null) => property(name);
	const fieldUse = (node: AnyNode): void => used(node, fieldMember, fieldMember, fieldUse);
	const holdsField = (name: string | null) =>
		name === 'target' || (name === 'currentTarget' && hostMayBeField);
	const eventTaken = (name: string | null, into: AnyNode) => {
		if (holdsField(name)) taken(into, fieldMember, fieldUse);
	};
	const eventUse = (node: AnyNode): void =>
		used(node, (name, at) => holdsField(name) && fieldUse(at), eventTaken, eventUse);

	const event = asNodes(handler.params)[0];
	if (event) taken(event, eventTaken, eventUse);
	const spans = FOCUSED_FIELD_EVENTS.has(eventName) ? reachedFunctionSpans(semantic, handler as Span) : [];
	for (const span of spans)
		for (const reference of referencesWithin(semantic, span)) {
			const node = reference.node as unknown as AnyNode;
			if (reference.binding && holdsElementHandle(semantic, reference.binding)) {
				const { value, parent } = usedAs(semantic, node);
				if (parent?.type === 'MemberExpression' && parent.object === value)
					property(memberKey(parent));
			}
		}
	return [...reads].sort();
}

/** `async` is set on a function another one names. */
type Span = { readonly start: number; readonly end: number; readonly async?: boolean };

function referencesWithin(semantic: ModuleSemantics, span: Span) {
	return semantic.references.filter(
		({ node }) => node.start >= span.start && node.end <= span.end,
	);
}

/** A handler's own code and that of each function of this file it names, directly or through another. */
export function reachedFunctionSpans(semantic: ModuleSemantics, handler: Span): ReadonlyArray<Span> {
	const spans: Span[] = [handler];
	for (const span of spans)
		for (const { node } of referencesWithin(semantic, span)) {
			const named = functionNamed(semantic, node as unknown as AnyNode) as Span | null;
			if (named && !spans.some((seen) => seen.start <= named.start && named.end <= seen.end)) spans.push(named);
		}
	return spans;
}

/** Whether a handler's own run always makes the assignment whose target starts at `target`. */
export function writesEachRun(semantic: ModuleSemantics, handler: Span, target: number): boolean {
	const parentOf = (node: unknown) => semantic.parentOf(node as never) as unknown as AnyNode | null;
	let node = semantic.references.find((reference) => reference.node.start === target)?.node as unknown as AnyNode | undefined;
	let parent = node && parentOf(node);
	while (parent?.type === 'MemberExpression' && parent.object === node) {
		node = parent;
		parent = parentOf(node);
	}
	if (parent?.type !== 'AssignmentExpression' || parent.left !== node) return false;
	let run = usedAs(semantic, parent).parent;
	if (run?.type === 'ExpressionStatement') run = parentOf(run);
	if (
		run?.type === 'BlockStatement' &&
		asNodes(run.body).every(({ type }) => type === 'ExpressionStatement' || type === 'VariableDeclaration')
	)
		run = parentOf(run);
	return !!run && isFunctionNode(run) && run.start === handler.start && run.end === handler.end && run.async !== true;
}

// The function a name stands for: declared once in this file and never given another value.
function functionNamed(semantic: ModuleSemantics, name: AnyNode): AnyNode | null {
	if (name.type !== 'Identifier') return null;
	const binding = semantic.referenceOf(name as never)?.binding;
	const [declared, ...others] = binding?.declarations ?? [];
	if (!binding || !declared || others.length > 0 || binding.references.some((reference) => reference.isWrite))
		return null;
	const parent = semantic.parentOf(declared) as unknown as AnyNode | null;
	const held = parent?.type === 'VariableDeclarator' ? unwrapTypeAssertion(parent.init as AnyNode | undefined) : parent;
	return held && isFunctionNode(held) && (held === parent ? held.id === (declared as unknown) : true) ? held : null;
}

function bindingDeclaredAt(semantic: ModuleSemantics, start: number): Binding | undefined {
	return semantic.bindings.find((binding) => binding.declarations[0]?.start === start);
}

function holdsElementHandle(semantic: ModuleSemantics, binding: Binding): boolean {
	const name = binding.declarations[0];
	const declarator = name && (semantic.parentOf(name) as unknown as AnyNode | null);
	const call =
		declarator?.type === 'VariableDeclarator'
			? unwrapTypeAssertion(declarator.init as AnyNode | undefined)
			: undefined;
	const callee = call?.type === 'CallExpression' ? (call.callee as AnyNode) : undefined;
	if (callee?.type !== 'Identifier') return false;
	const imported = semantic.referenceOf(callee as never)?.binding?.import;
	return imported?.name === 'element' && imported.specifier === '@markless/core';
}

// Casts, parentheses and an optional chain around a value leave it the same value.
function usedAs(semantic: ModuleSemantics, node: AnyNode) {
	let value = node;
	let parent = semantic.parentOf(value as never) as unknown as AnyNode | null;
	while (
		parent &&
		parent.expression === value &&
		(parent.type === 'ChainExpression' || unwrapTypeAssertion(parent) !== parent)
	) {
		value = parent;
		parent = semantic.parentOf(value as never) as unknown as AnyNode | null;
	}
	return { value, parent };
}

function memberKey(member: AnyNode): string | null {
	const key = member.property as AnyNode;
	return member.computed && key.type === 'Identifier' ? null : keyName(key);
}

function keyName(key: AnyNode): string | null {
	return getIdentifierName(key) ?? (typeof key.value === 'string' ? key.value : null);
}

/** The `fieldReads` entry of an event record or a callback prop; a document or window event has no field of its own. */
export function eventFieldReadsField(
	handler: AnyNode | undefined,
	eventName: string,
	hostTagName: string | undefined,
	state: Pick<WalkState, 'semantic' | 'target'>,
): FieldReads {
	if (!handler || (state.target && state.target !== 'web')) return {};
	if (protocolGlobalEvent(eventName) || FORM_EVENTS.has(eventName)) return {};
	const fieldReads = eventFieldReads(state.semantic(), handler, eventName, hostTagName);
	return fieldReads.length ? { fieldReads } : {};
}
