import type { ModuleSemantics } from './shared-ast.ts';
import { keyName, unwrap, type Ast } from './call-reach-ast.ts';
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
const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);
/** Markup nodes whose own expression is worked out again whenever what it reads changes. */
const MARKUP = new Set([
	'JSXExpressionContainer',
	'JSXForExpression',
	'JSXIfExpression',
	'JSXSwitchExpression',
]);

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
	const param = page && (page.params as Ast[] | undefined)?.[0];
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

function defaultExportedFunction(module: ModuleSemantics): Ast | null {
	for (const statement of module.program.body as unknown as Ast[]) {
		if (statement.type !== 'ExportDefaultDeclaration') continue;
		const declaration = unwrap(statement.declaration as Ast);
		return FUNCTIONS.has(declaration.type) ? declaration : null;
	}
	return null;
}

type PropReads = { readonly url: Ast[]; readonly request: Ast[] };

// The expressions that evaluate to the page's `url` and its request props; null when the props are handed on whole.
function propReads(
	module: ModuleSemantics,
	param: Ast,
	serverOnlyPropNames: ReadonlySet<string>,
): PropReads | null {
	const reads: PropReads = { url: [], request: [] };
	if (param.type === 'Identifier') {
		for (const reference of referencesOf(module, param)) {
			const member = parentNode(module, reference.node as unknown as Ast);
			if (!member || member.type !== 'MemberExpression' || member.computed || member.object !== reference.node)
				return null;
			const name = keyName(member.property as Ast);
			if (name === URL_PROP) reads.url.push(member);
			else if (name !== null && serverOnlyPropNames.has(name)) reads.request.push(member);
		}
		return reads;
	}
	if (param.type !== 'ObjectPattern') return null;
	for (const property of param.properties as Ast[]) {
		if (property.type === 'RestElement') return null;
		const name = property.computed ? null : keyName(property.key as Ast);
		if (name === null) return null;
		const request = serverOnlyPropNames.has(name);
		if (name !== URL_PROP && !request) continue;
		const value = property.value as Ast;
		const local = value.type === 'AssignmentPattern' ? (value.left as Ast) : value;
		if (local.type !== 'Identifier') return null;
		for (const reference of referencesOf(module, local))
			(request ? reads.request : reads.url).push(reference.node as unknown as Ast);
	}
	return reads;
}

function parentNode(module: ModuleSemantics, node: Ast): Ast | null {
	return module.parentOf(node as never) as unknown as Ast | null;
}

function referencesOf(module: ModuleSemantics, declaration: Ast) {
	const binding = module.bindingOf(declaration as never);
	return (binding?.references ?? []).filter(
		(reference) => !reference.inTypePosition && reference.node !== (declaration as never),
	);
}

function memberNameOf(module: ModuleSemantics, read: Ast): string | null {
	const parent = parentNode(module, read);
	if (!parent || parent.type !== 'MemberExpression' || parent.computed || parent.object !== read) return null;
	return keyName(parent.property as Ast);
}

function readsRequestWithoutAddress(module: ModuleSemantics, read: Ast): boolean {
	const member = memberNameOf(module, read);
	if (member === REQUEST_MEMBER) {
		const request = parentNode(module, read)!;
		const part = memberNameOf(module, request);
		return part !== null && REQUEST_PARTS_WITHOUT_ADDRESS.has(part);
	}
	return member !== null && !REQUEST_ADDRESS_MEMBERS.has(member);
}

function readsOnlyPathStableMember(module: ModuleSemantics, read: Ast): boolean {
	const member = memberNameOf(module, read);
	return member !== null && PATH_STABLE_URL_MEMBERS.has(member);
}

// Walks out from the read: the first function, markup expression or statement around it decides.
function readInComputedOrMarkup(
	module: ModuleSemantics,
	read: Ast,
	page: Ast,
	frameworkApiImports: ReadonlyMap<string, FrameworkApiName>,
): boolean {
	let child = read;
	for (let node = parentNode(module, read); node; child = node, node = parentNode(module, node)) {
		if (node === page) return false;
		if (FUNCTIONS.has(node.type)) return isComputedBody(module, node, frameworkApiImports);
		if (MARKUP.has(node.type))
			return (
				!handsWholeUrlToAttribute(module, node, child, read) &&
				!handsToComponent(module, node) &&
				!holdsFunction(child)
			);
		if (node.type.endsWith('Statement') || node.type === 'VariableDeclarator') return false;
	}
	return false;
}

// `<Child url={url} />`: the child reads it however it likes, so the page cannot vouch for its reads.
function handsWholeUrlToAttribute(module: ModuleSemantics, markup: Ast, child: Ast, read: Ast): boolean {
	if (markup.type !== 'JSXExpressionContainer' || unwrap(child) !== read) return false;
	return parentNode(module, markup)?.type === 'JSXAttribute';
}

// A markup expression holding a function is not one the browser can work out again, so it keeps its landing value.
function holdsFunction(expression: Ast): boolean {
	let found = false;
	const visit = (node: unknown): void => {
		if (found || !node || typeof node !== 'object') return;
		if (Array.isArray(node)) return node.forEach(visit);
		const type = (node as Ast).type;
		if (typeof type !== 'string') return;
		if (FUNCTIONS.has(type)) {
			found = true;
			return;
		}
		for (const [key, value] of Object.entries(node)) if (key !== 'parent') visit(value);
	};
	visit(expression);
	return found;
}

// A component's prop or child: the component reads it in its own code, which the page cannot vouch for.
function handsToComponent(module: ModuleSemantics, markup: Ast): boolean {
	if (markup.type !== 'JSXExpressionContainer') return false;
	const holder = parentNode(module, markup);
	const opening =
		holder?.type === 'JSXAttribute'
			? parentNode(module, holder)
			: holder?.type === 'JSXElement'
				? (holder.openingElement as Ast)
				: null;
	const name = opening?.type === 'JSXOpeningElement' ? (opening.name as Ast) : null;
	if (!name) return false;
	if (name.type !== 'JSXIdentifier') return true;
	return module.referenceOf(name as never)?.binding != null;
}

function isComputedBody(
	module: ModuleSemantics,
	fn: Ast,
	frameworkApiImports: ReadonlyMap<string, FrameworkApiName>,
): boolean {
	const call = parentNode(module, fn);
	if (!call || call.type !== 'CallExpression' || (call.arguments as Ast[])[0] !== fn) return false;
	const callee = unwrap(call.callee as Ast);
	if (callee.type !== 'Identifier') return false;
	return (
		frameworkApiImports.get(String(callee.name)) === 'computed' &&
		module.referenceOf(callee as never)?.binding?.import != null
	);
}
