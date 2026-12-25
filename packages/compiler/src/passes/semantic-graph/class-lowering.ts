import type { AnyNode } from '../../ast/nodes.ts';
import { isTypeOnlyMember } from '../type-erase.ts';

// Hermes runs no class syntax: a phone script built for Android carries each class as constructor functions and prototypes
// with the web's meaning. JavaScriptCore runs classes, so a script built only for iOS keeps them as written.

type Node = AnyNode & Record<string, unknown>;

const node = (fields: Record<string, unknown>): AnyNode => fields as unknown as AnyNode;
const id = (name: string): AnyNode => node({ type: 'Identifier', name });
const literal = (value: string | number | boolean | null): AnyNode => node({ type: 'Literal', value });
const member = (object: AnyNode, property: AnyNode | string, computed = false): AnyNode =>
	node({ type: 'MemberExpression', object, property: typeof property === 'string' ? id(property) : property, computed, optional: false });
const call = (callee: AnyNode, args: AnyNode[]): AnyNode => node({ type: 'CallExpression', callee, arguments: args, optional: false });
const statement = (expression: AnyNode): AnyNode => node({ type: 'ExpressionStatement', expression });
const block = (body: AnyNode[]): AnyNode => node({ type: 'BlockStatement', body });
const fn = (name: AnyNode | null, params: AnyNode[], body: AnyNode[]): AnyNode =>
	node({ type: 'FunctionExpression', id: name, async: false, generator: false, params, body: block(body) });
const declare = (name: string, init: AnyNode): AnyNode =>
	node({ type: 'VariableDeclaration', kind: 'var', declarations: [{ type: 'VariableDeclarator', id: id(name), init }] });
const object = (entries: ReadonlyArray<readonly [string, AnyNode]>): AnyNode =>
	node({
		type: 'ObjectExpression',
		properties: entries.map(([key, value]) => ({ type: 'Property', key: id(key), value, kind: 'init', computed: false, method: false, shorthand: false })),
	});
const defineProperty = (target: AnyNode, key: AnyNode, descriptor: AnyNode): AnyNode =>
	statement(call(member(id('Object'), 'defineProperty'), [target, key, descriptor]));
const reflectGet = (home: AnyNode, key: AnyNode, receiver: AnyNode): AnyNode =>
	call(member(id('Reflect'), 'get'), [home, key, receiver]);

const members = (classNode: Node): Node[] =>
	((classNode.body as Node).body as Node[]).filter((item) => !isTypeOnlyMember(item));
const isPrivate = (key: unknown): boolean => (key as Node | undefined)?.type === 'PrivateIdentifier';
const privateName = (key: unknown): string => String((key as Node).name);
const isFunction = (value: Node): boolean => value.type === 'FunctionExpression' || value.type === 'FunctionDeclaration';

/** Each child node of `value`, in order. */
function* children(value: Node): Generator<Node> {
	for (const [key, child] of Object.entries(value)) {
		if (key === 'type' || key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
		if (Array.isArray(child)) for (const item of child) if (item && typeof item === 'object' && 'type' in item) yield item as Node;
		if (child && typeof child === 'object' && !Array.isArray(child) && 'type' in child) yield child as Node;
	}
}

/** What stops a class from being lowered for Android, or null when it can be: the forms its lowering does not give the web's meaning. */
export function classLoweringStop(classNode: Node): string | null {
	const superClass = classNode.superClass as Node | null;
	if (superClass?.type === 'Literal' && superClass.value === null) return 'a class that extends `null`';
	for (const item of members(classNode)) {
		if (isPrivate(item.key) && item.type === 'MethodDefinition') return 'a private method or accessor';
		if (isPrivate(item.key) && item.static === true) return 'a static private field';
		if (item.type !== 'MethodDefinition' && item.type !== 'PropertyDefinition' && item.type !== 'StaticBlock')
			return `a class member \`${String(item.type)}\``;
	}
	let stop: string | null = null;
	const scan = (value: Node): void => {
		if (stop) return;
		const target = (value.argument ?? value.left) as Node | undefined;
		const privateTarget = target?.type === 'MemberExpression' && isPrivate(target.property);
		if (privateTarget && value.type === 'UpdateExpression') stop = 'a `++` or `--` on a private field';
		else if (
			privateTarget &&
			value.type === 'AssignmentExpression' &&
			value.operator !== '=' &&
			!SIMPLE_RECEIVERS.has(String((target!.object as Node).type))
		)
			stop = 'an update in place of a private field of a computed object';
		else if (value.type === 'AssignmentExpression' && (value.left as Node).type === 'MemberExpression' && ((value.left as Node).object as Node).type === 'Super')
			stop = 'an assignment to a `super` property';
		for (const child of children(value)) scan(child);
	};
	scan(classNode.body as Node);
	return stop;
}

/** `this` in `body` (not inside a function that has its own) becomes `self`; `super(...)`, `super.x` and `return` as the derived constructor means them. */
function rewriteConstructor(value: Node, self: AnyNode, superCall: (args: AnyNode[]) => AnyNode, home: AnyNode): Node {
	const visit = (current: Node, inFunction: boolean): Node => {
		if (current.type === 'ThisExpression') return self as Node;
		if (current.type === 'CallExpression' && (current.callee as Node).type === 'Super')
			return superCall((current.arguments as AnyNode[]).map((arg) => visit(arg as Node, inFunction))) as Node;
		if (current.type === 'CallExpression' && isSuperMember(current.callee as Node)) {
			const callee = current.callee as Node;
			const got = reflectGet(home, superKey(callee, (key) => visit(key, inFunction)), self);
			return call(member(got, 'call'), [self, ...(current.arguments as AnyNode[]).map((arg) => visit(arg as Node, inFunction))]) as Node;
		}
		if (isSuperMember(current)) return reflectGet(home, superKey(current, (key) => visit(key, inFunction)), self) as Node;
		if (!inFunction && current.type === 'ReturnStatement' && current.argument == null) return node({ type: 'ReturnStatement', argument: self }) as Node;
		if (isFunction(current)) return current;
		const copy: Record<string, unknown> = {};
		const inner = inFunction || current.type === 'ArrowFunctionExpression';
		for (const [key, child] of Object.entries(current)) {
			if (Array.isArray(child)) copy[key] = child.map((item) => (item && typeof item === 'object' && 'type' in item ? visit(item as Node, inner) : item));
			else copy[key] = child && typeof child === 'object' && 'type' in child ? visit(child as Node, inner) : child;
		}
		return copy as Node;
	};
	return visit(value, false);
}

const isSuperMember = (value: Node): boolean => value.type === 'MemberExpression' && (value.object as Node).type === 'Super';
const superKey = (value: Node, map: (key: Node) => Node): AnyNode =>
	value.computed === true ? map(value.property as Node) : literal(String((value.property as Node).name));

/** `super.x` and `super.m()` in a method: read from `home` with `this` as the receiver. */
function rewriteSuperInMethod(value: Node, home: AnyNode): Node {
	const self = node({ type: 'ThisExpression' });
	const visit = (current: Node): Node => {
		if (current.type === 'CallExpression' && isSuperMember(current.callee as Node)) {
			const got = reflectGet(home, superKey(current.callee as Node, visit), self);
			return call(member(got, 'call'), [self, ...(current.arguments as AnyNode[]).map((arg) => visit(arg as Node))]) as Node;
		}
		if (isSuperMember(current)) return reflectGet(home, superKey(current, visit), self) as Node;
		if (isFunction(current) && current !== value) return current;
		const copy: Record<string, unknown> = {};
		for (const [key, child] of Object.entries(current)) {
			if (Array.isArray(child)) copy[key] = child.map((item) => (item && typeof item === 'object' && 'type' in item ? visit(item as Node) : item));
			else copy[key] = child && typeof child === 'object' && 'type' in child ? visit(child as Node) : child;
		}
		return copy as Node;
	};
	return visit(value);
}

// A receiver read twice by an in-place update has to give the same object both times, with no effect of its own.
const SIMPLE_RECEIVERS = new Set(['ThisExpression', 'Identifier']);
const LOGICAL_ASSIGNMENTS: Readonly<Record<string, string>> = { '??=': '??', '||=': '||', '&&=': '&&' };

/** `o.#x`, `o.#x = v`, `o.#x op= v` and `#x in o` for the class's own private fields: its WeakMaps, through two checking helpers. */
function rewritePrivate(value: Node, maps: ReadonlyMap<string, string>): Node {
	const visit = (current: Node): Node => {
		if (current.type === 'AssignmentExpression') {
			const left = current.left as Node;
			if (left.type === 'MemberExpression' && isPrivate(left.property) && maps.has(privateName(left.property))) {
				const receiver = visit(left.object as Node);
				const map = id(maps.get(privateName(left.property))!);
				const right = visit(current.right as Node);
				const operator = String(current.operator);
				if (operator === '=') return call(id('__privateSet'), [receiver, map, right]) as Node;
				const read = call(id('__privateGet'), [receiver, map]);
				const logical = LOGICAL_ASSIGNMENTS[operator];
				if (logical)
					return node({ type: 'LogicalExpression', operator: logical, left: read, right: call(id('__privateSet'), [receiver, map, right]) }) as Node;
				return call(id('__privateSet'), [
					receiver,
					map,
					node({ type: 'BinaryExpression', operator: operator.slice(0, -1), left: read, right }),
				]) as Node;
			}
		}
		if (current.type === 'MemberExpression' && isPrivate(current.property) && maps.has(privateName(current.property)))
			return call(id('__privateGet'), [visit(current.object as Node), id(maps.get(privateName(current.property))!)]) as Node;
		if (current.type === 'BinaryExpression' && current.operator === 'in' && isPrivate(current.left) && maps.has(privateName(current.left)))
			return call(member(id(maps.get(privateName(current.left))!), 'has'), [visit(current.right as Node)]) as Node;
		const copy: Record<string, unknown> = {};
		for (const [key, child] of Object.entries(current)) {
			if (Array.isArray(child)) copy[key] = child.map((item) => (item && typeof item === 'object' && 'type' in item ? visit(item as Node) : item));
			else copy[key] = child && typeof child === 'object' && 'type' in child ? visit(child as Node) : child;
		}
		return copy as Node;
	};
	return visit(value);
}

const PRIVATE_HELPERS = [
	node({
		type: 'FunctionDeclaration',
		id: id('__privateGet'),
		async: false,
		generator: false,
		params: [id('o'), id('m')],
		body: block([
			node({
				type: 'IfStatement',
				test: node({ type: 'UnaryExpression', operator: '!', prefix: true, argument: call(member(id('m'), 'has'), [id('o')]) }),
				consequent: node({ type: 'ThrowStatement', argument: node({ type: 'NewExpression', callee: id('TypeError'), arguments: [literal('Cannot read private member from an object whose class did not declare it')] }) }),
				alternate: null,
			}),
			node({ type: 'ReturnStatement', argument: call(member(id('m'), 'get'), [id('o')]) }),
		]),
	}),
	node({
		type: 'FunctionDeclaration',
		id: id('__privateSet'),
		async: false,
		generator: false,
		params: [id('o'), id('m'), id('v')],
		body: block([
			node({
				type: 'IfStatement',
				test: node({ type: 'UnaryExpression', operator: '!', prefix: true, argument: call(member(id('m'), 'has'), [id('o')]) }),
				consequent: node({ type: 'ThrowStatement', argument: node({ type: 'NewExpression', callee: id('TypeError'), arguments: [literal('Cannot write private member to an object whose class did not declare it')] }) }),
				alternate: null,
			}),
			statement(call(member(id('m'), 'set'), [id('o'), id('v')])),
			node({ type: 'ReturnStatement', argument: id('v') }),
		]),
	}),
];

/**
 * A class as constructor functions and prototypes, with the web's meaning: `new` required, fields defined on the instance
 * (after `super()` returns in a derived class), methods and accessors not enumerable, `super(...)` built through
 * `Reflect.construct` so a subclass of `Error` or `Array` is a real one, `super.x` read from the parent with `this` as the
 * receiver, static members inherited, computed keys evaluated once in order, private fields in per-class WeakMaps, and
 * static fields and blocks run with the class as `this`. Call only when `classLoweringStop` is null.
 */
export function lowerClass(original: Node): AnyNode {
	const name = (original.id as Node | null)?.name as string | undefined;
	const self = id(name ?? '__class');
	const derived = original.superClass != null;
	const base = id('__base');
	const items = members(original);
	const prelude: AnyNode[] = [];
	const maps = new Map<string, string>();
	for (const item of items)
		if (item.type === 'PropertyDefinition' && isPrivate(item.key)) {
			const map = `__private_${privateName(item.key)}`;
			maps.set(privateName(item.key), map);
			prelude.push(declare(map, node({ type: 'NewExpression', callee: id('WeakMap'), arguments: [] })));
		}
	if (maps.size > 0) prelude.push(...PRIVATE_HELPERS);
	const classNode = maps.size > 0 ? rewritePrivate(original, maps) : original;
	const all = members(classNode);
	let keyCount = 0;
	const keys = new Map<Node, AnyNode>();
	for (const item of all) {
		if (item.type === 'StaticBlock' || isPrivate(item.key) || (item.type === 'MethodDefinition' && item.kind === 'constructor')) continue;
		if (item.computed === true) {
			const key = `__key${keyCount++}`;
			prelude.push(declare(key, item.key as AnyNode));
			keys.set(item, id(key));
		} else {
			const key = item.key as Node;
			keys.set(item, literal(key.type === 'Identifier' ? String(key.name) : (key.value as string | number)));
		}
	}
	const prototypeHome = derived ? member(base, 'prototype') : member(id('Object'), 'prototype');
	const staticHome = derived ? base : member(id('Function'), 'prototype');
	const fieldInits = (target: AnyNode): AnyNode[] =>
		all
			.filter((item) => item.type === 'PropertyDefinition' && item.static !== true)
			.map((item) => {
				const value = (item.value as AnyNode | null) ?? node({ type: 'UnaryExpression', operator: 'void', prefix: true, argument: literal(0) });
				if (isPrivate(item.key)) return call(member(id(maps.get(privateName(item.key))!), 'set'), [target, value]);
				return call(member(id('Object'), 'defineProperty'), [
					target,
					keys.get(item)!,
					object([['value', value], ['writable', literal(true)], ['enumerable', literal(true)], ['configurable', literal(true)]]),
				]);
			});
	const ctorMember = all.find((item) => item.type === 'MethodDefinition' && item.kind === 'constructor');
	const ctorFunction = ctorMember?.value as Node | undefined;
	const newCheck = node({
		type: 'IfStatement',
		test: node({ type: 'UnaryExpression', operator: '!', prefix: true, argument: node({ type: 'MetaProperty', meta: id('new'), property: id('target') }) }),
		consequent: node({
			type: 'ThrowStatement',
			argument: node({ type: 'NewExpression', callee: id('TypeError'), arguments: [literal(`Class constructor ${name ?? 'anonymous'} cannot be invoked without 'new'`)] }),
		}),
		alternate: null,
	});
	let params: AnyNode[];
	let body: AnyNode[];
	if (!derived) {
		params = (ctorFunction?.params as AnyNode[]) ?? [];
		body = [newCheck, ...fieldInits(node({ type: 'ThisExpression' })).map(statement), ...(((ctorFunction?.body as Node | undefined)?.body as AnyNode[]) ?? [])];
	} else {
		const instance = id('__self');
		const own = ctorFunction ?? fn(null, [node({ type: 'RestElement', argument: id('args') })], [
			statement(call(node({ type: 'Super' }), [node({ type: 'SpreadElement', argument: id('args') })])),
		]);
		params = own.params as AnyNode[];
		const home = member(base, 'prototype');
		const unreachable = (): AnyNode => {
			throw new Error('super() inside a field initializer');
		};
		// Fields run once super() returns: their `this` is the instance super() made.
		const fields = fieldInits(instance).map((init) => rewriteConstructor(init as Node, instance, unreachable, home));
		const superCall = (args: AnyNode[]): AnyNode =>
			node({
				type: 'SequenceExpression',
				expressions: [
					node({
						type: 'AssignmentExpression',
						operator: '=',
						left: instance,
						right: call(member(id('Reflect'), 'construct'), [base, node({ type: 'ArrayExpression', elements: args }), node({ type: 'MetaProperty', meta: id('new'), property: id('target') })]),
					}),
					...fields,
					instance,
				],
			});
		const rewritten = rewriteConstructor(own.body as Node, instance, superCall, home);
		body = [newCheck, declare('__self', node({ type: 'UnaryExpression', operator: 'void', prefix: true, argument: literal(0) })), ...(rewritten.body as AnyNode[]), node({ type: 'ReturnStatement', argument: instance })];
	}
	const constructorDeclaration = node({ type: 'FunctionDeclaration', id: self, async: false, generator: false, params, body: block(body) });
	const after: AnyNode[] = [];
	if (derived) {
		after.push(statement(call(member(id('Object'), 'setPrototypeOf'), [member(self, 'prototype'), member(base, 'prototype')])));
		after.push(statement(call(member(id('Object'), 'setPrototypeOf'), [self, base])));
	}
	const prototype = member(self, 'prototype');
	for (const item of all) {
		if (item.type !== 'MethodDefinition' || item.kind === 'constructor') continue;
		const target = item.static === true ? self : prototype;
		const method = rewriteSuperInMethod(item.value as Node, item.static === true ? staticHome : prototypeHome);
		const descriptor =
			item.kind === 'get' || item.kind === 'set'
				? object([[item.kind as string, method], ['enumerable', literal(false)], ['configurable', literal(true)]])
				: object([['value', method], ['writable', literal(true)], ['enumerable', literal(false)], ['configurable', literal(true)]]);
		after.push(defineProperty(target, keys.get(item)!, descriptor));
	}
	for (const item of all) {
		if (item.type === 'StaticBlock')
			after.push(statement(call(member(fn(null, [], (item.body as AnyNode[]) ?? []), 'call'), [self])));
		else if (item.type === 'PropertyDefinition' && item.static === true) {
			const value = (item.value as AnyNode | null) ?? node({ type: 'UnaryExpression', operator: 'void', prefix: true, argument: literal(0) });
			const computed = call(member(fn(null, [], [node({ type: 'ReturnStatement', argument: rewriteSuperInMethod(value as Node, staticHome) })]), 'call'), [self]);
			after.push(defineProperty(self, keys.get(item)!, object([['value', computed], ['writable', literal(true)], ['enumerable', literal(true)], ['configurable', literal(true)]])));
		}
	}
	const definition = node({
		type: 'ParenthesizedExpression',
		expression: fn(null, derived ? [base] : [], [...prelude, constructorDeclaration, ...after, node({ type: 'ReturnStatement', argument: self })]),
	});
	const made = node({
		type: 'ParenthesizedExpression',
		expression: call(member(definition, 'call'), [node({ type: 'ThisExpression' }), ...(derived ? [original.superClass as AnyNode] : [])]),
	});
	if (original.type === 'ClassExpression') return made;
	return node({ type: 'VariableDeclaration', kind: 'var', declarations: [{ type: 'VariableDeclarator', id: self, init: made }] });
}
