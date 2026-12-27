import type { CallExpression, Node, ObjectExpression } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	asNodes,
	isFunctionExpressionNode,
	ownReturns,
	staticKey,
	type FunctionNode,
} from '../../ast/nodes.ts';
import type { SemanticValueSet } from '../../artifacts.ts';

const UNKNOWN: SemanticValueSet = { kind: 'unknown' };

// Array methods whose result holds only the receiver's own elements.
const KEEPS_ELEMENTS = new Set(['filter', 'slice', 'reverse', 'sort', 'toSorted', 'toReversed']);

/** What a function can return: the union of its `return` arguments, or its expression body; unknown when none is known. */
export function returnsOf(fn: FunctionNode | undefined): SemanticValueSet {
	if (!fn?.body || fn.generator) return UNKNOWN;
	const { body } = fn;
	if (body.type !== 'BlockStatement') return valueSetOf(body);
	const returned = ownReturns(body).map(
		({ argument }): SemanticValueSet =>
			argument ? valueSetOf(argument) : { kind: 'literals', values: [null] },
	);
	return returned.length === 0 ? UNKNOWN : returned.reduce(union);
}

/** The values an expression can give, as far as its own syntax tells: literals, object fields and array elements. */
export function valueSetOf(node: Node): SemanticValueSet {
	switch (node.type) {
		case 'Literal': {
			const value = node.value;
			return value === null ||
				typeof value === 'string' ||
				typeof value === 'number' ||
				typeof value === 'boolean'
				? { kind: 'literals', values: [value] }
				: UNKNOWN;
		}
		case 'TemplateLiteral':
			return node.expressions.length === 0
				? {
						kind: 'literals',
						values: [node.quasis.map((quasi) => quasi.value.cooked ?? '').join('')],
					}
				: UNKNOWN;
		case 'ParenthesizedExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
			return valueSetOf(node.expression);
		case 'AwaitExpression':
			return valueSetOf(node.argument);
		case 'ConditionalExpression':
			return union(valueSetOf(node.consequent), valueSetOf(node.alternate));
		case 'LogicalExpression':
			return union(valueSetOf(node.left), valueSetOf(node.right));
		case 'ObjectExpression':
			return objectOf(node);
		case 'ArrayExpression': {
			const elements: SemanticValueSet[] = [];
			for (const element of asNodes(node.elements)) {
				if (element.type === 'SpreadElement') {
					const spread = valueSetOf(element.argument);
					if (spread.kind !== 'array') return { kind: 'array', elements: UNKNOWN };
					elements.push(spread.elements);
				} else elements.push(valueSetOf(element));
			}
			return {
				kind: 'array',
				elements: elements.length === 0 ? UNKNOWN : elements.reduce(union),
			};
		}
		case 'CallExpression':
			return callOf(node);
		default:
			return UNKNOWN;
	}
}

function callOf({ callee, arguments: [callback] }: CallExpression): SemanticValueSet {
	if (callee.type === 'Identifier') return { kind: 'call', callee: callee.name };
	if (!is.StaticMemberExpression(callee)) return UNKNOWN;
	const method = callee.property.name;
	if (method === 'map')
		return {
			kind: 'array',
			elements: isFunctionExpressionNode(callback) ? returnsOf(callback) : UNKNOWN,
		};
	if (KEEPS_ELEMENTS.has(method)) {
		const receiver = valueSetOf(callee.object);
		return receiver.kind === 'array' || receiver.kind === 'call' ? receiver : UNKNOWN;
	}
	return UNKNOWN;
}

function objectOf(node: ObjectExpression): SemanticValueSet {
	let fields: Record<string, SemanticValueSet> = {};
	for (const property of node.properties) {
		if (property.type === 'SpreadElement') {
			const spread = valueSetOf(property.argument);
			// A spread of unknown keys may replace any field written before it.
			fields = spread.kind === 'object' ? { ...fields, ...spread.fields } : {};
			continue;
		}
		if (property.computed || property.kind !== 'init') continue;
		const name = staticKey(property.key, false);
		if (name === null) continue;
		fields[name] = property.shorthand ? UNKNOWN : valueSetOf(property.value);
	}
	return { kind: 'object', fields };
}

/** Either set's values: literals join, objects join field by field, arrays join their elements; anything else is unknown. */
export function union(a: SemanticValueSet, b: SemanticValueSet): SemanticValueSet {
	if (a.kind === 'literals' && b.kind === 'literals')
		return { kind: 'literals', values: [...new Set([...a.values, ...b.values])] };
	if (a.kind === 'array' && b.kind === 'array')
		return { kind: 'array', elements: union(a.elements, b.elements) };
	if (a.kind === 'object' && b.kind === 'object') {
		const fields: Record<string, SemanticValueSet> = {};
		for (const name of Object.keys(a.fields))
			if (Object.hasOwn(b.fields, name))
				fields[name] = union(a.fields[name]!, b.fields[name]!);
		return { kind: 'object', fields };
	}
	if (a.kind === 'call' && b.kind === 'call' && a.callee === b.callee) return a;
	return UNKNOWN;
}
