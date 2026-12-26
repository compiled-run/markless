import type { Node } from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import { hasNode, isFunctionNode, memberKey, type FunctionNode } from '../../ast/nodes.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import { keyName } from './call-reach-ast.ts';
import type { FrameworkApiName } from './imports.ts';
import type { SemanticGraphArtifact } from '../../artifacts.ts';

/** The page prop that holds the address the page was rendered for. */
const URL_PROP = 'url';
/** Members of a server-only request prop that carry the address, so reading them reads the query. */
const REQUEST_ADDRESS_MEMBERS = new Set(['url', 'request']);
const REQUEST_MEMBER = 'request';
/** Parts of the request read by name that never carry its address. */
const REQUEST_PARTS_WITHOUT_ADDRESS = new Set(['headers', 'method']);
/** Members of a URL a navigation that keeps the path never changes. */
const PATH_STABLE_URL_MEMBERS = new Set(['pathname', 'origin', 'protocol', 'host', 'hostname', 'port']);
/** Markup nodes whose own expression is worked out again whenever what it reads changes. */
const MARKUP = [
	'JSXExpressionContainer',
	'JSXForExpression',
	'JSXIfExpression',
	'JSXSwitchExpression',
] as const;

export type PageQueryReadsInput = {
	readonly frameworkApiImports: ReadonlyMap<string, FrameworkApiName>;
	/** The default export's server-only props (the request), as the host declared them. */
	readonly serverOnlyPropNames: ReadonlySet<string>;
};

/**
 * Whether a page reads its query, and reads it only inside `computed()` bodies and markup expressions. Such a page can
 * follow a navigation that changes only the query in the browser: those are the reads the browser works out again
 * when the page's `url` changes. A read anywhere else (a plain body const, an event handler, a helper handed the
 * whole `url`, the address members of the request prop, the request prop handed on whole) keeps its landing value,
 * so the page answers no.
 */
export function pageReadsQueryOnlyInComputedsAndMarkup(
	module: ModuleSemantics,
	input: PageQueryReadsInput,
): boolean {
	const page = defaultExportedFunction(module);
	const param = page?.params[0];
	if (!page || !param) return false;
	const props = propReads(module, param, input.serverOnlyPropNames);
	if (!props) return false;
	if (props.request.some((read) => !readsRequestWithoutAddress(module, read))) return false;
	const queryReads = props.url.filter((read) => !readsOnlyPathStableMember(module, read));
	return (
		queryReads.length > 0 &&
		queryReads.every((read) => readInComputedOrMarkup(module, read, page, input.frameworkApiImports))
	);
}

/** Whether a component's prop read is of its page's address, on a page that follows a query-only navigation in place. */
export function readsFollowedPageQuery(
	propPath: ReadonlyArray<string>,
	componentName: string | undefined,
	graph: Pick<SemanticGraphArtifact, 'components' | 'pageQueryInPlace'>,
): boolean {
	return (
		graph.pageQueryInPlace === true &&
		propPath[0] === URL_PROP &&
		!(propPath[1] !== undefined && PATH_STABLE_URL_MEMBERS.has(propPath[1])) &&
		graph.components?.some(
			(component) => component.name === componentName && component.exportName === 'default',
		) === true
	);
}

function defaultExportedFunction(module: ModuleSemantics): FunctionNode | null {
	for (const statement of module.program.body) {
		if (statement.type !== 'ExportDefaultDeclaration') continue;
		const declaration = unwrap(statement.declaration);
		return isFunctionNode(declaration) ? declaration : null;
	}
	return null;
}

type PropReads = { readonly url: Node[]; readonly request: Node[] };

// The expressions that evaluate to the page's `url` and its request props; null when the props are handed on whole.
function propReads(
	module: ModuleSemantics,
	param: Node,
	serverOnlyPropNames: ReadonlySet<string>,
): PropReads | null {
	const reads: PropReads = { url: [], request: [] };
	if (param.type === 'Identifier') {
		for (const read of valueReads(module, param)) {
			const member = module.parentOf(read);
			if (!is.StaticMemberExpression(member) || member.object !== read) return null;
			const name = keyName(member.property);
			if (name === URL_PROP) reads.url.push(member);
			else if (name !== null && serverOnlyPropNames.has(name)) reads.request.push(member);
		}
		return reads;
	}
	if (param.type !== 'ObjectPattern') return null;
	for (const property of param.properties) {
		if (property.type === 'RestElement') return null;
		const name = property.computed ? null : keyName(property.key);
		if (name === null) return null;
		const request = serverOnlyPropNames.has(name);
		if (name !== URL_PROP && !request) continue;
		const { value } = property;
		const local = value.type === 'AssignmentPattern' ? value.left : value;
		if (local.type !== 'Identifier') return null;
		(request ? reads.request : reads.url).push(...valueReads(module, local));
	}
	return reads;
}

const valueReads = (module: ModuleSemantics, declaration: Node): Node[] =>
	(module.bindingOf(declaration)?.references ?? []).flatMap(({ inTypePosition, node }) =>
		inTypePosition || node === declaration ? [] : node,
	);

function memberNameOf(module: ModuleSemantics, read: Node): string | null {
	const parent = module.parentOf(read);
	return is.StaticMemberExpression(parent) && parent.object === read ? memberKey(parent) : null;
}

function readsRequestWithoutAddress(module: ModuleSemantics, read: Node): boolean {
	const member = memberNameOf(module, read);
	if (member === REQUEST_MEMBER) {
		const part = memberNameOf(module, module.parentOf(read)!);
		return part !== null && REQUEST_PARTS_WITHOUT_ADDRESS.has(part);
	}
	return member !== null && !REQUEST_ADDRESS_MEMBERS.has(member);
}

function readsOnlyPathStableMember(module: ModuleSemantics, read: Node): boolean {
	const member = memberNameOf(module, read);
	return member !== null && PATH_STABLE_URL_MEMBERS.has(member);
}

// Walks out from the read: the first function, markup expression or statement around it decides.
function readInComputedOrMarkup(
	module: ModuleSemantics,
	read: Node,
	page: FunctionNode,
	frameworkApiImports: ReadonlyMap<string, FrameworkApiName>,
): boolean {
	let child = read;
	for (let node = module.parentOf(read); node; child = node, node = module.parentOf(node)) {
		if (node === page) return false;
		if (isFunctionNode(node)) return isComputedBody(module, node, frameworkApiImports);
		if (is.oneOf(node, MARKUP))
			return (
				!handsWholeUrlToAttribute(module, node, child, read) &&
				!handsToComponent(module, node) &&
				!hasNode(child, isFunctionNode)
			);
		if (is.Statement(node) || node.type === 'VariableDeclarator') return false;
	}
	return false;
}

// `<Child url={url} />`: the child reads it however it likes, so the page cannot vouch for its reads.
const handsWholeUrlToAttribute = (
	module: ModuleSemantics,
	markup: Node,
	child: Node,
	read: Node,
): boolean =>
	markup.type === 'JSXExpressionContainer' &&
	unwrap(child) === read &&
	module.parentOf(markup)?.type === 'JSXAttribute';

// A component's prop or child: the component reads it in its own code, which the page cannot vouch for.
function handsToComponent(module: ModuleSemantics, markup: Node): boolean {
	if (markup.type !== 'JSXExpressionContainer') return false;
	const holder = module.parentOf(markup);
	const opening =
		holder?.type === 'JSXAttribute'
			? module.parentOf(holder)
			: holder?.type === 'JSXElement'
				? holder.openingElement
				: null;
	if (opening?.type !== 'JSXOpeningElement') return false;
	return (
		opening.name.type !== 'JSXIdentifier' || module.referenceOf(opening.name)?.binding != null
	);
}

function isComputedBody(
	module: ModuleSemantics,
	fn: FunctionNode,
	frameworkApiImports: ReadonlyMap<string, FrameworkApiName>,
): boolean {
	const call = module.parentOf(fn);
	if (call?.type !== 'CallExpression' || call.arguments[0] !== fn) return false;
	const callee = unwrap(call.callee);
	return (
		callee.type === 'Identifier' &&
		frameworkApiImports.get(callee.name) === 'computed' &&
		module.referenceOf(callee)?.binding?.import != null
	);
}
