// Hermes runs no class syntax: a phone script built for Android carries each class as constructor functions and prototypes
// with the web's meaning. JavaScriptCore runs classes, so a script built only for iOS keeps them as written.
import {
	b,
	walk,
	type Argument,
	type Class,
	type Expression,
	type FunctionExpression,
	type FunctionParameter,
	type MemberExpression,
	type MethodDefinition,
	type Node,
	type PropertyDefinition,
	type Statement,
	type StaticBlock,
	type VariableDeclaration,
} from '@markless/yuku/yuku';
import { mapEveryChild, ownReturns } from '../../ast/nodes.ts';
import {
	arrayNode,
	blockStatementNode,
	callNode,
	compoundValueNode,
	declarationNode,
	expressionStatementNode,
	functionDeclarationNode,
	identifierNode as id,
	ifStatementNode,
	literalNode,
	memberNode as member,
	newNode,
	objectNode,
	propertyNode,
	returnStatementNode,
	spreadNode,
	unaryNode,
	type BodyStatement,
} from '../emit-codegen.ts';
import { isTypeOnlyMember } from '../type-erase.ts';

const objectCall = (method: string, args: Argument[]) => callNode(member(id('Object'), method), args);
const throwTypeError = (message: string) =>
	b.ThrowStatement({ argument: newNode(id('TypeError'), [literalNode(message)]) });
const functionNode = (params: FunctionParameter[], body: ReadonlyArray<BodyStatement>) =>
	b.FunctionExpression({ params, body: blockStatementNode(body) });
/** Runs statements with the class as `this`. */
const runOn = (self: Expression, body: ReadonlyArray<BodyStatement>) =>
	callNode(member(functionNode([], body), 'call'), [self]);
const undefinedNode = () => unaryNode('void', literalNode(0));
const newTarget = () => b.MetaProperty({ meta: id('new'), property: id('target') });
const descriptor = (
	field: 'value' | 'get' | 'set',
	value: Expression,
	flags: Readonly<Record<string, boolean>>,
) =>
	objectNode([
		propertyNode(field, value),
		...Object.entries(flags).map(([name, flag]) => propertyNode(name, literalNode(flag))),
	]);
const FIELD = { writable: true, enumerable: true, configurable: true };

type LoweredMember = MethodDefinition | PropertyDefinition | StaticBlock;
const membersOf = (node: Class): LoweredMember[] =>
	node.body.body
		.filter((item) => !isTypeOnlyMember(item))
		.filter(
			(item) =>
				item.type === 'MethodDefinition' ||
				item.type === 'PropertyDefinition' ||
				item.type === 'StaticBlock',
		);

const isPrivateMember = (node: Node): node is MemberExpression =>
	node.type === 'MemberExpression' && node.property.type === 'PrivateIdentifier';
const isSuperMember = (node: Node): node is MemberExpression =>
	node.type === 'MemberExpression' && node.object.type === 'Super';

/** What stops a class from being lowered for Android, or null when it can be: the forms its lowering does not give the web's meaning. */
export function classLoweringStop({ body, superClass }: Class): string | null {
	if (superClass?.type === 'Literal' && superClass.value === null)
		return 'a class that extends `null`';
	for (const item of body.body) {
		if (isTypeOnlyMember(item)) continue;
		if (
			item.type !== 'MethodDefinition' &&
			item.type !== 'PropertyDefinition' &&
			item.type !== 'StaticBlock'
		)
			return `a class member \`${item.type}\``;
		if (item.type === 'StaticBlock' || item.key.type !== 'PrivateIdentifier') continue;
		if (item.type === 'MethodDefinition') return 'a private method or accessor';
		if (item.static) return 'a static private field';
	}
	let stop: string | null = null;
	walk(body, {
		enter(node, path) {
			if (node.type === 'UpdateExpression' && isPrivateMember(node.argument))
				stop = 'a `++` or `--` on a private field';
			else if (node.type === 'AssignmentExpression') {
				const { left, operator } = node;
				// A receiver read twice by an in-place update has to give the same object both times, with no effect of its own.
				if (
					operator !== '=' &&
					isPrivateMember(left) &&
					left.object.type !== 'ThisExpression' &&
					left.object.type !== 'Identifier'
				)
					stop = 'an update in place of a private field of a computed object';
				else if (isSuperMember(left)) stop = 'an assignment to a `super` property';
			}
			if (stop) path.stop();
		},
	});
	return stop;
}

/** What `this` and `super` mean where code of a class runs once lowered. */
type ClassCode = {
	readonly self: Expression;
	/** Where `super.x` is read from, with `self` as the receiver. */
	readonly home: Expression;
	/** What `super(...)` does, in a derived constructor: there a `return` without a value gives `self`. */
	readonly superCall?: (args: Argument[]) => Expression;
};

/** `this`, `super.x`, `super.m()` and `super(...)` as lowered code writes them, not inside a function that has its own. */
function rewriteClassCode<T extends Node>(root: T, { home, self, superCall }: ClassCode): T {
	const bareReturns = new Set(
		superCall && root.type === 'BlockStatement'
			? ownReturns(root).filter(({ argument }) => !argument)
			: [],
	);
	const parentValue = ({ property, computed }: MemberExpression) =>
		callNode(member(id('Reflect'), 'get'), [
			home,
			property.type === 'PrivateIdentifier' || (!computed && property.type === 'Identifier')
				? literalNode(property.name)
				: visit(property),
			self,
		]);
	const visit = <N extends Node>(node: N): N => rewritten(node) as N;
	const rewritten = (node: Node): Node => {
		if (node.type === 'ThisExpression') return self;
		if (node.type === 'CallExpression') {
			if (superCall && node.callee.type === 'Super') return superCall(node.arguments.map(visit));
			if (isSuperMember(node.callee))
				return callNode(member(parentValue(node.callee), 'call'), [
					self,
					...node.arguments.map(visit),
				]);
		}
		if (isSuperMember(node)) return parentValue(node);
		if (node.type === 'ReturnStatement' && bareReturns.has(node)) return returnStatementNode(self);
		const hasOwnThis = node.type === 'FunctionExpression' || node.type === 'FunctionDeclaration';
		return hasOwnThis && node !== root ? node : mapEveryChild(node, visit);
	};
	return visit(root);
}

/** `o.#x`, `o.#x = v`, `o.#x op= v` and `#x in o` for the class's own private fields: its WeakMaps, through two checking helpers. */
function rewritePrivate(root: Class, maps: ReadonlyMap<string, string>): Class {
	const mapOf = (key: Node) => {
		const map = key.type === 'PrivateIdentifier' ? maps.get(key.name) : undefined;
		return map ? id(map) : null;
	};
	const visit = <N extends Node>(node: N): N => rewritten(node) as N;
	const rewritten = (node: Node): Node => {
		if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression') {
			const { left, operator } = node;
			const map = mapOf(left.property);
			if (map) {
				const receiver = visit(left.object);
				const right = visit(node.right);
				const set = (value: Expression) =>
					callNode(id('__privateSet'), [receiver, map, value]);
				if (operator === '=') return set(right);
				const current = callNode(id('__privateGet'), [receiver, map]);
				return operator === '??=' || operator === '||=' || operator === '&&='
					? compoundValueNode(operator, current, set(right))
					: set(compoundValueNode(operator, current, right));
			}
		}
		if (node.type === 'MemberExpression') {
			const map = mapOf(node.property);
			if (map) return callNode(id('__privateGet'), [visit(node.object), map]);
		}
		if (node.type === 'BinaryExpression' && node.operator === 'in') {
			const map = mapOf(node.left);
			if (map) return callNode(member(map, 'has'), [visit(node.right)]);
		}
		return mapEveryChild(node, visit);
	};
	return visit(root);
}

/** Throws as the web does unless `o`'s class declared the private field `m` holds. */
const declaredCheck = (action: string) =>
	ifStatementNode(
		unaryNode('!', callNode(member(id('m'), 'has'), [id('o')])),
		throwTypeError(`Cannot ${action} an object whose class did not declare it`),
	);
const PRIVATE_HELPERS = [
	functionDeclarationNode(
		'__privateGet',
		['o', 'm'],
		[
			declaredCheck('read private member from'),
			returnStatementNode(callNode(member(id('m'), 'get'), [id('o')])),
		],
	),
	functionDeclarationNode(
		'__privateSet',
		['o', 'm', 'v'],
		[
			declaredCheck('write private member to'),
			expressionStatementNode(callNode(member(id('m'), 'set'), [id('o'), id('v')])),
			returnStatementNode(id('v')),
		],
	),
];

/** `constructor(...args) { super(...args); }`, which a derived class without a constructor has. */
const passingConstructor = (): FunctionExpression =>
	functionNode(
		[b.RestElement({ argument: id('args') })],
		[
			expressionStatementNode(
				b.CallExpression({ callee: b.Super({}), arguments: [spreadNode(id('args'))] }),
			),
		],
	);

/**
 * A class as constructor functions and prototypes, with the web's meaning: `new` required, fields defined on the instance
 * (after `super()` returns in a derived class), methods and accessors not enumerable, `super(...)` built through
 * `Reflect.construct` so a subclass of `Error` or `Array` is a real one, `super.x` read from the parent with `this` as the
 * receiver, static members inherited, computed keys evaluated once in order, private fields in per-class WeakMaps, and
 * static fields and blocks run with the class as `this`. Call only when `classLoweringStop` is null.
 */
export function lowerClass(original: Class): Expression | VariableDeclaration {
	const name = original.id?.name;
	const self = id(name ?? '__class');
	const base = original.superClass && id('__base');
	const prelude: Statement[] = [];
	const maps = new Map<string, string>();
	for (const item of membersOf(original))
		if (item.type === 'PropertyDefinition' && item.key.type === 'PrivateIdentifier') {
			const map = `__private_${item.key.name}`;
			maps.set(item.key.name, map);
			prelude.push(declarationNode('var', map, newNode(id('WeakMap'), [])));
		}
	if (maps.size > 0) prelude.push(...PRIVATE_HELPERS);
	const all = membersOf(maps.size > 0 ? rewritePrivate(original, maps) : original);

	const keys = new Map<LoweredMember, Expression>();
	let computedKeys = 0;
	for (const item of all) {
		if (item.type === 'StaticBlock' || item.key.type === 'PrivateIdentifier') continue;
		if (item.type === 'MethodDefinition' && item.kind === 'constructor') continue;
		const { computed, key } = item;
		if (computed) {
			const local = `__key${computedKeys++}`;
			prelude.push(declarationNode('var', local, key));
			keys.set(item, id(local));
		} else
			keys.set(
				item,
				key.type === 'Identifier'
					? literalNode(key.name)
					: key.type === 'Literal' &&
						  (typeof key.value === 'string' || typeof key.value === 'number')
						? literalNode(key.value)
						: key,
			);
	}

	const prototypeHome = member(base ?? id('Object'), 'prototype');
	const staticHome = base ?? member(id('Function'), 'prototype');
	const fieldsOn = (target: Expression): Expression[] =>
		all.flatMap((item) => {
			if (item.type !== 'PropertyDefinition' || item.static) return [];
			const value = item.value ?? undefinedNode();
			const map = item.key.type === 'PrivateIdentifier' && maps.get(item.key.name);
			return map
				? callNode(member(id(map), 'set'), [target, value])
				: objectCall('defineProperty', [
						target,
						keys.get(item)!,
						descriptor('value', value, FIELD),
					]);
		});

	const written = all.find(
		(item): item is MethodDefinition =>
			item.type === 'MethodDefinition' && item.kind === 'constructor',
	)?.value;
	const newCheck = ifStatementNode(
		unaryNode('!', newTarget()),
		throwTypeError(`Class constructor ${name ?? 'anonymous'} cannot be invoked without 'new'`),
	);
	const own = written ?? (base ? passingConstructor() : functionNode([], []));
	const ownBody = own.body ?? blockStatementNode([]);
	const instance = id('__self');
	const body: BodyStatement[] = !base
		? [
				newCheck,
				...fieldsOn(b.ThisExpression({})).map(expressionStatementNode),
				...ownBody.body,
			]
		: [
				newCheck,
				declarationNode('var', instance.name, undefinedNode()),
				...rewriteClassCode(ownBody, {
					self: instance,
					home: prototypeHome,
					superCall: (args) =>
						b.SequenceExpression({
							expressions: [
								b.AssignmentExpression({
									operator: '=',
									left: instance,
									right: callNode(member(id('Reflect'), 'construct'), [
										base,
										arrayNode(args),
										newTarget(),
									]),
								}),
								// Fields run once super() returns: their `this` is the instance super() made.
								...fieldsOn(instance).map((field) =>
									rewriteClassCode(field, { self: instance, home: prototypeHome }),
								),
								instance,
							],
						}),
				}).body,
				returnStatementNode(instance),
			];

	const prototype = member(self, 'prototype');
	const inherit = (child: Expression, parent: Expression) =>
		expressionStatementNode(objectCall('setPrototypeOf', [child, parent]));
	const define = (target: Expression, item: LoweredMember, described: Expression) =>
		expressionStatementNode(
			objectCall('defineProperty', [target, keys.get(item)!, described]),
		);
	const methods = all.flatMap((item) => {
		if (item.type !== 'MethodDefinition' || item.kind === 'constructor') return [];
		const method = rewriteClassCode(item.value as FunctionExpression, {
			self: b.ThisExpression({}),
			home: item.static ? staticHome : prototypeHome,
		});
		return define(
			item.static ? self : prototype,
			item,
			item.kind === 'method'
				? descriptor('value', method, { writable: true, enumerable: false, configurable: true })
				: descriptor(item.kind, method, { enumerable: false, configurable: true }),
		);
	});
	const statics = all.flatMap((item) => {
		if (item.type === 'StaticBlock')
			return expressionStatementNode(runOn(self, item.body));
		if (item.type !== 'PropertyDefinition' || !item.static) return [];
		const value = rewriteClassCode(item.value ?? undefinedNode(), {
			self: b.ThisExpression({}),
			home: staticHome,
		});
		return define(
			self,
			item,
			descriptor('value', runOn(self, [returnStatementNode(value)]), FIELD),
		);
	});

	const definition = b.ParenthesizedExpression({
		expression: functionNode(base ? [base] : [], [
			...prelude,
			b.FunctionDeclaration({ id: self, params: own.params, body: blockStatementNode(body) }),
			...(base ? [inherit(prototype, prototypeHome), inherit(self, base)] : []),
			...methods,
			...statics,
			returnStatementNode(self),
		]),
	});
	const made = b.ParenthesizedExpression({
		expression: callNode(member(definition, 'call'), [
			b.ThisExpression({}),
			...(original.superClass ? [original.superClass] : []),
		]),
	});
	return original.type === 'ClassExpression' ? made : declarationNode('var', self.name, made);
}
