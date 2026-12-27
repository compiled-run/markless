import type { JSXForExpression } from '@markless/yuku';
import type { Expression, Identifier, JSXElement, JSXIdentifier, Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	childNodes,
	getIdentifierName,
	isFunctionExpressionNode,
	isFunctionNode,
	staticKey,
	type FunctionNode,
} from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import {
	getComponentFunction,
	getElementAttributes,
	getElementTagName,
	isHostTagName,
	isSpreadAttribute,
	unwrapExpressionContainer,
	type ElementNode,
} from '../../ast/tsrx.ts';
import { resolveImportedChildComponent } from './collect-components.ts';
import { resolveSharedCall, sharedCallbackSlotNames } from './collect-shared.ts';
import { resolvedSymbolAt } from './collect-expressions.ts';
import { repeatItemPattern } from './repeat-item-binding.ts';
import { soleDefinition, type ModuleBinding, type ModuleSemantics } from './shared-ast.ts';
import { tagTarget } from './tag-target.ts';
import type { WalkState } from './types.ts';

/** Every prop: a handler that reads the props object whole, or hands it on, reads them all. */
export const EVERY_PROP = '*';

// A component's prop locals, and the framework names its module imports.
type PropScope = {
	readonly bindings: ReadonlyMap<number, string>;
	readonly framework: WalkState['frameworkApiImports'];
};

type Forward = {
	readonly childComponentName: string;
	readonly importSource?: string;
	readonly attributeName: string;
	readonly propNames: ReadonlySet<string>;
};

// Per compile: the analyzer's module is shared by compiles that differ in the interfaces they import.
const byCompile = new WeakMap<WalkState, ReadonlyMap<string, ReadonlySet<string>>>();

/**
 * The props each component of this module reads in an event handler, directly or
 * through a child it hands them to (in this module, or one whose interface
 * publishes the same answer). Read off the analyzer's captures, so a name a
 * handler shadows never counts.
 */
export function moduleHandlerProps(state: WalkState): ReadonlyMap<string, ReadonlySet<string>> {
	const semantic = state.semantic();
	const known = byCompile.get(state);
	if (known) return known;
	const own = new Map<string, Set<string>>();
	const forwards = new Map<string, Forward[]>();
	for (const statement of semantic.program.body) {
		const component = getComponentFunction(statement);
		if (!component) continue;
		const props: PropScope = {
			bindings: propBindings(component.node, semantic),
			framework: state.frameworkApiImports,
		};
		const reads = new Set<string>();
		const passed: Forward[] = [];
		visitMarkup(component.node.body, (element) => {
			const tagName = getElementTagName(element);
			if (!tagName) return;
			const host = isHostTagName(tagName);
			const child = host ? undefined : childComponent(element, tagName, state);
			for (const attribute of getElementAttributes(element)) {
				if (isSpreadAttribute(attribute)) {
					// A spread hands the child every prop it carries, under the child's own names.
					const spread = propReadsIn(attribute.argument, props, semantic);
					if (child && spread.has(EVERY_PROP))
						passed.push({ ...childTarget(child), attributeName: EVERY_PROP, propNames: spread });
					continue;
				}
				const name = getIdentifierName(attribute.name);
				const value = unwrapExpressionContainer(attribute.value);
				if (!name || !value) continue;
				if (host) {
					if (!/^on[A-Z]/.test(name)) continue;
					for (const prop of handledProps(value, props, semantic)) reads.add(prop);
					continue;
				}
				const propNames = propReadsIn(value, props, semantic);
				if (propNames.size > 0)
					passed.push({ ...childTarget(child!), attributeName: name, propNames });
			}
		});
		for (const value of callbackSlotFills(component.node.body, state))
			for (const prop of handledProps(value, props, semantic)) reads.add(prop);
		own.set(component.name, reads);
		forwards.set(component.name, passed);
	}
	for (let grew = true; grew; ) {
		grew = false;
		for (const [componentName, passed] of forwards)
			for (const forward of passed) {
				const childReads = forward.importSource
					? importedHandlerProps(state, forward.importSource, forward.childComponentName)
					: own.get(forward.childComponentName);
				if (!childReads?.size) continue;
				if (
					forward.attributeName !== EVERY_PROP &&
					!childReads.has(forward.attributeName) &&
					!childReads.has(EVERY_PROP)
				)
					continue;
				const reads = own.get(componentName)!;
				const gained = forward.attributeName === EVERY_PROP ? childReads : forward.propNames;
				for (const prop of gained)
					if (!reads.has(prop)) {
						reads.add(prop);
						grew = true;
					}
			}
	}
	byCompile.set(state, own);
	return own;
}

/** The props a component placed by `childComponentName` reads in a handler, as its own module published them. */
export function childHandlerProps(
	state: WalkState,
	childComponentName: string,
	importSource: string | undefined,
): ReadonlySet<string> | undefined {
	return importSource
		? importedHandlerProps(state, importSource, childComponentName)
		: moduleHandlerProps(state).get(childComponentName);
}

// A member tag off a local object names that object's component, as component edges resolve it.
function childComponent(element: ElementNode, tagName: string, state: WalkState) {
	return resolveImportedChildComponent(tagTarget(element, tagName, state), state);
}

function childTarget(child: ReturnType<typeof childComponent>) {
	return {
		childComponentName: child.childComponentName,
		...(child.importSource.importSource ? { importSource: child.importSource.importSource } : {}),
	};
}

function importedHandlerProps(
	state: WalkState,
	importSource: string,
	componentName: string,
): ReadonlySet<string> | undefined {
	const props = state.importedModuleInterfaces[importSource]?.render.components.find(
		(component) => component.componentName === componentName,
	)?.handlerProps;
	return props ? new Set(props) : undefined;
}

// Each local the signature binds a prop to, with the prop it holds; the props object itself holds every prop.
export function propBindings(component: FunctionNode, semantic: ModuleSemantics): ReadonlyMap<number, string> {
	const bindings = new Map<number, string>();
	const parameter: Node | undefined = component.params[0];
	// A local destructured out of a prop holds part of that prop.
	const bind = (pattern: Node | undefined, prop: string): void => {
		for (const local of patternIdentifiers(pattern)) {
			const binding = semantic.bindingOf(local);
			if (binding) bindings.set(binding.id, prop);
		}
	};
	if (parameter?.type !== 'ObjectPattern') {
		bind(parameter, EVERY_PROP);
		return bindings;
	}
	for (const property of parameter.properties) {
		if (property.type === 'RestElement') bind(property, EVERY_PROP);
		else bind(property.value, staticKey(property.key, property.computed) ?? EVERY_PROP);
	}
	return bindings;
}

// `item.onChange = onChange`: a shared instance's callback slot runs when a part's handler calls it.
function callbackSlotFills(body: FunctionNode['body'], state: WalkState): ReadonlyArray<Expression> {
	const semantic = state.semantic();
	const fills: Expression[] = [];
	const visit = (node: Node): void => {
		if (isFunctionNode(node)) return;
		if (node.type === 'AssignmentExpression' && fillsCallbackSlot(node.left, semantic, state))
			fills.push(node.right);
		for (const child of childNodes(node)) visit(child);
	};
	if (body) visit(body);
	return fills;
}

function fillsCallbackSlot(target: Node, semantic: ModuleSemantics, state: WalkState): boolean {
	if (!is.StaticMemberExpression(target) || target.object.type !== 'Identifier') return false;
	const binding = semantic.referenceOf(target.object)?.binding;
	const init = binding ? soleDefinition(binding, semantic) : null;
	if (init?.type !== 'CallExpression') return false;
	const definition = resolveSharedCall(init, state)?.definition;
	return !!definition && sharedCallbackSlotNames(definition).includes(target.property.name);
}

// Every markup element under a component body.
function visitMarkup(node: Node | null, visit: (element: JSXElement) => void): void {
	if (!node) return;
	if (node.type === 'JSXElement') visit(node);
	for (const child of childNodes(node)) visitMarkup(child, visit);
}

/** The props an `on*` attribute or a callback slot reads once it runs. */
function handledProps(value: Node, props: PropScope, semantic: ModuleSemantics): Set<string> {
	const handler = handlerFunction(value, semantic);
	return handler ? capturedProps(handler, props, semantic) : propReadsIn(value, props, semantic);
}

// The function an `on*` attribute runs: written inline, or a local the body declares once.
function handlerFunction(value: Node, semantic: ModuleSemantics): FunctionNode | null {
	if (isFunctionExpressionNode(value)) return value;
	const binding = value.type === 'Identifier' ? semantic.bindingOf(value) : null;
	const definition = binding ? soleDefinition(binding, semantic) : null;
	return isFunctionNode(definition) ? definition : null;
}

function capturedProps(
	handler: FunctionNode,
	props: PropScope,
	semantic: ModuleSemantics,
	seen = new Set<Node>(),
): Set<string> {
	const names = new Set<string>();
	seen.add(handler);
	for (const capture of semantic.capturesOf(handler)) {
		const prop = props.bindings.get(capture.binding.id);
		if (prop !== undefined) {
			for (const { node } of capture.references)
				names.add(prop === EVERY_PROP ? memberRead(node, semantic) : prop);
			continue;
		}
		for (const name of definitionReads(capture.binding, props, semantic, seen)) names.add(name);
	}
	return names;
}

// A body local carries the props its own definition reads, whether a handler calls it or a child is handed it.
function definitionReads(
	binding: ModuleBinding,
	props: PropScope,
	semantic: ModuleSemantics,
	seen: Set<Node>,
): ReadonlySet<string> {
	const definition = soleDefinition(binding, semantic);
	if (!definition || seen.has(definition) || graphCreation(definition, props, semantic)) return new Set();
	seen.add(definition);
	return isFunctionNode(definition)
		? capturedProps(definition, props, semantic, seen)
		: propReadsIn(definition, props, semantic, seen);
}

// A state(), computed() or other framework call makes a graph node, which the page serves on its own.
function graphCreation(definition: Node, props: PropScope, semantic: ModuleSemantics): boolean {
	const callee = definition.type === 'CallExpression' ? definition.callee : null;
	if (callee?.type !== 'Identifier' || !props.framework.has(callee.name)) return false;
	return semantic.referenceOf(callee)?.binding?.import?.node.type === 'ImportSpecifier';
}

// The props an expression a parent hands its child reads.
function propReadsIn(
	value: Node,
	props: PropScope,
	semantic: ModuleSemantics,
	seen = new Set<Node>(),
): Set<string> {
	const names = new Set<string>();
	const visit = (node: Node): void => {
		if (node.type === 'Identifier') readProps(node);
		for (const child of childNodes(node)) visit(child);
	};
	const readProps = (node: Identifier): void => {
		const binding = semantic.referenceOf(node)?.binding;
		if (binding) {
			const prop = props.bindings.get(binding.id);
			if (prop !== undefined) names.add(prop === EVERY_PROP ? memberRead(node, semantic) : prop);
			else for (const name of definitionReads(binding, props, semantic, seen)) names.add(name);
		}
	};
	visit(value);
	return names;
}

// `props.name` reads one prop; any other use of the props object reads them all.
function memberRead(reference: Identifier | JSXIdentifier, semantic: ModuleSemantics): string {
	const parent = semantic.parentOf(reference);
	return is.StaticMemberExpression(parent) && parent.object === reference
		? parent.property.name
		: EVERY_PROP;
}

/**
 * The first component a `@for` row renders that hands the row's item to a prop
 * its handlers read, as `Tag.prop`. Those rows need their collection on the
 * graph, or the handler reads the prop of a row resume never matched to an item.
 */
export function rowChildHandlerName(
	forNode: JSXForExpression,
	itemName: string,
	state: WalkState,
): string | null {
	const semantic = state.semantic();
	const item = repeatItemPattern(forNode);
	const rowSymbols = new Set(
		[getIdentifierName(item) === itemName ? item : null, forNode.index].flatMap((node) => {
			const declared = node && semantic.nodeAt(node.start);
			const binding = declared && semantic.bindingOf(declared);
			return binding ? [binding.id] : [];
		}),
	);
	if (rowSymbols.size === 0) return null;
	const readsRow = (node: Node): boolean =>
		(node.type === 'Identifier' &&
			rowSymbols.has(resolvedSymbolAt(semantic, node.start) ?? -1)) ||
		childNodes(node).some(readsRow);
	let found: string | null = null;
	visitMarkup(forNode.body, (element) => {
		const tagName = getElementTagName(element);
		if (found || !tagName || isHostTagName(tagName)) return;
		const child = childComponent(element, tagName, state);
		const reads = childHandlerProps(state, child.childComponentName, child.importSource.importSource);
		if (!reads) return;
		for (const attribute of getElementAttributes(element)) {
			if (isSpreadAttribute(attribute)) {
				if (reads.size > 0 && readsRow(attribute.argument)) found = `${tagName}.*`;
				if (found) return;
				continue;
			}
			const name = getIdentifierName(attribute.name);
			const value = unwrapExpressionContainer(attribute.value);
			if (!name || !value || !(reads.has(name) || reads.has(EVERY_PROP)) || !readsRow(value)) continue;
			found = `${tagName}.${name}`;
			return;
		}
	});
	return found;
}
