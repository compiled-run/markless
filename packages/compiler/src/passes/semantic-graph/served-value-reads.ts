import { PROTOCOL_EVERY_ITEM } from '@markless/serializer';
import type { Binding, Node } from 'yuku';
import type {
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticServedValueRead,
} from '../../artifacts.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import type { MutableSemanticGraphArtifact } from './types.ts';

type AnalyzerNode = Node & Record<string, unknown>;
type Paths = ReadonlyArray<ReadonlyArray<string>>;

type ReadContext = {
	readonly semantic: ModuleSemantics;
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
};

const WRAPPERS = new Set([
	'ParenthesizedExpression',
	'ChainExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
]);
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
		.find((candidate) => (candidate?.id as AnalyzerNode | undefined)?.name === componentName);
	if (!fn) return null;
	const props = (fn.params as AnalyzerNode[])[0];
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
	for (const property of props.properties as AnalyzerNode[]) {
		const name = propertyName(property);
		if (name === null) return null;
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
			const declaration = candidate.declarations[0] as AnalyzerNode | undefined;
			if (candidate.name !== binding.name || !declaration) return false;
			if (declaration.start < start || declaration.end > end) return false;
			const declarator = semantic.parentOf(declaration) as AnalyzerNode | null;
			return (
				declarator?.type === 'VariableDeclarator' &&
				declarator.id === declaration &&
				(declarator.init as AnalyzerNode | null)?.type === 'CallExpression'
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
		paths.push(...referenceReadPaths(context, reference.node as AnalyzerNode, visiting));
	}
	visiting.delete(binding);
	return paths;
}

function referenceReadPaths(
	context: ReadContext,
	node: AnalyzerNode,
	visiting: Set<Binding>,
): Paths {
	const { semantic } = context;
	const path: string[] = [];
	let current = node;
	for (;;) {
		const parent = semantic.parentOf(current) as AnalyzerNode | null;
		if (!parent) return [path];
		if (WRAPPERS.has(parent.type) && parent.expression === current) {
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
			const attribute = semantic.parentOf(parent) as AnalyzerNode | null;
			if (attribute?.type !== 'JSXAttribute' || attribute.value !== parent) return [path];
			const childPaths = componentPropReadPaths(context, attribute, visiting);
			return childPaths === null ? [path] : childPaths.map((rest) => [...path, ...rest]);
		}
		return [path];
	}
}

function staticMemberKey(member: AnalyzerNode): string | null {
	const property = member.property as AnalyzerNode;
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
function isCallee(semantic: ModuleSemantics, member: AnalyzerNode): boolean {
	let current = member;
	let parent = semantic.parentOf(current) as AnalyzerNode | null;
	while (parent && WRAPPERS.has(parent.type) && parent.expression === current) {
		current = parent;
		parent = semantic.parentOf(current) as AnalyzerNode | null;
	}
	return parent?.type === 'CallExpression' && parent.callee === current;
}

function loopItemBinding(semantic: ModuleSemantics, loop: AnalyzerNode): Binding | null {
	const left = loop.left as AnalyzerNode;
	const declarations =
		left.type === 'VariableDeclaration' ? (left.declarations as AnalyzerNode[]) : [];
	const id = declarations.length === 1 ? (declarations[0]!.id as AnalyzerNode) : null;
	return id?.type === 'Identifier' ? semantic.bindingOf(id) : null;
}

function componentFunction(
	semantic: ModuleSemantics,
	binding: Binding | null | undefined,
): AnalyzerNode | null {
	const declaration = binding?.declarations[0] as AnalyzerNode | undefined;
	const fn = declaration ? (semantic.parentOf(declaration) as AnalyzerNode | null) : null;
	return fn?.type === 'FunctionDeclaration' && fn.id === declaration ? fn : null;
}

function propertyName(property: AnalyzerNode): string | null {
	if (property.type !== 'Property' || property.computed === true) return null;
	const key = property.key as AnalyzerNode;
	return key.type === 'Identifier' ? String(key.name) : null;
}

function destructuredPropPaths(
	context: ReadContext,
	property: AnalyzerNode,
	visiting: Set<Binding>,
): Paths | null {
	let local = property.value as AnalyzerNode;
	if (local.type === 'AssignmentPattern') local = local.left as AnalyzerNode;
	if (local.type !== 'Identifier') return null;
	const binding = context.semantic.bindingOf(local);
	return binding ? bindingReadPaths(context, binding, visiting) : null;
}

// What a child component reads of one prop; null when this module cannot know.
function componentPropReadPaths(
	context: ReadContext,
	attribute: AnalyzerNode,
	visiting: Set<Binding>,
): Paths | null {
	const { semantic } = context;
	const name = attribute.name as AnalyzerNode;
	const opening = semantic.parentOf(attribute) as AnalyzerNode | null;
	if (name.type !== 'JSXIdentifier' || opening?.type !== 'JSXOpeningElement') return null;
	const propName = String(name.name);
	const tag = opening.name as AnalyzerNode;
	const fn = componentFunction(semantic, semantic.referenceOf(tag)?.binding);
	if (!fn) return importedPropReadPaths(context, opening, propName);
	const props = (fn.params as AnalyzerNode[])[0];
	if (!props) return [];
	if (props.type === 'Identifier') {
		const bag = semantic.bindingOf(props);
		if (!bag) return null;
		const paths = bindingReadPaths(context, bag, visiting);
		if (paths.some((path) => path.length === 0)) return null;
		return paths.flatMap((path) => (path[0] === propName ? [path.slice(1)] : []));
	}
	if (props.type !== 'ObjectPattern') return null;
	let found: AnalyzerNode | null = null;
	for (const property of props.properties as AnalyzerNode[]) {
		const key = propertyName(property);
		if (key === null) return null;
		if (key === propName) found = property;
	}
	return found ? destructuredPropPaths(context, found, visiting) : [];
}

function importedPropReadPaths(
	context: ReadContext,
	opening: AnalyzerNode,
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
	const markInside = (node: AnalyzerNode) => {
		for (const reference of semantic.references) {
			const binding = reference.binding;
			const start = (reference.node as AnalyzerNode).start;
			if (binding && tracked.has(binding) && start >= node.start && start < node.end)
				marked.add(binding);
		}
	};
	for (const reference of semantic.references) {
		const binding = reference.binding;
		if (
			binding &&
			tracked.has(binding) &&
			handedToComponent(semantic, reference.node as AnalyzerNode)
		)
			marked.add(binding);
	}
	for (const binding of semantic.bindings) {
		const guarded = caughtTry(semantic, binding);
		if (guarded && binding.references.some((reference) => !reference.inTypePosition))
			markInside(guarded.block as AnalyzerNode);
	}
	const queue = [...marked];
	while (queue.length > 0) {
		const binding = queue.pop()!;
		const declarator = semantic.parentOf(
			binding.declarations[0] as AnalyzerNode,
		) as AnalyzerNode | null;
		const init = declarator?.init as AnalyzerNode | undefined;
		if (!init) continue;
		const before = new Set(marked);
		markInside(init);
		for (const added of marked) if (!before.has(added)) queue.push(added);
	}
	return marked;
}

function handedToComponent(semantic: ModuleSemantics, node: AnalyzerNode): boolean {
	for (const ancestor of semantic.ancestors(node) as Iterable<AnalyzerNode>) {
		if (ancestor.type === 'JSXSpreadAttribute') return true;
		if (ancestor.type !== 'JSXAttribute') continue;
		const opening = semantic.parentOf(ancestor) as AnalyzerNode | null;
		const tag = opening?.name as AnalyzerNode | undefined;
		return tag !== undefined && isComponentTag(semantic, tag);
	}
	return false;
}

// A host tag names no binding; a component tag is a reference, resolved or not.
function isComponentTag(semantic: ModuleSemantics, tag: AnalyzerNode): boolean {
	return tag.type === 'JSXMemberExpression' || semantic.referenceOf(tag) !== null;
}

// The `@try` whose `@catch (...)` parameter declares this binding.
function caughtTry(semantic: ModuleSemantics, binding: Binding): AnalyzerNode | null {
	const declaration = binding.declarations[0] as AnalyzerNode | undefined;
	if (!declaration) return null;
	for (const ancestor of semantic.ancestors(declaration) as Iterable<AnalyzerNode>) {
		if (ancestor.type !== 'CatchClause') continue;
		const param = ancestor.param as AnalyzerNode | null;
		const owner = semantic.parentOf(ancestor) as AnalyzerNode | null;
		if (!param || declaration.start < param.start || declaration.end > param.end) return null;
		return owner?.type === 'JSXTryExpression' ? owner : null;
	}
	return null;
}
