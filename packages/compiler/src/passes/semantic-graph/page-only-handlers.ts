import type { AssignmentExpression, CallExpression, Node } from '@markless/yuku/yuku';
import { graphBindingMap } from '../../artifact-helpers/graph-paths.ts';
import { forEachChildNode, isFunctionNode, staticKey, unwrapTypeAssertion, type FunctionNode } from '../../ast/nodes.ts';
import { functionNamed } from './event-field-reads.ts';
import type { ModuleBinding, ModuleSemantics } from './shared-ast.ts';
import type { WalkState } from './types.ts';

/** What a value in a handler is: `plain` is data of the page, whose own methods reach nothing outside it; `options` holds a menu's own elements. */
type Kind = 'event' | 'field' | 'options' | 'plain' | 'other';

const EVENT_METHODS: ReadonlySet<string> = new Set([
	'preventDefault',
	'stopPropagation',
	'stopImmediatePropagation',
]);
const FIELD_VALUES: ReadonlySet<string> = new Set([
	'checked',
	'dataset',
	'id',
	'index',
	'label',
	'name',
	'selected',
	'selectedIndex',
	'text',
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
/** What a list of a menu's options gives for each of its methods; a method not named here is not followed. */
const OPTION_METHODS: Readonly<Record<string, Kind | undefined>> = {
	at: 'field',
	every: 'plain',
	filter: 'options',
	find: 'field',
	findIndex: 'plain',
	forEach: 'plain',
	map: 'plain',
	reduce: 'plain',
	slice: 'options',
	some: 'plain',
};
const STORES_ITS_VALUE: ReadonlySet<string> = new Set(['=', '||=', '&&=', '??=']);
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
	isPageValue: (binding: ModuleBinding, name: string) => boolean,
): boolean {
	const root = handler ? analyzedFunction(semantic, handler) : null;
	if (!root) return false;
	const parameters = new Map<FunctionNode, ReadonlyArray<Kind>>([[root, ['event']]]);
	const written = new Set<FunctionNode>();
	let settled = false;
	const isGlobal = (input: Node, names: ReadonlySet<string>) =>
		isUnbound(bare(input), names);
	const isUnbound = (node: Node, names: ReadonlySet<string>) =>
		node.type === 'Identifier' && names.has(node.name) && !semantic.referenceOf(node)?.binding;

	const memberOf = (kind: Kind, name: string | null): Kind => {
		if (kind === 'plain') return 'plain';
		if (kind === 'event' && (name === 'target' || name === 'currentTarget')) return 'field';
		if (kind === 'field' && (name === 'options' || name === 'selectedOptions')) return 'options';
		if (kind === 'options') return name === 'length' ? 'plain' : name === null || /^\d+$/.test(name) ? 'field' : 'other';
		return kind === 'field' && name !== null && FIELD_VALUES.has(name) ? 'plain' : 'other';
	};

	const elementOf = (kind: Kind): Kind => (kind === 'options' ? 'field' : kind === 'plain' ? 'plain' : 'other');
	const storedKind = ({ operator, right }: AssignmentExpression, seen: ReadonlySet<Node> = new Set()): Kind =>
		STORES_ITS_VALUE.has(operator) ? kindOf(right, seen) : 'plain';

	// A declared name takes its kind from what its pattern takes apart.
	const declaredKind = (name: Node, seen: ReadonlySet<Node>): Kind => {
		const parent = semantic.parentOf(name);
		if (!parent) return 'other';
		if (isFunctionNode(parent)) return parameters.get(parent)?.[parent.params.findIndex((param) => param === name)] ?? 'other';
		if (parent.type === 'AssignmentPattern') return parent.left === name && kindOf(parent.right, seen) === 'plain' ? declaredKind(parent, seen) : 'other';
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
		return loop?.type === 'ForOfStatement' ? elementOf(kindOf(loop.right, seen)) : 'plain';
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
		if (!inHandler(binding)) return isPageValue(binding, node.name) ? 'plain' : 'other';
		const [declared, ...others] = binding.declarations;
		if (!declared || others.length || seen.has(declared)) return seen.has(declared!) ? 'plain' : 'other';
		const kind = declaredKind(declared, new Set([...seen, declared]));
		if (kind !== 'plain') return binding.references.some((reference) => reference.isWrite) ? 'other' : kind;
		// A local given another value later holds that one as well.
		return binding.references.every(({ node: written, isWrite }) => {
			const parent = isWrite ? semantic.parentOf(written) : undefined;
			const inner = new Set([...seen, declared]);
			if (parent?.type === 'ForOfStatement') return elementOf(kindOf(parent.right, inner)) === 'plain';
			return parent?.type !== 'AssignmentExpression' || storedKind(parent, inner) === 'plain';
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
				return storedKind(node, seen);
			case 'ArrayExpression':
				if (node.elements.length && node.elements.every((one) => one?.type === 'SpreadElement' && kindOf(one.argument, seen) === 'options')) return 'options';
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
				return callKind(node, seen);
			default:
				return 'other';
		}
	}

	const calledFunction = (callee: Node) => (isFunctionNode(callee) ? callee : functionNamed(semantic, callee));

	const listsOptions = ({ arguments: [first] }: CallExpression, seen: ReadonlySet<Node>) =>
		!!first && kindOf(first, seen) === 'options';

	function callKind(node: CallExpression, seen: ReadonlySet<Node>): Kind {
		const callee = bare(node.callee);
		const called = calledFunction(callee);
		if (called) {
			if (node.arguments.some((argument) => argument.type === 'SpreadElement')) return 'other';
			runs(called, node.arguments.map((argument) => kindOf(argument, seen)));
			return returnedKind(called, seen);
		}
		if (isGlobal(callee, DATA_FUNCTIONS)) return 'plain';
		if (callee.type !== 'MemberExpression') return 'other';
		const name = staticKey(callee.property, callee.computed);
		if (name === null) return 'other';
		if (isGlobal(callee.object, DATA_NAMESPACES))
			return name === 'from' && !node.arguments[1] && listsOptions(node, seen) ? 'options' : 'plain';
		const kind = kindOf(callee.object, seen);
		if (kind === 'options') return (Object.hasOwn(OPTION_METHODS, name) && OPTION_METHODS[name]) || 'other';
		return kind === 'plain' && DATA_METHODS.has(name) ? 'plain' : 'other';
	}

	function returnedKind(called: FunctionNode, seen: ReadonlySet<Node>): Kind {
		if (seen.has(called)) return 'plain';
		if (called.async || called.generator || !called.body) return 'other';
		const inner = new Set([...seen, called]);
		if (called.body.type !== 'BlockStatement') return kindOf(called.body, inner);
		let kept = true;
		const walk = (node: Node) => {
			if (node.type === 'ReturnStatement' && node.argument) kept &&= kindOf(node.argument, inner) === 'plain';
			forEachChildNode(node, (child) => {
				if (kept && !isFunctionNode(child)) walk(child);
			});
		};
		walk(called.body);
		return kept ? 'plain' : 'other';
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
		settled = false;
	};

	const callStays = (node: CallExpression): boolean => {
		const callee = bare(node.callee);
		if (callee.type === 'MemberExpression' && kindOf(callee.object) === 'event')
			return EVENT_METHODS.has(staticKey(callee.property, callee.computed) ?? '');
		const kind = callKind(node, new Set());
		if (calledFunction(callee)) return !node.arguments.some((argument) => argument.type === 'SpreadElement');
		if (kind === 'other') return false;
		const ofOptions = callee.type === 'MemberExpression' && kindOf(callee.object) === 'options';
		const listed = callee.type === 'MemberExpression' && isGlobal(callee.object, DATA_NAMESPACES) && staticKey(callee.property, callee.computed) === 'from' && listsOptions(node, new Set());
		const reduces = ofOptions && staticKey(callee.property, callee.computed) === 'reduce';
		return node.arguments.every((argument, at) => {
			const handed = calledFunction(bare(argument));
			if (!handed) return isGlobal(argument, DATA_FUNCTIONS) || (listed && at === 0) || allPlain([argument], new Set());
			runs(handed, ofOptions || listed ? [...(reduces ? (['plain'] as const) : []), 'field', 'plain', 'options'] : []);
			return returnedKind(handed, new Set()) === 'plain';
		});
	};

	const writeStays = (input: Node): boolean => {
		const target = bare(input);
		if (target.type === 'MemberExpression') return kindOf(target.object) === 'plain';
		if (target.type !== 'Identifier') return false;
		const binding = semantic.referenceOf(target)?.binding;
		return !!binding && (inHandler(binding) || isPageValue(binding, target.name));
	};
	// A name of the handler itself is read for what it holds wherever it is used; anything else has to be given plain data.
	const keepsPlain = (input: Node, kind: () => Kind) => {
		const target = bare(input);
		const binding = target.type === 'Identifier' ? semantic.referenceOf(target)?.binding : undefined;
		return writeStays(input) && ((!!binding && inHandler(binding)) || kind() === 'plain');
	};

	const stays = (node: Node): boolean => {
		if (SUSPENDS_OR_LOADS.has(node.type)) return false;
		if (node.type === 'CallExpression' && !callStays(node)) return false;
		if (node.type === 'NewExpression' && !(isGlobal(node.callee, DATA_CLASSES) && allPlain(node.arguments, new Set()))) return false;
		if (node.type === 'AssignmentExpression' && !keepsPlain(node.left, () => storedKind(node))) return false;
		if (node.type === 'ForOfStatement' && node.left.type !== 'VariableDeclaration' && !keepsPlain(node.left, () => elementOf(kindOf(node.right)))) return false;
		if (node.type === 'ForInStatement' && node.left.type !== 'VariableDeclaration' && !writeStays(node.left)) return false;
		if (node.type === 'UpdateExpression' && !writeStays(node.argument)) return false;
		if (node.type === 'UnaryExpression' && node.operator === 'delete' && !writeStays(node.argument)) return false;
		let kept = true;
		forEachChildNode(node, (child) => {
			// A function written here is read where it is called.
			if (isFunctionNode(child)) written.add(child);
			else if (kept) kept = stays(child);
		});
		return kept;
	};

	// What one call hands a function can change what another reads, so all are read again until nothing changes.
	while (!settled) {
		settled = true;
		for (const run of parameters.keys()) {
			if (run.async || run.generator) return false;
			if (![...run.params, run.body].every((part) => !part || stays(part))) return false;
		}
	}
	// One that nothing here calls, such as a getter, may run without a call.
	return [...written].every((each) => parameters.has(each));
}

const EDITS: ReadonlySet<string> = new Set(['input', 'change']);
const TICKED: ReadonlySet<string | undefined> = new Set(['checkbox', 'radio']);

/** Whether a choice this event hears goes back to what the page was sent with. */
export function undoesRefill({ eventName, refill }: { readonly eventName: string; readonly refill?: boolean }): boolean {
	return refill === false || (!refill && EDITS.has(eventName.slice(eventName.lastIndexOf('.') + 1)));
}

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
	if (eventName === 'click') return TICKED.has(host?.inputType) || host?.inputType === 'unknown' ? { refill: false } : {};
	if (!EDITS.has(eventName.slice(eventName.lastIndexOf('.') + 1))) return {};
	const typed =
		host?.tagName === 'textarea' ||
		(host?.tagName === 'input' && host.inputType !== 'unknown' && !TICKED.has(host.inputType));
	return typed || changesPageOnly(state.semantic(), handler, (binding, name) => isPageValue(binding, name, state)) ? { refill: true } : {};
}

// A state of this component that is not saved in the browser, or a row of a list that is one.
function isPageValue(
	declared: ModuleBinding,
	name: string,
	{ graph, semantic, currentComponentName, currentKeyedRepeatScopeIds }: Parameters<typeof refillField>[3],
): boolean {
	// The module may use the same name for something of its own.
	if (!declared.declarations.some((one) => [...semantic().ancestors(one)].some(isFunctionNode))) return false;
	const bindings = graphBindingMap(graph, null, currentComponentName);
	const row = graph.keyedRepeats.findLast(
		({ id, itemName, itemAliases }) =>
			currentKeyedRepeatScopeIds.includes(id) && (itemName === name || itemAliases?.some((alias) => alias.name === name)),
	);
	let list = row;
	while (list && !list.collectionGraphNodeId && list.enclosingRepeatId) {
		const { enclosingRepeatId } = list;
		list = graph.keyedRepeats.find(({ id }) => id === enclosingRepeatId);
		if (!list) return false;
	}
	const source = list;
	const binding = source
		? [...bindings.values()].find(({ id }) => id === source.collectionGraphNodeId) ?? bindings.get(source.collectionSource)
		: bindings.get(name);
	return binding?.kind === 'state' && !binding.storage;
}
