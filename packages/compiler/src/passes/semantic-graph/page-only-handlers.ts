import type { Node } from '@markless/yuku/yuku';
import { graphBindingMap } from '../../artifact-helpers/graph-paths.ts';
import { forEachChildNode, isFunctionNode, staticKey, unwrapTypeAssertion, type FunctionNode } from '../../ast/nodes.ts';
import { functionNamed } from './event-field-reads.ts';
import type { ModuleBinding, ModuleSemantics } from './shared-ast.ts';
import type { WalkState } from './types.ts';

/** What a value in a handler is: `plain` is data of the page, whose own methods reach nothing outside it. */
type Kind = 'event' | 'field' | 'plain' | 'other';

const EVENT_METHODS: ReadonlySet<string> = new Set([
	'preventDefault',
	'stopPropagation',
	'stopImmediatePropagation',
]);
const FIELD_VALUES: ReadonlySet<string> = new Set([
	'checked',
	'dataset',
	'id',
	'name',
	'options',
	'selectedIndex',
	'selectedOptions',
	'type',
	'value',
	'valueAsDate',
	'valueAsNumber',
]);
const DATA_METHODS: ReadonlySet<string> = new Set(
	[Array, Boolean, Date, Map, Number, Object, RegExp, Set, String].flatMap(({ prototype }) =>
		Object.getOwnPropertyNames(prototype),
	),
);
const DATA_FUNCTIONS: ReadonlySet<string> = new Set([
	'BigInt',
	'Boolean',
	'Number',
	'String',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt',
	'structuredClone',
]);
const DATA_NAMESPACES: ReadonlySet<string> = new Set(['Array', 'Date', 'JSON', 'Math', 'Number', 'Object', 'String']);
const DATA_CLASSES: ReadonlySet<string> = new Set(['Date', 'Map', 'Set']);
const SUSPENDS_OR_LOADS: ReadonlySet<Node['type']> = new Set<Node['type']>([
	'AwaitExpression',
	'ImportExpression',
	'TaggedTemplateExpression',
	'YieldExpression',
]);

// The analyzed module's own node for a function of another parse of it; one that names nothing is left out.
function analyzedFunction(semantic: ModuleSemantics, { start, end }: Node): FunctionNode | null {
	const inside = semantic.references.find(({ node }) => node.start >= start && node.end <= end)?.node;
	if (!inside) return null;
	for (const node of semantic.ancestors(inside))
		if (node.start === start && node.end === end && isFunctionNode(node)) return node;
	return inside.start === start && inside.end === end ? functionNamed(semantic, inside) : null;
}

function bare(input: Node): Node {
	const node = unwrapTypeAssertion(input) ?? input;
	return node.type === 'ParenthesizedExpression' ? bare(node.expression) : node;
}

/**
 * Whether all a handler does is change values of the page. Anything the build cannot follow counts as doing more:
 * a call to a prop, an import or a browser global, a write to anything but `isPageValue` names and the handler's own locals.
 */
export function changesPageOnly(
	semantic: ModuleSemantics,
	handler: Node | undefined,
	isPageValue: (name: string) => boolean,
): boolean {
	const root = handler ? analyzedFunction(semantic, handler) : null;
	if (!root) return false;
	const parameters = new Map<FunctionNode, ReadonlyArray<Kind>>([[root, ['event']]]);
	const pending: FunctionNode[] = [root];
	const isGlobal = (input: Node, names: ReadonlySet<string>) =>
		isUnbound(bare(input), names);
	const isUnbound = (node: Node, names: ReadonlySet<string>) =>
		node.type === 'Identifier' && names.has(node.name) && !semantic.referenceOf(node)?.binding;

	const memberOf = (kind: Kind, name: string | null): Kind => {
		if (kind === 'plain') return 'plain';
		if (kind === 'event' && (name === 'target' || name === 'currentTarget')) return 'field';
		return kind === 'field' && name !== null && FIELD_VALUES.has(name) ? 'plain' : 'other';
	};

	// A declared name takes its kind from what its pattern takes apart.
	const declaredKind = (name: Node, seen: ReadonlySet<Node>): Kind => {
		const parent = semantic.parentOf(name);
		if (!parent) return 'other';
		if (isFunctionNode(parent)) return parameters.get(parent)?.[parent.params.findIndex((param) => param === name)] ?? 'other';
		if (parent.type === 'AssignmentPattern') return parent.left === name ? declaredKind(parent, seen) : 'other';
		if (parent.type === 'Property') {
			const pattern = semantic.parentOf(parent);
			return pattern?.type === 'ObjectPattern'
				? memberOf(declaredKind(pattern, seen), staticKey(parent.key, parent.computed))
				: 'other';
		}
		if (parent.type === 'ArrayPattern' || parent.type === 'RestElement')
			return declaredKind(parent, seen) === 'plain' ? 'plain' : 'other';
		if (parent.type !== 'VariableDeclarator') return 'other';
		if (parent.init) return kindOf(parent.init, seen);
		const declaration = semantic.parentOf(parent);
		const loop = declaration && semantic.parentOf(declaration);
		return loop?.type === 'ForOfStatement' ? kindOf(loop.right, seen) : 'plain';
	};

	const inHandler = (binding: ModuleBinding) => {
		const [declared] = binding.declarations;
		return (
			!!declared &&
			[...parameters.keys()].some((span) => declared.start >= span.start && declared.end <= span.end)
		);
	};
	const nameKind = (node: Node & { readonly name: string }, seen: ReadonlySet<Node>): Kind => {
		const binding = semantic.referenceOf(node)?.binding;
		if (!binding) return node.name === 'undefined' || node.name === 'NaN' || node.name === 'Infinity' ? 'plain' : 'other';
		if (!inHandler(binding)) return isPageValue(node.name) ? 'plain' : 'other';
		const [declared, ...others] = binding.declarations;
		if (!declared || others.length || seen.has(declared)) return seen.has(declared!) ? 'plain' : 'other';
		const kind = declaredKind(declared, new Set([...seen, declared]));
		if (kind !== 'plain') return binding.references.some((reference) => reference.isWrite) ? 'other' : kind;
		// A local given another value later holds that one as well.
		return binding.references.every(({ node: written, isWrite }) => {
			const parent = isWrite ? semantic.parentOf(written) : undefined;
			return (
				parent?.type !== 'AssignmentExpression' ||
				kindOf(parent.right, new Set([...seen, declared])) === 'plain'
			);
		})
			? 'plain'
			: 'other';
	};

	const allPlain = (nodes: ReadonlyArray<Node | null>, seen: ReadonlySet<Node>) =>
		nodes.every((node) => !node || kindOf(node.type === 'SpreadElement' ? node.argument : node, seen) === 'plain');

	function kindOf(input: Node, seen: ReadonlySet<Node> = new Set()): Kind {
		const node = bare(input);
		switch (node.type) {
			case 'Literal':
			case 'TemplateLiteral':
			case 'BinaryExpression':
			case 'UnaryExpression':
			case 'UpdateExpression':
				return 'plain';
			case 'Identifier':
				return nameKind(node, seen);
			case 'ChainExpression':
				return kindOf(node.expression, seen);
			case 'MemberExpression':
				return memberOf(kindOf(node.object, seen), staticKey(node.property, node.computed));
			case 'LogicalExpression':
				return allPlain([node.left, node.right], seen) ? 'plain' : 'other';
			case 'ConditionalExpression':
				return allPlain([node.consequent, node.alternate], seen) ? 'plain' : 'other';
			case 'AssignmentExpression':
				return kindOf(node.right, seen);
			case 'ArrayExpression':
				return allPlain(node.elements, seen) ? 'plain' : 'other';
			case 'ObjectExpression':
				return allPlain(
					node.properties.map((entry) => (entry.type === 'Property' ? entry.value : entry)),
					seen,
				)
					? 'plain'
					: 'other';
			case 'NewExpression':
				return isGlobal(node.callee, DATA_CLASSES) ? 'plain' : 'other';
			case 'CallExpression':
				return isDataCall(node.callee, seen) ? 'plain' : 'other';
			default:
				return 'other';
		}
	}

	function isDataCall(input: Node, seen: ReadonlySet<Node>): boolean {
		const callee = bare(input);
		if (isGlobal(callee, DATA_FUNCTIONS)) return true;
		if (callee.type !== 'MemberExpression') return false;
		const name = staticKey(callee.property, callee.computed);
		if (name === null) return false;
		return isGlobal(callee.object, DATA_NAMESPACES) || (DATA_METHODS.has(name) && kindOf(callee.object, seen) === 'plain');
	}

	// The kinds a function of this file is given; one called in two ways holds what both agree on.
	const runs = (called: FunctionNode, given: ReadonlyArray<Kind>) => {
		const before = parameters.get(called);
		const kinds = called.params.map((_, at) => {
			const kind = given[at] ?? 'plain';
			return !before || before[at] === kind ? kind : 'other';
		});
		if (before?.every((kind, at) => kind === kinds[at])) return;
		parameters.set(called, kinds);
		pending.push(called);
	};

	const callStays = (node: Node & { readonly callee: Node; readonly arguments: ReadonlyArray<Node> }): boolean => {
		const callee = bare(node.callee);
		if (callee.type === 'MemberExpression' && kindOf(callee.object) === 'event')
			return EVENT_METHODS.has(staticKey(callee.property, callee.computed) ?? '');
		const called = isFunctionNode(callee) ? callee : functionNamed(semantic, callee);
		if (called) {
			if (node.arguments.some((argument) => argument.type === 'SpreadElement')) return false;
			runs(called, node.arguments.map((argument) => kindOf(argument)));
			return true;
		}
		if (!isDataCall(callee, new Set())) return false;
		return node.arguments.every((argument) => {
			const handed = isFunctionNode(argument) ? argument : functionNamed(semantic, argument);
			if (handed) runs(handed, handed.params.map(() => 'plain'));
			return !!handed || isGlobal(argument, DATA_FUNCTIONS) || allPlain([argument], new Set());
		});
	};

	const writeStays = (input: Node): boolean => {
		const target = bare(input);
		if (target.type === 'MemberExpression') return kindOf(target.object) === 'plain';
		if (target.type !== 'Identifier') return false;
		const binding = semantic.referenceOf(target)?.binding;
		return !!binding && (inHandler(binding) || isPageValue(target.name));
	};

	const stays = (node: Node): boolean => {
		if (SUSPENDS_OR_LOADS.has(node.type)) return false;
		if (node.type === 'CallExpression' && !callStays(node)) return false;
		if (node.type === 'NewExpression' && !isGlobal(node.callee, DATA_CLASSES)) return false;
		if (node.type === 'AssignmentExpression' && !writeStays(node.left)) return false;
		if (node.type === 'UpdateExpression' && !writeStays(node.argument)) return false;
		if (node.type === 'UnaryExpression' && node.operator === 'delete' && !writeStays(node.argument)) return false;
		let kept = true;
		forEachChildNode(node, (child) => {
			// A function written here runs when something calls it, which reads it then.
			if (kept && !isFunctionNode(child)) kept = stays(child);
		});
		return kept;
	};

	for (const run of pending) {
		if (run.async || run.generator) return false;
		if (![...run.params, run.body].every((part) => !part || stays(part))) return false;
	}
	return true;
}

const EDITS: ReadonlySet<string> = new Set(['input', 'change']);
const TICKED: ReadonlySet<string | undefined> = new Set(['checkbox', 'radio']);

/**
 * The `refill` entry of an event record or a callback prop: whether the handler may run for what a browser put back in
 * a field. A text field's always may. A press of a tick box is no edit to run again, so its refill is undone.
 */
export function refillField(
	handler: Node | undefined,
	eventName: string,
	hostNodeId: string | null,
	state: Pick<WalkState, 'semantic' | 'target' | 'graph' | 'currentComponentName' | 'currentKeyedRepeatScopeIds'>,
): { readonly refill?: boolean } {
	if (state.target && state.target !== 'web') return {};
	const host = hostNodeId ? state.graph.hostNodes.find(({ id }) => id === hostNodeId) : undefined;
	if (eventName === 'click') return TICKED.has(host?.inputType) ? { refill: false } : {};
	if (!EDITS.has(eventName.slice(eventName.lastIndexOf('.') + 1))) return {};
	const typed =
		host?.tagName === 'textarea' ||
		(host?.tagName === 'input' && host.inputType !== 'unknown' && !TICKED.has(host.inputType));
	return typed || changesPageOnly(state.semantic(), handler, (name) => isPageValue(name, state)) ? { refill: true } : {};
}

// A state of this component that is not saved in the browser, or a row of a list that is one.
function isPageValue(
	name: string,
	{ graph, currentComponentName, currentKeyedRepeatScopeIds }: Parameters<typeof refillField>[3],
): boolean {
	const bindings = graphBindingMap(graph, null, currentComponentName);
	const row = graph.keyedRepeats.findLast(
		({ id, itemName, itemAliases }) =>
			currentKeyedRepeatScopeIds.includes(id) && (itemName === name || itemAliases?.some((alias) => alias.name === name)),
	);
	const binding = row
		? [...bindings.values()].find(({ id }) => id === row.collectionGraphNodeId) ?? bindings.get(row.collectionSource)
		: bindings.get(name);
	return binding?.kind === 'state' && !binding.storage;
}
