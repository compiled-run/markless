import type { Node, NodeType, TSPropertySignature, TSSignature } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { asNodes, getIdentifierName, staticKey } from '../../ast/nodes.ts';
import type { ModuleSemantics } from './shared-ast.ts';

type Scope = ReturnType<ModuleSemantics['scopeOf']>;

/** A step down a state value: one element of an array (any of them without `at`), or one named property. */
export type ValueStep = { readonly element: true; readonly at?: number } | { readonly property: string };

/** What sits at a path inside a state's value, read from its starting value or its declared type. */
export type ValueShape = 'array' | 'keyed' | 'unknown';

const KEYED_CONSTRUCTORS = new Set(['Map', 'Set', 'WeakMap', 'WeakSet']);
const KEYED_TYPES = new Set(['Map', 'Set', 'WeakMap', 'WeakSet', 'ReadonlyMap', 'ReadonlySet']);
const ARRAY_TYPES = new Set(['Array', 'ReadonlyArray']);
const ASSERTIONS = [
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSTypeAssertion',
] as const satisfies readonly NodeType[];

/**
 * The shape at `steps` inside the state `stateName` names where `from` stands. The starting
 * value decides first, then the type argument or an `as`/`satisfies` type; anything neither
 * pins down, or that two elements disagree on, is unknown.
 */
export function stateValueShape(
	semantic: ModuleSemantics,
	stateName: string,
	from: Scope,
	steps: ReadonlyArray<ValueStep>,
): ValueShape {
	const binding = from.lookup(stateName);
	const declaration = binding?.declarations[0];
	const declarator = declaration && semantic.parentOf(declaration);
	const call = declarator?.type === 'VariableDeclarator' ? declarator.init : null;
	if (call?.type !== 'CallExpression') return 'unknown';
	const value = valueShape(call.arguments[0], steps, semantic);
	if (value !== 'unknown') return value;
	return typeShape(call.typeArguments?.params[0], steps, semantic, new Set());
}

function valueShape(
	node: Node | undefined,
	steps: ReadonlyArray<ValueStep>,
	semantic: ModuleSemantics,
): ValueShape {
	if (!node) return 'unknown';
	if (node.type === 'ParenthesizedExpression') return valueShape(node.expression, steps, semantic);
	if (is.oneOf(node, ASSERTIONS)) {
		const value = valueShape(node.expression, steps, semantic);
		return value !== 'unknown'
			? value
			: typeShape(node.typeAnnotation, steps, semantic, new Set());
	}
	const [step, ...rest] = steps;
	if (!step) {
		if (node.type === 'ArrayExpression') return 'array';
		return node.type === 'NewExpression' && isGlobal(node.callee, KEYED_CONSTRUCTORS, semantic)
			? 'keyed'
			: 'unknown';
	}
	if ('element' in step) {
		if (node.type !== 'ArrayExpression') return 'unknown';
		const elements = asNodes(node.elements);
		if (elements.some((element) => element.type === 'SpreadElement')) return 'unknown';
		if (step.at !== undefined) return valueShape(node.elements[step.at] ?? undefined, rest, semantic);
		return agree(elements.map((element) => valueShape(element, rest, semantic)));
	}
	if (node.type !== 'ObjectExpression') return 'unknown';
	let found: Node | undefined;
	for (const property of node.properties) {
		if (property.type !== 'Property' || property.computed) return 'unknown';
		if (staticKey(property.key, false) === step.property) found = property.value;
	}
	return valueShape(found, rest, semantic);
}

function typeShape(
	node: Node | null | undefined,
	steps: ReadonlyArray<ValueStep>,
	semantic: ModuleSemantics,
	seen: Set<Node>,
): ValueShape {
	if (!node || seen.has(node)) return 'unknown';
	if (node.type === 'TSTypeAnnotation' || node.type === 'TSParenthesizedType')
		return typeShape(node.typeAnnotation, steps, semantic, seen);
	const [step, ...rest] = steps;
	if (node.type === 'TSArrayType') {
		if (!step) return 'array';
		return 'element' in step ? typeShape(node.elementType, rest, semantic, seen) : 'unknown';
	}
	if (node.type === 'TSTypeReference') {
		const name = getIdentifierName(node.typeName);
		const local = name ? semantic.scopeOf(node).lookup(name, 'type') : null;
		if (name && !local) {
			if (KEYED_TYPES.has(name)) return step ? 'unknown' : 'keyed';
			if (!ARRAY_TYPES.has(name)) return 'unknown';
			if (!step) return 'array';
			return 'element' in step
				? typeShape(node.typeArguments?.params[0], rest, semantic, seen)
				: 'unknown';
		}
		const declaration = local?.declarations[0];
		const declared = declaration && semantic.parentOf(declaration);
		if (!declared) return 'unknown';
		seen.add(node);
		if (declared.type === 'TSTypeAliasDeclaration')
			return typeShape(declared.typeAnnotation, steps, semantic, seen);
		if (declared.type === 'TSInterfaceDeclaration' && declared.extends.length === 0)
			return membersShape(declared.body.body, steps, semantic, seen);
		return 'unknown';
	}
	if (node.type === 'TSTypeLiteral') return membersShape(node.members, steps, semantic, seen);
	return 'unknown';
}

function membersShape(
	members: ReadonlyArray<TSSignature>,
	steps: ReadonlyArray<ValueStep>,
	semantic: ModuleSemantics,
	seen: Set<Node>,
): ValueShape {
	const [step, ...rest] = steps;
	if (!step || 'element' in step) return 'unknown';
	const member = members.find(
		(candidate): candidate is TSPropertySignature =>
			candidate.type === 'TSPropertySignature' &&
			!candidate.computed &&
			staticKey(candidate.key, false) === step.property,
	);
	return typeShape(member?.typeAnnotation, rest, semantic, seen);
}

function agree(shapes: ReadonlyArray<ValueShape>): ValueShape {
	if (shapes.length === 0) return 'unknown';
	if (shapes.includes('keyed')) return 'keyed';
	return shapes.every((shape) => shape === 'array') ? 'array' : 'unknown';
}

// `Map`, not a local that shadows it.
function isGlobal(node: Node, names: ReadonlySet<string>, semantic: ModuleSemantics): boolean {
	return (
		node.type === 'Identifier' &&
		names.has(node.name) &&
		!semantic.scopeOf(node).lookup(node.name)
	);
}
