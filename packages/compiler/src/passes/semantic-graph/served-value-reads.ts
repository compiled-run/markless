import { PROTOCOL_EVERY_ITEM } from '@markless/serializer';
import type { Binding, Node } from '@markless/yuku/yuku';
import type {
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticServedValueRead,
} from '../../artifacts.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import type { MutableSemanticGraphArtifact } from './types.ts';

type NodeOf<Type extends Node['type']> = Extract<Node, { readonly type: Type }>;
type Paths = ReadonlyArray<ReadonlyArray<string>>;

type ReadContext = {
	readonly semantic: ModuleSemantics;
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
};

const MAX_FOLLOWED_BINDINGS = 8;

/**
 * What code can read of each async value a component settles on the server, from every reference
 * the analyzer resolves to it: a member chain reads one path, a `@for` row reads each item along the
 * row's own reads, and a component prop reads what the child reads of that prop. Any other use (a
 * call, a spread, rendering it whole, a child whose reads are unknown) reads the whole value from
 * that point. A reference anywhere counts, whether or not it runs in the browser.
 */
export function collectServedValueReads(
	graph: MutableSemanticGraphArtifact,
	context: ReadContext,
): void {
	const tracked = trackedComputedBindings(graph, context.semantic);
	const asyncBindings = [...tracked].filter(([, binding]) => binding.async === true);
	if (asyncBindings.length === 0) return;
	const errorRead = errorReadingBindings(context.semantic, new Set(tracked.keys()));
	graph.servedValueReads = asyncBindings.map(
		([analyzerBinding, binding]): SemanticServedValueRead => ({
			graphNodeId: binding.id,
			...(binding.componentName ? { componentName: binding.componentName } : {}),
			paths: bindingReadPaths(context, analyzerBinding, new Set()),
			errorRead: errorRead.has(analyzerBinding),
		}),
	);
}

/** For a module interface: the paths a component reads of each prop, or null when a prop could be read any way. */
export function componentPropReadsOf(
	context: ReadContext,
	componentName: string,
): Readonly<Record<string, Paths>> | null {
	const fn = context.semantic.bindings
		.map((binding) => componentFunction(context.semantic, binding))
		.find((candidate) => candidate?.id?.name === componentName);
	if (!fn) return null;
	const props = fn.params[0];
	if (!props) return {};
	if (props.type === 'Identifier') {
		const bag = context.semantic.bindingOf(props);
		if (!bag) return null;
		const paths = bindingReadPaths(context, bag, new Set());
		if (paths.some((path) => path.length === 0)) return null;
		const reads: Record<string, Array<ReadonlyArray<string>>> = {};
		for (const [name, ...rest] of paths) (reads[name!] ??= []).push(rest);
		return reads;
	}
	if (props.type !== 'ObjectPattern') return null;
	const reads: Record<string, Paths> = {};
	for (const property of props.properties) {
		const name = propertyName(property);
		if (property.type !== 'Property' || name === null) return null;
		reads[name] = destructuredPropPaths(context, property, new Set()) ?? [[]];
	}
	return reads;
}

// Published only when it narrows some prop: a missing entry reads every prop whole, as before.
export function propReadsField(reads: Readonly<Record<string, Paths>> | null): {
	readonly propReads?: Readonly<Record<string, Paths>>;
} {
	const narrows =
		reads !== null &&
		Object.values(reads).some((paths) => !paths.some((path) => path.length === 0));
	return narrows ? { propReads: reads } : {};
}

function trackedComputedBindings(
	graph: MutableSemanticGraphArtifact,
	semantic: ModuleSemantics,
): Map<Binding, MutableSemanticGraphArtifact['graphBindings'][number]> {
	const tracked = new Map<Binding, MutableSemanticGraphArtifact['graphBindings'][number]>();
	for (const binding of graph.graphBindings) {
		if (binding.kind !== 'computed' || !binding.componentId || binding.sharedDefinitionId)
			continue;
		const [, start, end] = binding.componentId.split(':').map(Number);
		if (start === undefined || end === undefined) continue;
		const candidates = semantic.bindings.filter((candidate) => {
			const declaration = candidate.declarations[0];
			if (candidate.name !== binding.name || !declaration) return false;
			if (declaration.start < start || declaration.end > end) return false;
			const declarator = semantic.parentOf(declaration);
			return (
				declarator?.type === 'VariableDeclarator' &&
				declarator.id === declaration &&
				declarator.init?.type === 'CallExpression'
			);
		});
		if (candidates.length === 1) tracked.set(candidates[0]!, binding);
	}
	return tracked;
}

function bindingReadPaths(context: ReadContext, binding: Binding, visiting: Set<Binding>): Paths {
	if (visiting.has(binding) || visiting.size > MAX_FOLLOWED_BINDINGS) return [[]];
	visiting.add(binding);
	const paths: Array<ReadonlyArray<string>> = [];
	for (const reference of binding.references) {
		if (reference.inTypePosition) continue;
		paths.push(...referenceReadPaths(context, reference.node, visiting));
	}
	visiting.delete(binding);
	return paths;
}

function referenceReadPaths(context: ReadContext, node: Node, visiting: Set<Binding>): Paths {
	const { semantic } = context;
	const path: string[] = [];
	let current = node;
	for (;;) {
		const parent = semantic.parentOf(current);
		if (!parent) return [path];
		if (wraps(parent, current)) {
			current = parent;
			continue;
		}
		if (parent.type === 'MemberExpression' && parent.object === current) {
			const key = staticMemberKey(parent);
			if (key === null || isCallee(semantic, parent)) return [path];
			path.push(key);
			current = parent;
			continue;
		}
		if (
			(parent.type === 'JSXForExpression' || parent.type === 'ForOfStatement') &&
			parent.right === current
		) {
			const item = loopItemBinding(semantic, parent);
			if (!item) return [path];
			return [
				[...path, 'length'],
				...bindingReadPaths(context, item, visiting).map((rest) => [
					...path,
					PROTOCOL_EVERY_ITEM,
					...rest,
				]),
			];
		}
		if (parent.type === 'JSXExpressionContainer') {
			const attribute = semantic.parentOf(parent);
			if (attribute?.type !== 'JSXAttribute' || attribute.value !== parent) return [path];
			const childPaths = componentPropReadPaths(context, attribute, visiting);
			return childPaths === null ? [path] : childPaths.map((rest) => [...path, ...rest]);
		}
		return [path];
	}
}

function wraps(parent: Node, child: Node): boolean {
	switch (parent.type) {
		case 'ParenthesizedExpression':
		case 'ChainExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'TSTypeAssertion':
			return parent.expression === child;
		default:
			return false;
	}
}

function staticMemberKey(member: NodeOf<'MemberExpression'>): string | null {
	const property = member.property;
	if (member.computed !== true)
		return property.type === 'Identifier' ? String(property.name) : null;
	if (
		property.type === 'Literal' &&
		(typeof property.value === 'string' || typeof property.value === 'number')
	)
		return String(property.value);
	return null;
}

// A method call runs with the member's object as `this`, and may read any of it.
function isCallee(semantic: ModuleSemantics, member: Node): boolean {
	let current = member;
	let parent = semantic.parentOf(current);
	while (parent && wraps(parent, current)) {
		current = parent;
		parent = semantic.parentOf(current);
	}
	return parent?.type === 'CallExpression' && parent.callee === current;
}

function loopItemBinding(
	semantic: ModuleSemantics,
	loop: NodeOf<'JSXForExpression' | 'ForOfStatement'>,
): Binding | null {
	const left = loop.left;
	const declarations = left.type === 'VariableDeclaration' ? left.declarations : [];
	const id = declarations.length === 1 ? declarations[0]!.id : null;
	return id?.type === 'Identifier' ? semantic.bindingOf(id) : null;
}

function componentFunction(
	semantic: ModuleSemantics,
	binding: Binding | null | undefined,
): NodeOf<'FunctionDeclaration'> | null {
	const declaration = binding?.declarations[0];
	const fn = declaration ? semantic.parentOf(declaration) : null;
	return fn?.type === 'FunctionDeclaration' && fn.id === declaration ? fn : null;
}

function propertyName(property: Node): string | null {
	if (property.type !== 'Property' || property.computed === true) return null;
	const key = property.key;
	return key.type === 'Identifier' ? String(key.name) : null;
}

function destructuredPropPaths(
	context: ReadContext,
	property: NodeOf<'Property'>,
	visiting: Set<Binding>,
): Paths | null {
	let local = property.value;
	if (local.type === 'AssignmentPattern') local = local.left;
	if (local.type !== 'Identifier') return null;
	const binding = context.semantic.bindingOf(local);
	return binding ? bindingReadPaths(context, binding, visiting) : null;
}

// What a child component reads of one prop; null when this module cannot know.
function componentPropReadPaths(
	context: ReadContext,
	attribute: NodeOf<'JSXAttribute'>,
	visiting: Set<Binding>,
): Paths | null {
	const { semantic } = context;
	const name = attribute.name;
	const opening = semantic.parentOf(attribute);
	if (name.type !== 'JSXIdentifier' || opening?.type !== 'JSXOpeningElement') return null;
	const propName = String(name.name);
	const tag = opening.name;
	const fn = componentFunction(semantic, semantic.referenceOf(tag)?.binding);
	if (!fn) return importedPropReadPaths(context, opening, propName);
	const props = fn.params[0];
	if (!props) return [];
	if (props.type === 'Identifier') {
		const bag = semantic.bindingOf(props);
		if (!bag) return null;
		const paths = bindingReadPaths(context, bag, visiting);
		if (paths.some((path) => path.length === 0)) return null;
		return paths.flatMap((path) => (path[0] === propName ? [path.slice(1)] : []));
	}
	if (props.type !== 'ObjectPattern') return null;
	let found: NodeOf<'Property'> | null = null;
	for (const property of props.properties) {
		const key = propertyName(property);
		if (property.type !== 'Property' || key === null) return null;
		if (key === propName) found = property;
	}
	return found ? destructuredPropPaths(context, found, visiting) : [];
}

function importedPropReadPaths(
	context: ReadContext,
	opening: Node,
	propName: string,
): Paths | null {
	let edge: SemanticComponentEdge | undefined;
	for (const candidate of context.componentEdges) {
		const span = candidate.sourceSpan;
		if (!span || span.start > opening.start || span.end < opening.end) continue;
		if (!edge || span.end - span.start < edge.sourceSpan!.end - edge.sourceSpan!.start)
			edge = candidate;
	}
	if (!edge?.importSource || edge.importedMemberPath) return null;
	const component = context.importedModuleInterfaces[edge.importSource]?.render.components.find(
		(candidate) => candidate.componentName === edge.childComponentName,
	);
	const reads = component?.propReads;
	if (!reads) return null;
	return Object.hasOwn(reads, propName) ? reads[propName]! : [];
}

/**
 * The async values whose rejection a `@catch (error)` can show: every value the `@try` it guards
 * names, any value those computeds read, and any value handed to a component, whose own `@catch`
 * this module cannot rule out.
 */
function errorReadingBindings(
	semantic: ModuleSemantics,
	tracked: ReadonlySet<Binding>,
): Set<Binding> {
	const marked = new Set<Binding>();
	const markInside = (node: Node) => {
		for (const reference of semantic.references) {
			const binding = reference.binding;
			const start = reference.node.start;
			if (binding && tracked.has(binding) && start >= node.start && start < node.end)
				marked.add(binding);
		}
	};
	for (const reference of semantic.references) {
		const binding = reference.binding;
		if (binding && tracked.has(binding) && handedToComponent(semantic, reference.node))
			marked.add(binding);
	}
	for (const binding of semantic.bindings) {
		const guarded = caughtTry(semantic, binding);
		if (guarded && binding.references.some((reference) => !reference.inTypePosition))
			markInside(guarded.block);
	}
	const queue = [...marked];
	while (queue.length > 0) {
		const binding = queue.pop()!;
		const declarator = semantic.parentOf(binding.declarations[0]);
		const init = declarator?.type === 'VariableDeclarator' ? declarator.init : null;
		if (!init) continue;
		const before = new Set(marked);
		markInside(init);
		for (const added of marked) if (!before.has(added)) queue.push(added);
	}
	return marked;
}

function handedToComponent(semantic: ModuleSemantics, node: Node): boolean {
	for (const ancestor of semantic.ancestors(node)) {
		if (ancestor.type === 'JSXSpreadAttribute') return true;
		if (ancestor.type !== 'JSXAttribute') continue;
		const opening = semantic.parentOf(ancestor);
		return opening?.type === 'JSXOpeningElement' && isComponentTag(semantic, opening.name);
	}
	return false;
}

// A host tag names no binding; a component tag is a reference, resolved or not.
function isComponentTag(semantic: ModuleSemantics, tag: Node): boolean {
	return tag.type === 'JSXMemberExpression' || semantic.referenceOf(tag) !== null;
}

// The `@try` whose `@catch (...)` parameter declares this binding.
function caughtTry(semantic: ModuleSemantics, binding: Binding): NodeOf<'JSXTryExpression'> | null {
	const declaration = binding.declarations[0];
	if (!declaration) return null;
	for (const ancestor of semantic.ancestors(declaration)) {
		if (ancestor.type !== 'CatchClause') continue;
		const param = ancestor.param;
		const owner = semantic.parentOf(ancestor);
		if (!param || declaration.start < param.start || declaration.end > param.end) return null;
		return owner?.type === 'JSXTryExpression' ? owner : null;
	}
	return null;
}
