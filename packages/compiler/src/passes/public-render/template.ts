import type { JSXForExpression, TemplateOutput } from '@markless/yuku';
import type { JSXChild, JSXElement, JSXFragment, Node, NodeType, Program } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { fragmentAround } from '../../ast/fragment.ts';
import { isPlacedText } from '../../ast/root-text.ts';
import { childNodes, type FunctionNode } from '../../ast/nodes.ts';
import { componentExportNames } from '../../ast/component-exports.ts';
import {
	codeBlockOf,
	getComponentFunction,
	getDynamicTagExpression,
	isIgnorableStaticTextNode as isIgnorableTextNode,
	isConstantTextNode,
	tsrxNode,
} from '../../ast/tsrx.ts';
import { rootRenderedByScript } from '../semantic-graph/script-rendered-root.ts';

export type ComponentRoot = JSXElement | JSXFragment;

export type PublicRenderRootSelection = {
	readonly component: FunctionNode;
	readonly componentName: string;
	readonly root: ComponentRoot;
};

const TEMPLATE_NODES = [
	'JSXElement',
	'JSXStyleElement',
	'JSXFragment',
	'JSXIfExpression',
	'JSXSwitchExpression',
	'JSXForExpression',
	'JSXTryExpression',
] as const satisfies ReadonlyArray<TemplateOutput['type']>;
type TemplateNode = Extract<TemplateOutput, { readonly type: (typeof TEMPLATE_NODES)[number] }>;

type ImplicitFragment = { readonly fragment: JSXFragment; readonly statements: ReadonlySet<Node> };
const implicitFragments = new WeakMap<FunctionNode, ImplicitFragment | null>();

function topLevelTemplateNode(statement: Node): TemplateNode | null {
	const node = statement.type === 'ExpressionStatement' ? tsrxNode(statement.expression) : statement;
	return is.oneOf(node, TEMPLATE_NODES) ? node : null;
}

// A lone @for stays out: its rows need an element, which soleLoopRoot reports.
const SOLE_BLOCK_ROOTS = [
	'JSXIfExpression',
	'JSXSwitchExpression',
	'JSXTryExpression',
] as const satisfies readonly NodeType[];

function bodyNodes(component: FunctionNode): Node[] {
	const block = codeBlockOf(component);
	return block ? childNodes(block) : [];
}

// Two or more top-level template statements, or one bare @if/@switch/@try, are one root: the fragment the author left implicit.
function implicitFragment(component: FunctionNode): ImplicitFragment | null {
	const cached = implicitFragments.get(component);
	if (cached !== undefined) return cached;
	const statements = new Set<Node>();
	const children: TemplateNode[] = [];
	for (const statement of bodyNodes(component)) {
		const template = topLevelTemplateNode(statement);
		if (!template) continue;
		statements.add(statement);
		children.push(template);
	}
	const found =
		children.length > 1 || is.oneOf(children[0], SOLE_BLOCK_ROOTS)
			? { fragment: fragmentAround(children), statements }
			: null;
	implicitFragments.set(component, found);
	return found;
}

// A body whose only template content is one @for has no element to hold its rows.
export function soleLoopRoot(component: FunctionNode): JSXForExpression | null {
	const templates = bodyNodes(component)
		.map(topLevelTemplateNode)
		.filter((template) => template !== null);
	const [only] = templates;
	return templates.length === 1 && only?.type === 'JSXForExpression' ? only : null;
}

export function implicitFragmentRoot(component: FunctionNode): JSXFragment | null {
	return implicitFragment(component)?.fragment ?? null;
}

// True when the body statement is (or returns, or is part of) the component's render root.
export function isRootStatement(component: FunctionNode, root: Node, statement: Node): boolean {
	if (statement === root) return true;
	if (statement.type === 'ReturnStatement' && statement.argument === root) return true;
	const implicit = implicitFragment(component);
	return implicit?.fragment === root && implicit.statements.has(statement);
}

export function firstComponentRoot(component: FunctionNode): ComponentRoot | null {
	const implicit = implicitFragmentRoot(component);
	if (implicit) return supportedFragmentRoot(implicit);
	for (const child of bodyNodes(component)) {
		const node = child.type === 'ReturnStatement' ? child.argument : child;
		if (node?.type === 'JSXElement') return node;
		if (node?.type === 'JSXFragment') return supportedFragmentRoot(node);
	}
	return null;
}

export function selectPublicRenderRoot(
	ast: Program,
	scriptRenderedExports?: readonly string[],
): PublicRenderRootSelection | null {
	type Candidate = { readonly selection: PublicRenderRootSelection; readonly exportNames: ReadonlyArray<string> };
	const namesOf = componentExportNames(ast);
	const exported: Candidate[] = [];
	let defaultExport: PublicRenderRootSelection | null = null;
	let fallback: PublicRenderRootSelection | null = null;
	for (const statement of ast.body) {
		const component = getComponentFunction(statement);
		if (!component) continue;
		const root = firstComponentRoot(component.node);
		if (!root) continue;
		const selection = { component: component.node, componentName: component.name, root };
		const exportNames = namesOf.get(component.name) ?? [];
		if (exportNames[0] === 'default') defaultExport ??= selection;
		if (exportNames.length > 0) exported.push({ selection, exportNames });
		fallback ??= selection;
	}
	const ruleRoot = defaultExport ?? exported[0]?.selection ?? fallback;
	const ruleEntry: Candidate | undefined =
		exported.find((entry) => entry.selection === ruleRoot) ??
		(ruleRoot ? { selection: ruleRoot, exportNames: [] } : undefined);
	return (
		rootRenderedByScript(ruleEntry, exported, (entry) => entry.exportNames, scriptRenderedExports)
			?.selection ?? null
	);
}

function shownChildren(fragment: JSXFragment): Node[] {
	return fragment.children.filter((child: JSXChild) => !isIgnorableTextNode(child));
}

export function supportedFragmentRoot(fragment: JSXFragment): JSXFragment | null {
	const children = shownChildren(fragment);
	const supported =
		children.length > 0 &&
		children.every((child) =>
			child.type === 'JSXElement'
				? !getDynamicTagExpression(child)
				: child.type !== 'JSXFragment' &&
					!isPlacedText(child) &&
					(is.oneOf(child, TEMPLATE_NODES) || isConstantTextNode(child)),
		);
	return supported ? fragment : null;
}

// Names the first direct child that stops a fragment root from rendering, or null for an empty fragment.
export function describeUnsupportedFragmentContent(fragment: JSXFragment): string | null {
	const children = shownChildren(fragment);
	if (children.length === 0) return null;
	for (const child of children) {
		if (child.type === 'JSXExpressionContainer' || isPlacedText(child))
			return 'a {expression} that can change, placed directly inside the fragment';
		if (child.type === 'JSXElement' && getDynamicTagExpression(child))
			return 'a dynamic <{...}> element placed directly inside the fragment';
	}
	return 'content the fragment renderer does not recognize';
}
