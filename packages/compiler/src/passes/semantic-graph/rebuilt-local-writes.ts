import { walk, type Identifier, type Node, type ObjectExpression } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { getIdentifierName, staticKey } from '../../ast/nodes.ts';

// A body const a handler reads is rebuilt from its definition for every run, so any change made to it is lost.
// Fail closed: a method is a read only when the receiver's kind is known and the method is on that kind's read list.

type ValueKind =
	| 'array'
	| 'object'
	| 'map'
	| 'set'
	| 'weak-map'
	| 'weak-set'
	| 'date'
	| 'url'
	| 'search-params'
	| 'primitive'
	| 'regexp'
	| 'unknown';

const ARRAY_READS = new Set([
	'at',
	'concat',
	'entries',
	'every',
	'filter',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flat',
	'flatMap',
	'forEach',
	'includes',
	'indexOf',
	'join',
	'keys',
	'lastIndexOf',
	'map',
	'reduce',
	'reduceRight',
	'slice',
	'some',
	'subarray',
	'toLocaleString',
	'toReversed',
	'toSorted',
	'toSpliced',
	'toString',
	'values',
	'with',
]);
const OBJECT_READS = new Set([
	'hasOwnProperty',
	'isPrototypeOf',
	'propertyIsEnumerable',
	'toLocaleString',
	'toString',
	'valueOf',
]);
const READS: Record<
	Exclude<ValueKind, 'primitive' | 'regexp' | 'unknown' | 'date'>,
	Set<string>
> = {
	array: ARRAY_READS,
	object: OBJECT_READS,
	map: new Set(['get', 'has', 'keys', 'values', 'entries', 'forEach']),
	set: new Set([
		'has',
		'keys',
		'values',
		'entries',
		'forEach',
		'union',
		'intersection',
		'difference',
		'symmetricDifference',
		'isSubsetOf',
		'isSupersetOf',
		'isDisjointFrom',
	]),
	'weak-map': new Set(['get', 'has']),
	'weak-set': new Set(['has']),
	url: new Set(['toString', 'toJSON']),
	'search-params': new Set([
		'get',
		'getAll',
		'has',
		'keys',
		'values',
		'entries',
		'forEach',
		'toString',
	]),
};
const CONSTRUCTED: Record<string, ValueKind> = {
	Array: 'array',
	Map: 'map',
	Set: 'set',
	WeakMap: 'weak-map',
	WeakSet: 'weak-set',
	Date: 'date',
	URL: 'url',
	URLSearchParams: 'search-params',
	RegExp: 'regexp',
	ArrayBuffer: 'object',
	Int8Array: 'array',
	Uint8Array: 'array',
	Uint8ClampedArray: 'array',
	Int16Array: 'array',
	Uint16Array: 'array',
	Int32Array: 'array',
	Uint32Array: 'array',
	Float32Array: 'array',
	Float64Array: 'array',
	BigInt64Array: 'array',
	BigUint64Array: 'array',
};
// Built-ins that change their first argument.
const MUTATING_STATICS = new Set([
	'Object.assign',
	'Object.defineProperty',
	'Object.defineProperties',
	'Object.setPrototypeOf',
	'Object.freeze',
	'Object.seal',
	'Object.preventExtensions',
	'Reflect.set',
	'Reflect.defineProperty',
	'Reflect.deleteProperty',
	'Reflect.setPrototypeOf',
	'Reflect.preventExtensions',
]);

export type RebuiltLocalWrite = { readonly source: string; readonly call: boolean };

/** How `reference` (a read of a rebuilt body const defined by `init`) changes it, or null for a read. */
export function rebuiltLocalWrite(
	reference: Identifier,
	ancestors: ReadonlyArray<Node>,
	init: Node,
	source: string,
): RebuiltLocalWrite | null {
	let node: Node = reference;
	let depth = ancestors.length - 1;
	const path: Array<string | null> = [];
	for (; depth >= 0; depth--) {
		const parent = ancestors[depth]!;
		if (isTransparent(parent)) {
			node = parent;
			continue;
		}
		if (parent.type !== 'MemberExpression' || parent.object !== node) break;
		path.push(parent.computed ? null : getIdentifierName(parent.property));
		node = parent;
	}
	const parent = ancestors[depth];
	if (!parent) return null;
	const written = (call = false) => ({ source: source.slice(parent.start, parent.end), call });
	if (path.length > 0) {
		if (
			(parent.type === 'AssignmentExpression' && parent.left === node) ||
			(parent.type === 'UpdateExpression' && parent.argument === node) ||
			(parent.type === 'UnaryExpression' && parent.operator === 'delete')
		)
			return written();
		if (parent.type === 'CallExpression' && parent.callee === node) {
			const method = path[path.length - 1];
			const receiverPath = path.slice(0, -1);
			if (callsArrowMember(init, receiverPath, method ?? null, reference.name)) return null;
			const receiver = kindAtPath(init, receiverPath);
			if (method && isRead(receiver, method)) return null;
			// A known kind's method off its read list changes it; an unknown one only might.
			return written(receiver === 'unknown' || receiver === 'object' || !method);
		}
		return null;
	}
	if (
		parent.type === 'CallExpression' &&
		parent.arguments[0] === node &&
		MUTATING_STATICS.has(source.slice(parent.callee.start, parent.callee.end))
	)
		return written();
	return null;
}

// `actions[op]()` over `{ inc: () => ..., dec: () => ... }`: an arrow has no `this`,
// so calling one changes the object only if its body names the object.
function callsArrowMember(
	init: Node,
	receiverPath: ReadonlyArray<string | null>,
	method: string | null,
	localName: string,
): boolean {
	let receiver: Node | undefined = unwrapped(init);
	for (const key of receiverPath) {
		if (key === null || receiver?.type !== 'ObjectExpression') return false;
		receiver = propertyValue(receiver, key);
	}
	if (receiver?.type !== 'ObjectExpression') return false;
	const properties = receiver.properties.filter((property) => property.type === 'Property');
	const called =
		method === null
			? properties.map((property) => property.value)
			: [propertyValue(receiver, method)];
	return (
		called.length > 0 &&
		properties.length === receiver.properties.length &&
		called.every(
			(value) =>
				value?.type === 'ArrowFunctionExpression' && !namesIdentifier(value, localName),
		)
	);
}

function propertyValue(object: ObjectExpression, key: string): Node | undefined {
	for (const property of object.properties)
		if (
			property.type === 'Property' &&
			!property.computed &&
			staticKey(property.key, false) === key
		)
			return unwrapped(property.value);
	return undefined;
}

function namesIdentifier(node: Node, name: string): boolean {
	let names = false;
	walk(node, {
		Identifier(identifier, path) {
			if (identifier.name !== name) return;
			names = true;
			path.stop();
		},
	});
	return names;
}

const isTransparent = (node: Node) => is.Wrapper(node) || node.type === 'ChainExpression';

function isRead(kind: ValueKind, method: string): boolean {
	if (kind === 'primitive' || kind === 'regexp') return true;
	if (kind === 'unknown') return false;
	if (kind === 'date')
		return method.startsWith('get') || method.startsWith('to') || method === 'valueOf';
	return READS[kind].has(method) || OBJECT_READS.has(method);
}

// The kind of the value at `path` inside a literal, as far as the literal shows it.
function kindAtPath(init: Node, path: ReadonlyArray<string | null>): ValueKind {
	let current: Node | undefined = unwrapped(init);
	for (const key of path) {
		const kind = valueKind(current);
		if (kind === 'primitive') return 'primitive';
		if (key === null) return 'unknown';
		if (current?.type === 'ObjectExpression') current = propertyValue(current, key);
		else if (kind === 'array' && key === 'length') return 'primitive';
		else return 'unknown';
	}
	return valueKind(current);
}

function valueKind(node: Node | undefined): ValueKind {
	switch (node?.type) {
		case 'ArrayExpression':
			return 'array';
		case 'ObjectExpression':
			return 'object';
		case 'Literal':
			return 'regex' in node ? 'regexp' : 'primitive';
		case 'TemplateLiteral':
			return 'primitive';
		case 'NewExpression':
			return CONSTRUCTED[getIdentifierName(node.callee) ?? ''] ?? 'unknown';
		default:
			return 'unknown';
	}
}

function unwrapped(node: Node): Node {
	let current = node;
	while (is.Wrapper(current) || current.type === 'ChainExpression') current = current.expression;
	return current;
}
