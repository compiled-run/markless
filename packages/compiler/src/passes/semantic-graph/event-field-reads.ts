import { protocolGlobalEvent } from '@markless/serializer/protocol-global-events';
import {
	FIELD_PROPERTIES,
	type FieldProperty,
	type FieldReads,
} from '@markless/web/fns/field-properties';
import type { Node } from '@markless/yuku/yuku';
import { isFunctionNode, staticKey, unwrapTypeAssertion, type FunctionNode } from '../../ast/nodes.ts';
import { sameReference } from './collect-expressions.ts';
import { bindingDeclaredAt, usedAs, type ModuleBinding, type ModuleSemantics } from './shared-ast.ts';
import type { WalkState } from './types.ts';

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
const KEEPS_VALUE: ReadonlySet<Node['type']> = new Set<Node['type']>([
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
	handler: Node,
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
	const seen = new Set<ModuleBinding>();

	const eachUse = (name: Node, use: (node: Node) => void) => {
		const binding = bindingDeclaredAt(semantic, name.start);
		if (!binding || seen.has(binding)) return;
		seen.add(binding);
		for (const reference of binding.references)
			if (!reference.inTypePosition && !reference.isWrite) use(reference.node);
	};
	const property = (name: string | null) => {
		if (name === null) handOn();
		else if ((FIELD_PROPERTIES as ReadonlyArray<string>).includes(name))
			reads.add(name as FieldProperty);
	};
	// A pattern or a name that takes a value: destructured members, or the value under another name.
	const taken = (
		target: Node,
		member: (name: string | null, into: Node) => void,
		use: (node: Node) => void,
	) => {
		const pattern: Node = target.type === 'AssignmentPattern' ? target.left : target;
		if (pattern.type === 'Identifier') return eachUse(pattern, use);
		if (pattern.type !== 'ObjectPattern') return handOn();
		for (const entry of pattern.properties) {
			if (entry.type !== 'Property') handOn();
			else member(staticKey(entry.key, entry.computed), entry.value);
		}
	};
	const used = (
		node: Node,
		member: (name: string | null, at: Node) => void,
		destructured: (name: string | null, into: Node) => void,
		use: (node: Node) => void,
	) => {
		const { value, parent } = usedAs(semantic, node, true);
		if (parent?.type === 'MemberExpression' && parent.object === value)
			return member(staticKey(parent.property, parent.computed), parent);
		if (parent?.type === 'VariableDeclarator' && parent.init === value)
			return taken(parent.id, destructured, use);
		if (parent?.type === 'CallExpression') {
			const called = functionNamed(semantic, parent.callee);
			const given = called?.params[parent.arguments.findIndex((argument) => argument === value)];
			if (given && given.type !== 'RestElement') return taken(given, destructured, use);
		}
		if (parent && !KEEPS_VALUE.has(parent.type)) handOn();
	};

	const fieldMember = (name: string | null) => property(name);
	const fieldUse = (node: Node): void => used(node, fieldMember, fieldMember, fieldUse);
	const holdsField = (name: string | null) =>
		name === 'target' || (name === 'currentTarget' && hostMayBeField);
	const eventTaken = (name: string | null, into: Node) => {
		if (holdsField(name)) taken(into, fieldMember, fieldUse);
	};
	const eventUse = (node: Node): void =>
		used(node, (name, at) => holdsField(name) && fieldUse(at), eventTaken, eventUse);

	const [event] = handler.params;
	if (event) taken(event, eventTaken, eventUse);
	const spans = FOCUSED_FIELD_EVENTS.has(eventName) ? reachedFunctionSpans(semantic, handler) : [];
	for (const span of spans)
		for (const { node, binding } of referencesWithin(semantic, span)) {
			if (binding && holdsElementHandle(semantic, binding)) {
				const { value, parent } = usedAs(semantic, node, true);
				if (parent?.type === 'MemberExpression' && parent.object === value)
					property(staticKey(parent.property, parent.computed));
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
			const named = functionNamed(semantic, node);
			if (named && !spans.some((seen) => seen.start <= named.start && named.end <= seen.end)) spans.push(named);
		}
	return spans;
}

/** Whether a handler's own run always makes the assignment whose target starts at `target`. */
export function writesEachRun(semantic: ModuleSemantics, handler: Span, target: number): boolean {
	let node: Node | undefined = semantic.references.find((reference) => reference.node.start === target)?.node;
	let parent = node && semantic.parentOf(node);
	while (parent?.type === 'MemberExpression' && parent.object === node) {
		node = parent;
		parent = semantic.parentOf(node);
	}
	if (parent?.type !== 'AssignmentExpression' || parent.left !== node) return false;
	let run = usedAs(semantic, parent, true).parent;
	if (run?.type === 'ExpressionStatement') run = semantic.parentOf(run);
	if (
		run?.type === 'BlockStatement' &&
		run.body.every(({ type }) => type === 'ExpressionStatement' || type === 'VariableDeclaration')
	)
		run = semantic.parentOf(run);
	return isFunctionNode(run) && run.start === handler.start && run.end === handler.end && !run.async;
}

// Global functions that answer with a number.
const NUMBER_FUNCTIONS: ReadonlySet<string> = new Set(['Number', 'parseFloat', 'parseInt']);

/** Whether the assignment whose target starts at `target` may store a number. */
export function writesNumber(semantic: ModuleSemantics, target: number): boolean {
	let node: Node | undefined = semantic.references.find((reference) => reference.node.start === target)?.node;
	let parent = node && semantic.parentOf(node);
	while (parent?.type === 'MemberExpression' && parent.object === node) {
		node = parent;
		parent = semantic.parentOf(node);
	}
	if (parent?.type === 'UpdateExpression') return true;
	if (parent?.type !== 'AssignmentExpression' || parent.left !== node) return false;
	const seen = new Set<Node>();
	const isGlobal = (name: Node) => name.type === 'Identifier' && !semantic.referenceOf(name)?.binding;
	const mayBeNumber = (value: Node | null | undefined): boolean => {
		const read = unwrapTypeAssertion(value);
		if (!read || seen.has(read)) return false;
		seen.add(read);
		if (read.type === 'Literal') return typeof read.value === 'number';
		if (read.type === 'UnaryExpression') return read.operator === '-' || read.operator === '+';
		if (read.type === 'BinaryExpression')
			return read.operator === '+' ? mayBeNumber(read.left) && mayBeNumber(read.right) : /^[-*/%]/.test(read.operator);
		if (read.type === 'LogicalExpression') return mayBeNumber(read.left) || mayBeNumber(read.right);
		if (read.type === 'ConditionalExpression') return mayBeNumber(read.consequent) || mayBeNumber(read.alternate);
		if (read.type === 'CallExpression') {
			const { callee } = read;
			if (callee.type === 'MemberExpression')
				return callee.object.type === 'Identifier' && callee.object.name === 'Math' && isGlobal(callee.object);
			return callee.type === 'Identifier' && NUMBER_FUNCTIONS.has(callee.name) && isGlobal(callee);
		}
		if (read.type !== 'Identifier') return false;
		const [declared, ...others] = semantic.referenceOf(read)?.binding?.declarations ?? [];
		const declarator = declared && others.length === 0 ? semantic.parentOf(declared) : undefined;
		return declarator?.type === 'VariableDeclarator' && declarator.id === declared && mayBeNumber(declarator.init);
	};
	return mayBeNumber(parent.right);
}

/** Whether the assignment whose target starts at `target` stores the event's field just as it reads, or that as a number. */
export function writesFieldAsTyped(semantic: ModuleSemantics, target: number): boolean {
	let node: Node | undefined = semantic.references.find((reference) => reference.node.start === target)?.node;
	let parent = node && semantic.parentOf(node);
	while (parent?.type === 'MemberExpression' && parent.object === node) {
		node = parent;
		parent = semantic.parentOf(node);
	}
	if (parent?.type !== 'AssignmentExpression' || parent.left !== node || parent.operator !== '=') return false;
	const isFieldProperty = ({ key, computed }: { readonly key: Node; readonly computed: boolean }) =>
		(FIELD_PROPERTIES as ReadonlyArray<string>).includes(staticKey(key, computed) ?? '');
	// A toggle always changes its state, so the page paints it.
	const flipped = unwrapTypeAssertion(parent.right);
	if (flipped?.type === 'UnaryExpression' && flipped.operator === '!' && sameReference(flipped.argument, parent.left, semantic)) return true;
	const asTyped = (value: Node | null | undefined): boolean => {
		const read = unwrapTypeAssertion(value);
		if (read?.type === 'ChainExpression') return asTyped(read.expression);
		// A field always has a value, so what stands after `??` is never stored.
		if (read?.type === 'LogicalExpression' && read.operator === '??') return asTyped(read.left);
		if (read?.type === 'CallExpression')
			return (
				read.callee.type === 'Identifier' &&
				read.callee.name === 'Number' &&
				!semantic.referenceOf(read.callee)?.binding &&
				asTyped(read.arguments[0])
			);
		if (read?.type === 'Identifier') {
			const [declared, ...others] = semantic.referenceOf(read)?.binding?.declarations ?? [];
			const declarator = declared && others.length === 0 ? semantic.parentOf(declared) : undefined;
			if (declarator?.type === 'Property' && declarator.value === declared) return isFieldProperty(declarator);
			return declarator?.type === 'VariableDeclarator' && declarator.id === declared && asTyped(declarator.init);
		}
		return (
			read?.type === 'MemberExpression' && isFieldProperty({ key: read.property, computed: read.computed })
		);
	};
	return asTyped(parent.right);
}

/** The function a callback is, written in place or by name; undefined for one a call answers. */
export function callbackFunction(semantic: ModuleSemantics, callback: Node | undefined): FunctionNode | undefined {
	const held = unwrapTypeAssertion(callback);
	return isFunctionNode(held) ? held : ((held && functionNamed(semantic, held)) ?? undefined);
}

/** Whether the assignment whose target starts at `target` stores the first argument of `callback` just as it is. */
export function writesArgument(semantic: ModuleSemantics, target: number, callback: FunctionNode | undefined): boolean {
	let node: Node | undefined = semantic.references.find((reference) => reference.node.start === target)?.node;
	let parent = node && semantic.parentOf(node);
	while (parent?.type === 'MemberExpression' && parent.object === node) {
		node = parent;
		parent = semantic.parentOf(node);
	}
	if (parent?.type !== 'AssignmentExpression' || parent.left !== node || parent.operator !== '=') return false;
	const stored = unwrapTypeAssertion(parent.right);
	const binding = stored?.type === 'Identifier' ? semantic.referenceOf(stored)?.binding : undefined;
	const declared = binding?.declarations[0];
	return !!declared && callback?.params[0] === declared && !binding.references.some(({ isWrite }) => isWrite);
}

/** Whether the assignment at `target` puts the first argument of `callback` just as it is into an item of the list it writes: `list = list.map((one) => (… ? { ...one, text } : one))`. */
export function writesArgumentInItem(semantic: ModuleSemantics, target: number, callback: FunctionNode | undefined): boolean {
	const list = semantic.references.find((reference) => reference.node.start === target);
	const written = list && usedAs(semantic, list.node).parent;
	const argument = callback?.params[0] && bindingDeclaredAt(semantic, callback.params[0].start);
	if (written?.type !== 'AssignmentExpression' || written.operator !== '=' || !argument || argument.references.some(({ isWrite }) => isWrite)) return false;
	const holds = (value: Node): boolean => {
		const parent = semantic.parentOf(value);
		if (!parent) return false;
		if (parent === written) return true;
		if (parent.type === 'ConditionalExpression') return parent.test !== value && picksItem(semantic, parent) && holds(parent);
		if (parent.type === 'BlockStatement') return parent.body.length === 1 && holds(parent);
		if (parent.type === 'CallExpression') {
			const { callee } = parent;
			const on = callee.type === 'MemberExpression' ? unwrapTypeAssertion(callee.object) : undefined;
			return callee !== value && on?.type === 'Identifier' && semantic.referenceOf(on)?.binding === list?.binding && holds(parent);
		}
		return HOLDS_VALUE.has(parent.type) && holds(parent);
	};
	const stored = referencesWithin(semantic, written.right).filter(({ binding }) => binding === argument);
	return (
		stored.length > 0 &&
		stored.every(({ node }) => {
			const { value, parent } = usedAs(semantic, node);
			return parent?.type === 'Property' && parent.value === value && holds(parent);
		})
	);
}

/** Whether a test only asks which item of the list this is, `one.id === row.id`: any other may leave the item as it was. */
function picksItem(semantic: ModuleSemantics, { test }: Extract<Node, { type: 'ConditionalExpression' }>): boolean {
	if (test.type !== 'BinaryExpression' || test.operator !== '===') return false;
	const roots = [test.left, test.right].map((side) => {
		let at: Node = side;
		while (at.type === 'MemberExpression' && !at.computed) at = at.object;
		return at.type === 'Identifier' ? semantic.referenceOf(at)?.binding : undefined;
	});
	const isItem = (binding: ModuleBinding | null | undefined) => {
		const declared = binding?.declarations[0];
		const parent = declared && semantic.parentOf(declared);
		return parent?.type === 'ArrowFunctionExpression' && parent.params[0] === declared && parent.start < test.start && parent.end >= test.end;
	};
	return roots.every(Boolean) && roots.some(isItem);
}

/** The fields of the items that `list = list.map((one) => (… ? { ...one, text } : one))` at `target` may change; undefined when it may change any. */
export function itemFieldsWritten(semantic: ModuleSemantics, target: number): ReadonlyArray<string> | undefined {
	const list = semantic.references.find((reference) => reference.node.start === target);
	const written = list && usedAs(semantic, list.node).parent;
	const mapped = written?.type === 'AssignmentExpression' && written.operator === '=' ? unwrapTypeAssertion(written.right) : undefined;
	if (mapped?.type !== 'CallExpression' || mapped.callee.type !== 'MemberExpression' || staticKey(mapped.callee.property, mapped.callee.computed) !== 'map') return undefined;
	const on = unwrapTypeAssertion(mapped.callee.object);
	const each = mapped.arguments[0];
	if (on.type !== 'Identifier' || semantic.referenceOf(on)?.binding !== list?.binding || each?.type !== 'ArrowFunctionExpression') return undefined;
	const item = each.params[0] && bindingDeclaredAt(semantic, each.params[0].start);
	const isItem = (node: Node) => node.type === 'Identifier' && !!item && semantic.referenceOf(node)?.binding === item;
	const changed = (result: Node): ReadonlyArray<string> | undefined => {
		const node = unwrapTypeAssertion(result);
		if (isItem(node)) return [];
		if (node.type === 'ConditionalExpression') {
			const [yes, no] = [changed(node.consequent), changed(node.alternate)];
			return yes && no && [...yes, ...no];
		}
		if (node.type !== 'ObjectExpression') return undefined;
		const [kept, ...rest] = node.properties;
		if (kept?.type !== 'SpreadElement' || !isItem(kept.argument)) return undefined;
		const names = rest.map((property) => (property.type === 'Property' ? staticKey(property.key, property.computed) : null));
		return names.every((name) => name !== null) ? names : undefined;
	};
	return changed(each.body);
}

/** The member a name is read through, `props.text`; undefined when it is used whole. */
export function memberRead(semantic: ModuleSemantics, node: Node): string | undefined {
	const { value, parent } = usedAs(semantic, node);
	return parent?.type === 'MemberExpression' && parent.object === value ? (staticKey(parent.property, parent.computed) ?? undefined) : undefined;
}

// What stands between a value and the assignment that stores it, when nothing on the way changes it.
const HOLDS_VALUE: ReadonlySet<Node['type']> = new Set<Node['type']>([
	'ArrayExpression',
	'ArrowFunctionExpression',
	'ObjectExpression',
	'ParenthesizedExpression',
	'Property',
	'ReturnStatement',
	'SpreadElement',
	'TSAsExpression',
	'TSSatisfiesExpression',
]);

/** Whether `callback` makes the write at `target` before it returns: not in a function it only hands on, nor in an async one. */
export function writesInRun(semantic: ModuleSemantics, target: number, callback: FunctionNode): boolean {
	const seen = new Set<Node>();
	const runs = (node: Node | null | undefined): boolean => {
		let holder = node && semantic.parentOf(node);
		while (holder && !isFunctionNode(holder)) holder = semantic.parentOf(holder);
		if (!holder || holder.async || seen.has(holder)) return false;
		if (holder === callback) return true;
		seen.add(holder);
		const { value, parent } = usedAs(semantic, holder);
		if (parent?.type === 'CallExpression' && parent.callee === value) return runs(parent);
		return isCalled(holder.id) || (parent?.type === 'VariableDeclarator' && isCalled(parent.id));
	};
	const isCalled = (name: Node | null | undefined): boolean => {
		if (!name || seen.has(name)) return false;
		seen.add(name);
		return !!bindingDeclaredAt(semantic, name.start)?.references.some((reference) => {
			const { value, parent } = usedAs(semantic, reference.node, true);
			if (parent?.type === 'VariableDeclarator') return parent.init === value && isCalled(parent.id);
			return parent?.type === 'CallExpression' && parent.callee === value && runs(parent);
		});
	};
	return runs(semantic.references.find((reference) => reference.node.start === target)?.node);
}

/** Whether the assignment whose target starts at `target` stores the value `shown` compares that state with, as a radio button's does. */
export function writesWhatIsCompared(semantic: ModuleSemantics, target: number, shown: Span): boolean {
	const assignmentTo = (node: Node | undefined): Node | undefined => {
		const parent = (node && semantic.parentOf(node)) ?? undefined;
		return parent?.type === 'MemberExpression' && parent.object === node ? assignmentTo(parent) : parent;
	};
	const sameChoice = (left: Node, right: Node) =>
		left.type === 'Literal' && right.type === 'Literal' ? left.value === right.value : sameReference(left, right, semantic);
	const written = assignmentTo(semantic.references.find((reference) => reference.node.start === target)?.node);
	if (written?.type !== 'AssignmentExpression' || written.operator !== '=') return false;
	return referencesWithin(semantic, shown).some(({ node }) => {
		const compared = assignmentTo(node);
		return (
			compared?.type === 'BinaryExpression' &&
			compared.operator === '===' &&
			compared.start === shown.start &&
			compared.end === shown.end &&
			sameReference(compared.left, written.left, semantic) &&
			sameChoice(compared.right, written.right)
		);
	});
}

// The function a name stands for, by way of other names too: each declared once in this file and never given another value.
export function functionNamed(semantic: ModuleSemantics, name: Node, seen: ReadonlySet<Node> = new Set()): FunctionNode | null {
	if (name.type !== 'Identifier') return null;
	const binding = semantic.referenceOf(name)?.binding;
	const [declared, ...others] = binding?.declarations ?? [];
	if (!binding || !declared || others.length > 0 || binding.references.some((reference) => reference.isWrite))
		return null;
	const parent = semantic.parentOf(declared);
	if (parent?.type === 'VariableDeclarator') {
		const held = unwrapTypeAssertion(parent.init);
		if (!held || isFunctionNode(held)) return held ?? null;
		return parent.id === declared && !seen.has(declared) ? functionNamed(semantic, held, new Set([...seen, declared])) : null;
	}
	return isFunctionNode(parent) && parent.id === declared ? parent : null;
}

function holdsElementHandle(semantic: ModuleSemantics, binding: ModuleBinding): boolean {
	const [name] = binding.declarations;
	const declarator = name && semantic.parentOf(name);
	const call = declarator?.type === 'VariableDeclarator' ? unwrapTypeAssertion(declarator.init) : null;
	if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier') return false;
	const imported = semantic.referenceOf(call.callee)?.binding?.import;
	return imported?.name === 'element' && imported.specifier === '@markless/core';
}

/** The `fieldReads` entry of an event record or a callback prop; a document or window event has no field of its own. */
export function eventFieldReadsField(
	handler: Node | undefined,
	eventName: string,
	hostTagName: string | undefined,
	state: Pick<WalkState, 'semantic' | 'target'>,
): FieldReads {
	if (!handler || (state.target && state.target !== 'web')) return {};
	if (protocolGlobalEvent(eventName) || FORM_EVENTS.has(eventName)) return {};
	const fieldReads = eventFieldReads(state.semantic(), handler, eventName, hostTagName);
	return fieldReads.length ? { fieldReads } : {};
}
