import type { JSXForExpression } from '@markless/yuku';
import type { Expression, FunctionParameter, JSXFragment, Node, Program, ReturnStatement } from '@markless/yuku/yuku';
import { isEventAttribute } from '../../ast/events.ts';
import { GLOBAL_CONVERSION_FUNCTIONS } from '../../ast/globals.ts';
import { childNodes, getIdentifierName, isFunctionNode, walkNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { moduleSemantics } from '../semantic-graph/shared-ast.ts';
import {
	getDynamicTagExpression,
	getElementAttributes,
	getElementTagName,
	isIgnorableStaticTextNode as isIgnorableTextNode,
	isPlainHostTemplateNode,
	isSpreadAttribute,
	moduleComponents,
	tsrxNode,
	unwrapExpressionContainer,
} from '../../ast/tsrx.ts';
import {
	childrenOpacityDiagnostic,
	conditionalComponentRootDiagnostic,
	elementGuardReturnUnsupportedDiagnostic,
	noRenderableRootDiagnostic,
	repeatBindingNameConflictDiagnostic,
	undeclaredTemplateReadDiagnostic,
	unsupportedRenderBodyDiagnostic,
	unsupportedRenderConstructDiagnostic,
	unsupportedRenderRootDiagnostic,
} from './diagnostics.ts';
import type { PublicRenderPlanArtifact } from '../../artifacts.ts';
import {
	firstComponentRoot,
	describeUnsupportedFragmentContent,
	implicitFragmentRoot,
	isRootStatement,
	soleLoopRoot,
	supportedFragmentRoot,
} from './template.ts';
import { staticRootIdentifier } from '../semantic-graph/collect-repeat.ts';
import { repeatItemBinding, repeatItemPattern } from '../semantic-graph/repeat-item-binding.ts';

export function emptyPlan(
	diagnostics: ReadonlyArray<PublicRenderPlanArtifact['diagnostics'][number]> = [],
): PublicRenderPlanArtifact {
	return {
		passId: 'public-render-plan',
		styleScopes: [],
		stylesheetImports: [],
		diagnostics,
	};
}

const isBareExpressionBlock = (node: Node) =>
	node.type === 'BlockStatement' &&
	node.body.length === 1 &&
	node.body[0]!.type === 'ExpressionStatement';

// Constructs the module emitter cannot render yet must fail loud here; their
// content would otherwise silently disappear from CSR/SSR HTML.
// Children are an opaque compiler-owned template projection (spec
// 01-tsui-host-contract): React-style inspection — mapping, counting,
// indexing, cloning, or mutating `children` — must diagnose loudly instead
// of silently misbehaving. Plain `{children}` placement stays supported.
export function collectChildrenOpacityDiagnostics(ast: Program, filename: string) {
	const diagnostics: ReturnType<typeof childrenOpacityDiagnostic>[] = [];
	for (const component of moduleComponents(ast)) {
		if (!component.node.params.some(declaresChildren)) continue;
		const visit = (node: Node): void => {
			if (node.type === 'MemberExpression' && getIdentifierName(node.object) === 'children') {
				diagnostics.push(childrenOpacityDiagnostic({ node, filename }));
				return;
			}
			for (const child of childNodes(node)) visit(child);
		};
		visit(component.node);
	}
	return diagnostics;
}

function declaresChildren(param: FunctionParameter): boolean {
	return (
		param.type === 'ObjectPattern' &&
		param.properties.some(
			(property) =>
				property.type === 'Property' && getIdentifierName(property.key) === 'children',
		)
	);
}

export function collectUnsupportedConstructDiagnostics(root: Node, filename: string) {
	const diagnostics: ReturnType<typeof unsupportedRenderConstructDiagnostic>[] = [];

	const visit = (node: Node): void => {
		if (
			node.type === 'JSXElement' &&
			!getElementTagName(node) &&
			!getDynamicTagExpression(node)
		) {
			// Bare member-expression element names (<ui.Row />): method/namespace
			// component references need same-module child component support, which
			// does not exist yet. Recorded host decision: kept out, fail loud.
			diagnostics.push(
				unsupportedRenderConstructDiagnostic({
					label: 'member-expression component',
					message:
						'Member-expression component references render nothing because same-module child components are not supported yet.',
					node,
					filename,
					suggestion:
						'Move the component to its own module and import it, or use a plain top-level component name.',
				}),
			);
		} else if (
			node.type === 'JSXForExpression' &&
			node.empty &&
			!node.empty.body.every(
				(child) => isIgnorableTextNode(child) || isPlainHostTemplateNode(child),
			)
		) {
			diagnostics.push(
				unsupportedRenderConstructDiagnostic({
					label: '@empty',
					message:
						'This @for is inside a @try, or is the whole content of an @if or @switch arm, and there its @empty content with components or control flow is dropped from rendered HTML; only host elements, text, and expressions render in that empty branch.',
					node: node.empty,
					filename,
					suggestion:
						'Outside a @try, put the list inside an element in the arm, for example <ul>@for (...) {...} @empty {...}</ul>, and the @empty branch can hold anything an @if arm can. Inside a @try, keep the @empty branch to host elements, text, and expressions.',
				}),
			);
		}

		for (const child of childNodes(node)) visit(child);
	};

	visit(root);
	return diagnostics;
}

// findComponent only accepts components that already have an element root, so
// fragment-rooted and return-form components would silently plan nothing.
// This scan exists purely to explain those shapes; plain helper functions in a
// .tsui module (no template content) stay diagnostic-free.
export function componentRootDiagnostics(ast: Program, filename: string) {
	const components = moduleComponents(ast);
	for (const component of components) {
		// Direct fragments and `return <>...</>` both need the multi-root
		// story; single-element returns are supported by firstComponentRoot.
		const fragment =
			implicitFragmentRoot(component.node) ??
			childNodes(component.block)
				.map((child) => (child.type === 'ReturnStatement' ? child.argument : child))
				.find((child): child is JSXFragment => child?.type === 'JSXFragment');
		if (fragment) {
			if (supportedFragmentRoot(fragment)) continue;
			const offender = describeUnsupportedFragmentContent(fragment);
			return [
				unsupportedRenderRootDiagnostic({
					message: offender
						? `This component's root is a fragment (<>...</>). Directly inside a fragment root, Markless renders elements, components, constant text, text that reads the component's own values, and @if/@for/@switch/@try blocks. This fragment contains ${offender}, which has no element to be written into.`
						: `This component's root is an empty fragment (<>...</>), so there is nothing to render.`,
					node: fragment,
					filename,
					suggestion: offender
						? 'Put it inside an element, for example <span>{value}</span>, or wrap the template in a single root element such as <div>.'
						: 'Add content to the fragment, or give the component a single root element such as <div>.',
				}),
			];
		}
	}

	for (const component of components) {
		const block = childNodes(component.block).find(isBareExpressionBlock);
		if (!block) continue;
		return [
			unsupportedRenderRootDiagnostic({
				message:
					'This component renders nothing: a {...} written as a statement is a JavaScript block, not output, so its value is thrown away.',
				node: block,
				filename,
				suggestion:
					'Render the value inside a fragment or an element, for example <>{value}</> or <p>{value}</p>.',
			}),
		];
	}

	return [noRenderableRootDiagnostic({ node: ast, filename })];
}

export function componentLoopOnlyRootDiagnostics(ast: Program, filename: string) {
	const diagnostics: ReturnType<typeof unsupportedRenderRootDiagnostic>[] = [];
	for (const component of moduleComponents(ast)) {
		const loop = soleLoopRoot(component.node);
		if (!loop) continue;
		diagnostics.push(
			unsupportedRenderRootDiagnostic({
				message: `The whole template of <${component.name}> is one @for loop with no element around it. A component needs an element to hold the rows the loop renders, so <${component.name}> would render nothing, and a page that imports it would fail to load.`,
				node: loop,
				filename,
				suggestion:
					'Wrap the @for loop in an element, for example <ul>@for (...) { <li>...</li> }</ul>.',
			}),
		);
	}
	return diagnostics;
}

export function componentConditionalRootDiagnostics(ast: Program, filename: string) {
	for (const component of moduleComponents(ast)) {
		const returns = returnStatements(component.block, (statement) =>
			isTemplateRoot(statement.argument),
		);
		if (returns.length > 1)
			return [
				conditionalComponentRootDiagnostic({
					node: returns[1]!,
					filename,
					componentName: component.name,
				}),
			];
		const root = firstComponentRoot(component.node);
		const guardReturn = root
			? returnStatements(component.block).find(
					({ argument }) => argument !== root && !isEmptyGuardReturnArgument(argument),
				)
			: undefined;
		if (guardReturn) {
			return [
				elementGuardReturnUnsupportedDiagnostic({
					node: guardReturn,
					filename,
					componentName: component.name,
				}),
			];
		}
	}
	return [];
}

export function componentUnsupportedBodyDiagnostics(
	ast: Program,
	filename: string,
	source: string,
) {
	for (const component of moduleComponents(ast)) {
		const root = firstComponentRoot(component.node);

		for (const bodyStatement of childNodes(component.block)) {
			if (isIgnorableTextNode(bodyStatement)) continue;
			if (root && isRootStatement(component.node, root, bodyStatement)) continue;
			const message = unsupportedBodyStatementMessage(bodyStatement, source);
			if (!message) continue;
			return [
				unsupportedRenderBodyDiagnostic({
					node: bodyStatement,
					filename,
					message,
					suggestion:
						'Split framework declarations into their own statements so the render module can preserve body order.',
				}),
			];
		}
	}
	return [];
}

/**
 * Refuses the one @for naming clash the emitters cannot serve: a name that is
 * one loop's item and another loop's index.
 *
 * Two loops both calling their item `row` are fine - every row reader binds the
 * name off the same row context, so one declaration answers both. Item-versus
 * -index is different: the two loops want the same name bound to different
 * context fields in a scope that has room for one binding. Refuse it here, where
 * both loops still have spans, rather than emitting a module that cannot parse.
 */
export function collectRepeatBindingConflictDiagnostics(input: {
	readonly root: Program;
	readonly filename: string;
}) {
	const conflicts: Array<{ readonly name: string; readonly node: JSXForExpression }> = [];
	// Each component's readers bind only its own loops, so the two uses clash only inside one component.
	for (const component of moduleComponents(input.root)) {
		const asItem = new Set<string>();
		const asIndex = new Set<string>();
		walkNode(component.node, (node) => {
			// Only `@for` heads: a plain JS for-of in module code declares no index and
			// contributes no row binding to the emitted readers.
			if (node.type !== 'JSXForExpression') return;
			const binding = repeatItemBinding(node);
			const itemNames = binding?.aliases.length
				? binding.aliases.map((alias) => alias.name)
				: binding
					? [binding.itemName]
					: [];
			const indexName = node.index?.name;
			for (const itemName of itemNames) {
				if (asIndex.has(itemName)) conflicts.push({ name: itemName, node });
				asItem.add(itemName);
			}
			if (indexName) {
				if (asItem.has(indexName)) conflicts.push({ name: indexName, node });
				asIndex.add(indexName);
			}
		});
	}
	return conflicts.map((conflict) =>
		repeatBindingNameConflictDiagnostic({
			name: conflict.name,
			node: conflict.node,
			filename: input.filename,
		}),
	);
}

export function collectUndeclaredTemplateReadDiagnostics(input: {
	readonly filename: string;
	readonly root: Node;
	readonly source: string;
}) {
	// Which names in a template read are not declared anywhere is a resolution
	// question, and the semantic view already answers it: every identifier use
	// it could not bind is a row with no symbol. Analyze the module once here —
	// this pass runs outside WalkState, and re-analyzing per read span would pay
	// the second parse over and over.
	const unresolved = unresolvedValueReferences(input.source, input.filename);
	if (unresolved.length === 0) return [];
	// Render policy rather than scope mechanics: these names are in scope when
	// the render module runs without any declaration the analyzer can see.
	const loopHeads = undeclaredLoopBindings(input.root);
	const inRenderScope = (reference: { readonly name: string; readonly start: number }) =>
		knownRenderGlobals.has(reference.name) ||
		loopHeads.some(
			(loop) =>
				loop.names.includes(reference.name) &&
				reference.start >= loop.start &&
				reference.start < loop.end,
		);
	for (const read of emittedTemplateReads(input.root, input.source)) {
		const found = unresolved.find(
			(reference) =>
				reference.start >= read.start && reference.end <= read.end && !inRenderScope(reference),
		);
		if (!found) continue;
		return [
			undeclaredTemplateReadDiagnostic({
				name: found.name,
				node: read,
				filename: input.filename,
			}),
		];
	}
	return [];
}

type LoopBinding = {
	readonly names: ReadonlyArray<string>;
	readonly start: number;
	readonly end: number;
};

// A bare `@for (row of rows)` head declares `row` to the render, not to the analyzer, and only inside that loop.
function undeclaredLoopBindings(root: Node): ReadonlyArray<LoopBinding> {
	const loops: LoopBinding[] = [];
	walkNode(root, (node) => {
		if (node.type !== 'JSXForExpression') return;
		const names = [getIdentifierName(repeatItemPattern(node)), node.index?.name].filter(
			(name): name is string => !!name,
		);
		if (names.length > 0) loops.push({ names, start: node.start, end: node.end });
	});
	return loops;
}

/**
 * Identifier uses the analyzer could not resolve to a binding, in source order.
 *
 * Type-position names are left out: annotations are erased before the render
 * module runs, so an unresolved one cannot produce the ReferenceError this
 * diagnostic reports.
 */
function unresolvedValueReferences(
	source: string,
	filename: string,
): Array<{ readonly name: string; readonly start: number; readonly end: number }> {
	const view = moduleSemantics(source, filename);
	const references: Array<{ readonly name: string; readonly start: number; readonly end: number }> =
		[];
	for (const reference of view.references) {
		if (reference.binding !== null) continue;
		if (reference.inTypePosition) continue;
		references.push({ name: reference.name, start: reference.node.start, end: reference.node.end });
	}
	return references.sort((left, right) => left.start - right.start);
}

function emittedTemplateReads(root: Node, fileSource: string): Node[] {
	const reads: Node[] = [];
	const add = (node: Node | null | undefined) => {
		// A read whose authored source cannot be recovered is not emitted, so it
		// is not a read this diagnostic can speak about.
		if (node && expressionSource(node, fileSource)) reads.push(node);
	};
	const visitTemplate = (node: Node): void => {
		if (node.type === 'JSXExpressionContainer') {
			add(node.expression);
			return;
		}
		if (node.type === 'JSXIfExpression') add(node.test);
		if (node.type === 'JSXSwitchExpression') {
			add(node.discriminant);
			for (const switchCase of node.cases) add(switchCase.test);
		}
		if (node.type === 'JSXForExpression') {
			// The semantic graph already refuses an undeclared name at the root of a plain path.
			if (!staticRootIdentifier(node.right)) add(node.right);
			add(node.key);
		}
		if (node.type === 'JSXElement' || node.type === 'JSXStyleElement') {
			add(getDynamicTagExpression(node));
			for (const attribute of getElementAttributes(node)) {
				const attributeName = isSpreadAttribute(attribute)
					? ''
					: (getIdentifierName(attribute.name) ?? '');
				if (
					isEventAttribute(attributeName) ||
					attributeName === 'attach' ||
					attributeName === 'el' ||
					attributeName === 'overlay'
				)
					continue;
				const value = isSpreadAttribute(attribute)
					? attribute.argument
					: unwrapExpressionContainer(attribute.value);
				// A function passed as a prop runs when it is called, not while the page renders.
				if (!isFunctionNode(value)) add(value);
			}
		}
		for (const child of childNodes(node)) visitTemplate(child);
	};
	visitTemplate(root);
	return reads;
}

// Names both the server and the browser define, so reading one while the page renders cannot throw.
const knownRenderGlobals = new Set([
	...`AggregateError Array ArrayBuffer Atomics BigInt64Array BigUint64Array DataView Date Error EvalError FinalizationRegistry
	Float32Array Float64Array Infinity Int16Array Int32Array Int8Array Intl Iterator JSON Map Math NaN Object Promise Proxy
	RangeError ReferenceError Reflect RegExp Set SyntaxError TypeError URIError Uint16Array Uint32Array Uint8Array
	Uint8ClampedArray WeakMap WeakRef WeakSet false globalThis null true undefined
	AbortController AbortSignal Blob Event EventTarget FormData Headers Request Response TextDecoder TextEncoder URL
	URLSearchParams crypto fetch performance queueMicrotask structuredClone`.split(/\s+/),
	...GLOBAL_CONVERSION_FUNCTIONS,
]);

function unsupportedBodyStatementMessage(statement: Node, source: string): string | null {
	const declarations = statement.type === 'VariableDeclaration' ? statement.declarations : [];
	const frameworkDeclarations = declarations.filter((declaration) =>
		loweredFrameworkCalls.has(frameworkCallName(declaration.init)),
	);
	if (frameworkDeclarations.length > 0 && declarations.length !== 1) {
		const names = frameworkDeclarations
			.map((declaration) => getIdentifierName(declaration.id))
			.filter((name): name is string => !!name);
		const label = names.length > 0 ? names.join(', ') : expressionSource(statement, source);
		return `Cannot emit ${JSON.stringify(label)} because it mixes a framework declaration with other declarations.`;
	}
	return expressionSource(statement, source)
		? null
		: 'Cannot emit this component body statement because the compiler cannot recover its authored source.';
}

const loweredFrameworkCalls = new Set(['state', 'computed', 'element', 'handler']);

function frameworkCallName(node: Expression | null): string {
	return node?.type === 'CallExpression' ? (getIdentifierName(node.callee) ?? '') : '';
}

/** The outermost `return`s of this body that `matches` accepts, leaving out those of functions inside it. */
function returnStatements(
	body: Node,
	matches: (statement: ReturnStatement) => boolean = () => true,
): ReturnStatement[] {
	const returns: ReturnStatement[] = [];
	const visit = (node: Node): void => {
		if (isFunctionNode(node)) return;
		if (node.type === 'ReturnStatement' && matches(node)) {
			returns.push(node);
			return;
		}
		for (const child of childNodes(node)) visit(child);
	};
	for (const child of childNodes(body)) visit(child);
	return returns;
}

function isEmptyGuardReturnArgument(node: Expression | null): boolean {
	return (
		!node ||
		(node.type === 'Literal' && node.value === null) ||
		(node.type === 'Identifier' && node.name === 'undefined')
	);
}

function isTemplateRoot(argument: Expression | null): boolean {
	const node = argument && tsrxNode(argument);
	return (
		node?.type === 'JSXElement' ||
		node?.type === 'JSXFragment' ||
		node?.type === 'JSXIfExpression'
	);
}
