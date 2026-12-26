// What may be typed at the caret of a block file, read from the yuku analyzer's tree, scopes and exports; runs in the compile worker.
import { core, type JSXCodeBlock, type JSXForExpression, type JSXIfExpression, type JSXSwitchExpression, type JSXTryExpression } from '@markless/yuku';
import { BindingFlags, Project, type Binding, type Node, type SourceFile as Module } from '../../../../packages/compiler/node_modules/yuku/dist/index.js';
import { analyzeModule as analyze, findAll } from '../../../../packages/compiler/src/js-ast.ts';
import { findAll as findAllCss } from '../../../../packages/compiler/node_modules/yuku-css/dist/ast.js';
import { parse as parseCss } from '../../../../packages/compiler/node_modules/yuku-css/dist/index.js';
import { VOID_TAG_NAMES } from '../../../../packages/compiler/src/passes/semantic-graph/collect-markup.ts';
import coreEntry from '../../../../packages/core/src/index.browser.ts?raw';
import uiEntry from '../../../../packages/headless/components/src/index.ts?raw';
import { HTML_ELEMENTS, SVG_ELEMENTS } from '../../../tooling/html-elements.ts';
import { CONSTRUCT_DOCS, HANDLER_DOC, IDENTIFIER_DOCS, type TokenDoc } from '../../../tooling/tsui-docs.ts';
import type { CodeFile, CompletionAnswer, CompletionRow, CompletionWant, InfoAnswer, Place, RenameAnswer, RenameSite, TypingEdit } from './protocol.ts';
import { definitionAt, renameAt, renameSiteAt } from './symbol-facts.ts';
import { BLOCK_PACKAGES, CORE_PACKAGE } from './source-packages.ts';

const BLOCKS = ['@if', '@for', '@switch', '@try', '@{'] as const;

type Spanned = { readonly start: number; readonly end: number };
type Tree = Node & Spanned;
const span = (node: Node) => node as unknown as Tree;
const inside = (node: Node, offset: number) => span(node).start < offset && offset < span(node).end;
const field = <T>(node: Node | null | undefined, key: string) =>
	(node as unknown as Record<string, T> | null | undefined)?.[key];

/** What may follow the node just before the caret, in the order the arms are written. */
function continuations(module: Module, children: readonly Node[], offset: number): string[] {
	let before: Node | undefined;
	for (const child of children) {
		const { start, end } = span(child);
		if (start >= offset) break;
		if (child.type === 'JSXText') {
			if (module.source.slice(start, Math.min(end, offset)).trim() !== '') return [];
			continue;
		}
		before = child;
	}
	if (!before) return [];
	if (before.type === 'JSXIfExpression') {
		let tail = (before as JSXIfExpression).alternate as Node | null;
		while (tail?.type === 'IfStatement') tail = field<Node | null>(tail, 'alternate') ?? null;
		return tail ? [] : ['@else if', '@else'];
	}
	if (before.type === 'JSXForExpression') return (before as JSXForExpression).empty ? [] : ['@empty'];
	if (before.type === 'JSXTryExpression') {
		const block = before as JSXTryExpression;
		return [...(block.pending ? [] : ['@pending']), ...(block.handler ? [] : ['@catch'])];
	}
	return [];
}

/** Whether a `{ }` block holds template, as each arm of `@if`, `@for`, `@switch` and `@try` does. */
function isArm(module: Module, block: Node): boolean {
	let parent = module.parentOf(block);
	if (parent?.type === 'CatchClause' || parent?.type === 'SwitchCase') parent = module.parentOf(parent);
	while (parent?.type === 'IfStatement') parent = module.parentOf(parent);
	return (
		parent?.type === 'JSXIfExpression' ||
		parent?.type === 'JSXForExpression' ||
		parent?.type === 'JSXTryExpression' ||
		parent?.type === 'JSXSwitchExpression'
	);
}

// The nodes between an arm's `{ }` and the block that owns it.
const BLOCK_PARTS = /^(JSXIfExpression|JSXForExpression|JSXTryExpression|JSXSwitchExpression|IfStatement|SwitchCase|CatchClause)$/;

/** Why `@` or `<` offers nothing at a place in a `@{ }` body; the reader sees this instead of silence. */
export const REASONS = {
	setup: 'Blocks and elements go after the setup lines.',
	one: 'A block shows one element. Wrap both in <> and </>.',
} as const;

type MarkupSite = {
	readonly tokens: string[];
	/** The element or fragment whose children hold the place. */
	readonly element: Node | undefined;
	readonly reason?: undefined;
	/** Why markup written here will not build as it stands. */
	readonly note?: string | undefined;
};
type Refusal = { readonly reason: string };

/** The `@` tokens allowed at `offset`, and the element whose children hold it, or null where markup may not go. */
function markupSite(module: Module, offset: number): MarkupSite | Refusal | null {
	const deepest = module.nodeAt(offset);
	if (!deepest) return null;
	let arm: string[] | undefined;
	let armNote: string | undefined;
	for (const node of module.ancestors(deepest)) {
		// A node the offset only touches, such as the element right after the caret, does not hold it.
		if (node.type === 'JSXText' || node.type === 'Program' || !inside(node, offset)) continue;
		if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
			const fragment = node.type === 'JSXFragment';
			const open = span(field<Node>(node, fragment ? 'openingFragment' : 'openingElement')!).end;
			const closing = field<Node | null>(node, fragment ? 'closingFragment' : 'closingElement');
			const close = closing ? span(closing).start : span(node).end;
			if (!arm && (offset < open || offset > close)) return null;
			const tokens = arm ?? [...continuations(module, field<Node[]>(node, 'children')!, offset), ...BLOCKS];
			return { tokens, element: node, note: armNote };
		}
		if (arm) {
			if (BLOCK_PARTS.test(node.type)) continue;
			return { tokens: arm, element: undefined, note: armNote };
		}
		// A `@{ }` body's output comes after its statements: from the last one's end up to the output's start.
		if (node.type === 'JSXCodeBlock') {
			const block = node as JSXCodeBlock;
			const from = block.body.length > 0 ? span(block.body.at(-1)!).end : span(node).start + 2;
			const to = block.render ? span(block.render as Node).start : span(node).end - 1;
			if (offset < from) return { reason: REASONS.setup };
			// A second element after the one the body shows is still markup to help write; the build says it needs a wrapper.
			if (offset > to) return { tokens: [...BLOCKS], element: undefined, note: REASONS.one };
			return { tokens: [...BLOCKS], element: undefined };
		}
		if (node.type === 'BlockStatement') {
			if (!isArm(module, node)) return null;
			const body = field<Node[]>(node, 'body')!;
			arm = [...continuations(module, body, offset), ...BLOCKS];
			// An arm, like a component body, shows one node; a second one needs a wrapper to build.
			if (body.some((child) => child.type !== 'JSXText')) armNote = REASONS.one;
			continue;
		}
		if (node.type === 'JSXSwitchExpression') {
			const block = node as JSXSwitchExpression;
			if (offset <= span(block.discriminant as Node).end + 1) return null;
			arm = block.cases.some((entry) => entry.test === null) ? ['@case'] : ['@case', '@default'];
			continue;
		}
		return null;
	}
	return arm ? { tokens: arm, element: undefined, note: armNote } : null;
}

/** The `@` tokens allowed at `offset` in an analyzed module, or null where no block may start. */
export function constructsAt(module: Module, offset: number): string[] | null {
	const site = markupSite(module, offset);
	return site && site.reason === undefined ? site.tokens : null;
}

const constructRows = (tokens: readonly string[]): CompletionRow[] =>
	tokens.map((token) => ({ label: token, kind: CONSTRUCT_DOCS[token]!.kind, doc: CONSTRUCT_DOCS[token]!.doc }));

const parentOf = (module: Module, node: Node) => module.parentOf(node);

/** The words a row shows for a binding: what Markless calls a `state` or `computed`, else its kind. */
function kindOf(module: Module, binding: Binding): string {
	if (binding.has(BindingFlags.Parameter)) return 'parameter';
	if (binding.has(BindingFlags.Import)) return 'import';
	if (binding.has(BindingFlags.Function)) return 'function';
	const declarator = parentOf(module, binding.declarations[0]!);
	const init = declarator?.type === 'VariableDeclarator' ? field<Node | null>(declarator, 'init') : undefined;
	const callee = init?.type === 'CallExpression' ? field<Node>(init, 'callee') : undefined;
	const api = callee && module.referenceOf(callee)?.binding;
	const imported = api && module.imports.find((entry) => entry.local === api);
	if (imported?.specifier === CORE_PACKAGE && (imported.name === 'state' || imported.name === 'computed'))
		return IDENTIFIER_DOCS[imported.name]!.kind;
	return binding.has(BindingFlags.Const) ? 'constant' : 'variable';
}

const PATTERN_PARTS = new Set(['Identifier', 'ObjectPattern', 'ArrayPattern', 'Property', 'AssignmentPattern', 'RestElement']);

/** Whether `node` sits in the initializer of the declaration that declares `binding`, where the name cannot be read yet. */
function inOwnInitializer(module: Module, binding: Binding, node: Node): boolean {
	for (const holder of module.ancestors(binding.declarations[0]!)) {
		if (holder.type === 'VariableDeclarator') {
			const init = field<Node | null>(holder, 'init');
			return !!init && span(init).start <= span(node).start && span(node).end <= span(init).end;
		}
		if (!PATTERN_PARTS.has(holder.type)) return false;
	}
	return false;
}

function bindingsFrom(module: Module, node: Node, keep: (binding: Binding) => boolean = () => true) {
	const seen = new Set<string>();
	const rows: CompletionRow[] = [];
	for (const scope of module.scopeOf(node).ancestors()) {
		if (scope.kind === 'global') continue;
		for (const binding of scope.bindings) {
			if (seen.has(binding.name) || !binding.visibleIn('value')) continue;
			seen.add(binding.name);
			if (binding.declarations[0] && inOwnInitializer(module, binding, node)) continue;
			if (keep(binding)) rows.push({ label: binding.name, kind: kindOf(module, binding), doc: '' });
		}
	}
	return rows;
}

const NOT_SCRIPT = new Set([
	'JSXText',
	'Literal',
	'TemplateElement',
	'JSXIdentifier',
	'JSXAttribute',
	'JSXOpeningElement',
	'JSXClosingElement',
	'JSXElement',
	'JSXFragment',
]);
const SCRIPT = new Set(['JSXExpressionContainer', 'ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);

/** Names in scope at `offset` of a module without the word, when `offset` sits in script code. */
function namesWithoutWord(module: Module, offset: number) {
	const deepest = module.nodeAt(offset);
	if (!deepest) return null;
	const before = module.nodeAt(offset - 1);
	// The word continues a name the code already has, so it is not a new word.
	if (before?.type === 'Identifier' && span(before).end === offset) return null;
	for (const node of module.ancestors(deepest)) {
		if (NOT_SCRIPT.has(node.type)) return null;
		if (node.type === 'MemberExpression' && span(field<Node>(node, 'object')!).end <= offset) return null;
		if (SCRIPT.has(node.type) && inside(node, offset)) return bindingsFrom(module, deepest);
	}
	return null;
}

const elementRow = (tag: string, kind: string, doc: string): CompletionRow => ({
	label: tag,
	kind,
	doc,
	insert: VOID_TAG_NAMES.has(tag) ? `${tag}| />` : `${tag}|></${tag}>`,
	...(VOID_TAG_NAMES.has(tag) ? { closes: 'void' as const } : {}),
});
// The elements most pages are built from, listed first in this order; the rest follow alphabetically.
const COMMON_TAGS = ['div', 'p', 'span', 'button', 'a', 'section', 'h1', 'h2', 'h3', 'ul', 'li', 'img', 'input', 'form', 'label'];
const commonFirst = (tag: string) => (COMMON_TAGS.includes(tag) ? COMMON_TAGS.indexOf(tag) : COMMON_TAGS.length);
const HTML_ROWS = Object.entries(HTML_ELEMENTS)
	.sort(([left], [right]) => commonFirst(left) - commonFirst(right) || left.localeCompare(right))
	.map(([tag, doc]) => elementRow(tag, 'HTML element', doc));
const SVG_ROWS = Object.entries(SVG_ELEMENTS).map(([tag, doc]) => elementRow(tag, 'SVG element', doc));

const FRAGMENT_ROW: CompletionRow = { label: '>', kind: 'fragment', doc: 'Groups several elements with no element of its own.', insert: '>|</>' };

const isComponentName = (name: string) => name[0] !== undefined && name[0] !== name[0].toLowerCase();

/** The tag name an opening or closing element carries, `tabs.root` for a member name. */
function tagName(name: Node | undefined): string | undefined {
	if (name?.type === 'JSXIdentifier') return field<string>(name, 'name');
	if (name?.type === 'JSXMemberExpression') {
		const object = tagName(field<Node>(name, 'object'));
		const property = field<string>(field<Node>(name, 'property'), 'name');
		return object && property ? `${object}.${property}` : undefined;
	}
	return undefined;
}

/** Tags at a markup site: the closing tag of the element it sits in, the components in scope, then HTML or SVG. */
function tagRows(module: Module, offset: number, site: MarkupSite, fresh: boolean): CompletionRow[] {
	const rows: CompletionRow[] = [];
	const fragment = site.element?.type === 'JSXFragment';
	const open = site.element && !fragment && tagName(field<Node>(field<Node>(site.element, 'openingElement'), 'name'));
	if (open && fresh) rows.push({ label: `/${open}`, kind: 'closing tag', doc: '', insert: `/${open}>` });
	if (fragment && fresh) rows.push({ label: '/>', kind: 'closing tag', doc: '', insert: '/>' });
	const at = module.nodeAt(offset) ?? module.program;
	// The component being written is left out: rendering itself inside itself never ends.
	const own = (binding: Binding) => {
		const declaration = module.parentOf(binding.declarations[0]!);
		return !!declaration && span(declaration).start < offset && offset < span(declaration).end;
	};
	const isTag = (binding: Binding) => isComponentName(binding.name) && !own(binding) && declaresComponent(binding);
	for (const row of bindingsFrom(module, at, isTag))
		rows.push({ ...row, kind: 'component', insert: `${row.label}| />`, closes: 'self' });
	let svg = false;
	for (const node of module.ancestors(at))
		if (node.type === 'JSXElement' && tagName(field<Node>(field<Node>(node, 'openingElement'), 'name')) === 'svg') svg = true;
	return [...rows, ...(svg ? [] : [FRAGMENT_ROW]), ...(svg ? SVG_ROWS : HTML_ROWS)];
}

/** Whether a binding holds a component: a function, a const holding one, or an import that resolves to either. */
function declaresComponent(binding: Binding, seen = new Set<Binding>()): boolean {
	if (seen.has(binding)) return false;
	seen.add(binding);
	if (binding.has(BindingFlags.Function)) return true;
	if (binding.has(BindingFlags.Import)) {
		const record = binding.file.imports.find((entry) => entry.local === binding);
		const target = record?.resolvedFile?.resolveExport(record.name ?? 'default')?.binding;
		return !!target && declaresComponent(target, seen);
	}
	const declarator = binding.file.parentOf(binding.declarations[0]!);
	const init = declarator?.type === 'VariableDeclarator' ? field<Node | null>(declarator, 'init') : undefined;
	return init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression';
}

const attribute = (label: string, kind: string, doc: string, value: 'string' | 'expression' | 'none'): CompletionRow => ({
	label,
	kind,
	doc,
	insert: value === 'string' ? `${label}="|"` : value === 'expression' ? `${label}={|}` : label,
});
// Global HTML attributes and the common event handlers, as the docs write them.
const ELEMENT_ATTRIBUTES: readonly CompletionRow[] = [
	attribute('class', 'attribute', 'Class names for CSS.', 'string'),
	attribute('id', 'attribute', 'A name unique on the page.', 'string'),
	attribute('style', 'attribute', 'Inline CSS.', 'string'),
	attribute('title', 'attribute', 'Text shown on hover.', 'string'),
	attribute('hidden', 'attribute', 'Hides the element.', 'none'),
	attribute('role', 'attribute', 'What the element is, for assistive tech.', 'string'),
	attribute('tabindex', 'attribute', 'Where it falls in the Tab order.', 'string'),
	attribute('aria-label', 'attribute', 'Its name for assistive tech.', 'string'),
	...['onClick', 'onInput', 'onChange', 'onSubmit', 'onKeyDown', 'onFocus', 'onBlur', 'onPointerDown'].map((name) =>
		attribute(name, 'event handler', '', 'expression'),
	),
	...(['el', 'attach', 'onVisible', 'onIdle'] as const).map((name) =>
		attribute(name, IDENTIFIER_DOCS[name]!.kind, IDENTIFIER_DOCS[name]!.doc, 'expression'),
	),
];

/** The props a component declares: its first parameter's destructured names and its props type's members. */
function propsOf(definition: Binding | null | undefined): string[] | undefined {
	const declared = definition?.declarations[0];
	if (!declared || !definition) return undefined;
	const holder = definition.file.parentOf(declared);
	const fn =
		holder?.type === 'FunctionDeclaration'
			? holder
			: holder?.type === 'VariableDeclarator'
				? field<Node | null>(holder, 'init')
				: undefined;
	const param = field<Node[]>(fn, 'params')?.[0];
	if (!param) return fn ? [] : undefined;
	const names = new Set<string>();
	for (const property of field<Node[]>(param, 'properties') ?? []) {
		const key = field<Node>(property, 'key');
		if (key?.type === 'Identifier') names.add(field<string>(key, 'name')!);
	}
	const type = field<Node>(field<Node>(param, 'typeAnnotation'), 'typeAnnotation');
	for (const member of field<Node[]>(type, 'members') ?? []) {
		const key = field<Node>(member, 'key');
		if (key?.type === 'Identifier') names.add(field<string>(key, 'name')!);
	}
	return [...names];
}

/** The binding a component tag names, following an import into another block file. */
function componentDefinition(module: Module, name: Node): Binding | null | undefined {
	const binding = module.referenceOf(name)?.binding;
	if (!binding || !binding.has(BindingFlags.Import)) return binding;
	const record = module.imports.find((entry) => entry.local === binding);
	return record?.resolvedFile?.resolveExport(record.name ?? 'default')?.binding;
}

function attributeRows(module: Module, opening: Node): CompletionRow[] | null {
	const name = field<Node>(opening, 'name');
	const tag = tagName(name);
	if (!tag) return null;
	const present = new Set(
		(field<Node[]>(opening, 'attributes') ?? []).map((entry) => field<string>(field<Node>(entry, 'name'), 'name')),
	);
	let rows: readonly CompletionRow[] = ELEMENT_ATTRIBUTES;
	if (isComponentName(tag)) {
		const props = name?.type === 'JSXIdentifier' ? propsOf(componentDefinition(module, name)) : undefined;
		if (!props) return null;
		rows = props.map((prop) => attribute(prop, 'prop', '', 'expression'));
	}
	return rows.filter((row) => !present.has(row.label));
}

/** Class names a block's CSS defines, read from its stylesheets and `<style>` elements by yuku-css. */
function classesIn(css: string, from: string, into: Map<string, string>): void {
	const { ast, diagnostics } = parseCss(css, { parseValue: false, parseAtrulePrelude: false });
	if (diagnostics.length > 0) return;
	for (const node of findAllCss(ast, (entry) => entry.type === 'ClassSelector')) {
		const name = (node as unknown as { name: string }).name;
		if (!into.has(name)) into.set(name, from);
	}
}

const entryModules = new Map<string, Module>();
/** A package's entry, analyzed once, for the names it exports. */
function packageEntry(specifier: string): Module | undefined {
	const text = specifier === CORE_PACKAGE ? coreEntry : specifier === BLOCK_PACKAGES[1] ? uiEntry : undefined;
	if (text === undefined) return undefined;
	let module = entryModules.get(specifier);
	if (!module) entryModules.set(specifier, (module = analyze(text, { path: `/${specifier}/index.ts` })));
	return module;
}

function exportRows(module: Module, declaration: Node): CompletionRow[] | null {
	const specifier = field<string>(field<Node>(declaration, 'source'), 'value');
	if (specifier === undefined) return null;
	const record = module.imports.find((entry) => entry.specifier === specifier);
	const target = record?.resolvedFile ?? packageEntry(specifier);
	if (!target) return null;
	const present = new Set(module.imports.filter((entry) => entry.specifier === specifier).map((entry) => entry.name));
	const rows: CompletionRow[] = [];
	for (const entry of target.exports)
		if (entry.name && entry.name !== 'default' && !present.has(entry.name) && !rows.some((row) => row.label === entry.name))
			rows.push({ label: entry.name, kind: entry.typeOnly ? 'type' : entry.kind === 'namespace' ? 'namespace' : 'export', doc: '' });
	return rows;
}

type Keyword = { readonly token: string; readonly start: number; readonly end: number };
const keyword = (token: string, start: number, end = start + token.length): Keyword => ({ token, start, end });
/** The `@` keyword between an arm and the one after it, such as `@else` between `}` and `{`. */
function between(before: Node | null | undefined, after: Node | null | undefined, offset: number, token: (after: Node) => string) {
	if (!before || !after || offset < span(before).end || offset >= span(after).start) return undefined;
	return keyword(token(after), span(before).end, span(after).start);
}
const elseToken = (alternate: Node) => (alternate.type === 'IfStatement' ? '@else if' : '@else');

/** The TSUI keyword at `offset` of the innermost node holding it. */
function keywordAt(node: Node, offset: number): Keyword | undefined {
	const { start } = span(node);
	const own = (token: string) => (offset < start + token.length ? keyword(token, start) : undefined);
	switch (node.type) {
		case 'JSXIfExpression':
		case 'IfStatement': {
			const head = node.type === 'IfStatement' ? (offset < start + 2 ? keyword('@else if', start, start + 2) : undefined) : own('@if');
			return head ?? between(field<Node>(node, 'consequent'), field<Node | null>(node, 'alternate'), offset, elseToken);
		}
		case 'JSXForExpression':
			return own('@for') ?? between(field<Node>(node, 'body'), field<Node | null>(node, 'empty'), offset, () => '@empty');
		case 'JSXTryExpression':
			return own('@try') ?? between(field<Node>(node, 'block'), field<Node | null>(node, 'pending'), offset, () => '@pending');
		case 'CatchClause':
			return own('@catch');
		case 'JSXSwitchExpression':
			return own('@switch');
		case 'SwitchCase':
			return own(field<Node | null>(node, 'test') ? '@case' : '@default');
		case 'JSXCodeBlock':
			return own('@{');
		default:
			return undefined;
	}
}

const ATTRIBUTE_DOCS = new Map(ELEMENT_ATTRIBUTES.filter((row) => row.doc).map((row) => [row.label, { kind: row.kind, doc: row.doc }]));

/** What the token at `offset` is: a construct, a documented name or tag, or a name the analyzer resolves. */
function infoIn(module: Module, offset: number): Omit<InfoAnswer, 'fromLastGood'> | null {
	const node = module.nodeAt(offset);
	if (!node) return null;
	const word = keywordAt(node, offset);
	if (word) return { ...word, ...CONSTRUCT_DOCS[word.token]! };
	const name = field<string>(node, 'name');
	if (name === undefined || (node.type !== 'Identifier' && node.type !== 'JSXIdentifier')) return null;
	const { start, end } = span(node);
	const card = (doc: TokenDoc, extra: Partial<InfoAnswer> = {}) => ({ start, end, token: name, kind: doc.kind, doc: doc.doc, ...extra });
	const parent = module.parentOf(node);
	if (node.type === 'JSXIdentifier' && parent?.type === 'JSXAttribute') {
		const doc = ATTRIBUTE_DOCS.get(name) ?? (/^on[A-Z]/.test(name) ? HANDLER_DOC : undefined);
		return doc ? card(doc) : null;
	}
	if (node.type === 'JSXIdentifier' && module.parentOf(parent!)?.type === 'JSXStyleElement') return card(IDENTIFIER_DOCS.style!);
	// `{ state }` has an imported name and a local one; the local one holds the binding.
	const named = parent?.type === 'ImportSpecifier' ? (field<Node>(parent, 'local') ?? node) : node;
	const binding = module.bindingOf(named) ?? module.referenceOf(node)?.binding;
	if (!binding) {
		const tag = node.type === 'JSXIdentifier' && (parent?.type === 'JSXOpeningElement' || parent?.type === 'JSXClosingElement');
		const doc = tag ? ((HTML_ELEMENTS as Record<string, string>)[name] ?? (SVG_ELEMENTS as Record<string, string>)[name]) : undefined;
		return doc ? card({ kind: name in HTML_ELEMENTS ? 'HTML element' : 'SVG element', doc }) : null;
	}
	const imported = binding.has(BindingFlags.Import) ? module.imports.find((entry) => entry.local === binding) : undefined;
	if (imported?.specifier === CORE_PACKAGE && imported.name && IDENTIFIER_DOCS[imported.name]) return card(IDENTIFIER_DOCS[imported.name]!);
	if (name === 'children' && binding.has(BindingFlags.Parameter)) return card(IDENTIFIER_DOCS.children!);
	const definition = binding.definition();
	const declaredAt = definition?.binding?.declarations[0] ?? binding.declarations[0];
	const home = definition?.binding ? definition.file : module;
	const declared = declaredAt && {
		file: home.path!.slice(1),
		line: home.source.slice(0, span(declaredAt).start).split('\n').length,
	};
	return card({ kind: kindOf(module, binding), doc: '' }, { ...(declared ? { declared } : {}), ...(imported ? { from: imported.specifier } : {}) });
}

/** One character to underline for a span with no width: the one at `start`, or before it at a line end. */
function visible(source: string, start: number, end: number): [number, number] {
	if (end > start) return [start, end];
	return source[start] === undefined || source[start] === '\n' ? [Math.max(start - 1, 0), Math.max(start, 1)] : [start, start + 1];
}

const answer = (want: CompletionWant, anchor: number, rows: CompletionRow[] | null | undefined, fromLastGood = false, note?: string) =>
	rows && rows.length > 0 ? { want, anchor, rows, fromLastGood, ...(note ? { note } : {}) } : null;

/** Answers completion requests for one block, keeping its files analyzed together and each file's last version that parsed. */
export function createCompleter(): {
	/** Analyzes the block's files as they are compiled, so requests see the other files and a recent version that parsed. */
	observe(files: readonly CodeFile[]): void;
	/** What may be typed at `caret` of `file`, just after the reader typed the character before it. */
	complete(file: string, source: string, caret: number): CompletionAnswer | null;
	/** What the token at `offset` of `file` is, from the analysis of `source` or its last version that parsed. */
	infoAt(file: string, source: string, offset: number): InfoAnswer | null;
	/** Where the name at `offset` of `file` is declared, with the block's files as `current` holds them. */
	definition(file: string, offset: number, current: readonly CodeFile[]): Place | null;
	/** The name a rename at `offset` of `file` would start from, or why there is none. */
	renameable(file: string, offset: number, current: readonly CodeFile[]): RenameSite;
	/** The edits renaming the name at `offset` of `file` to `name` across the block, or why not. */
	rename(file: string, offset: number, name: string, current: readonly CodeFile[]): RenameAnswer;
	/** The span a diagnostic starting at `offset` names, on its first line. */
	problemSpan(file: string, source: string, offset: number): [number, number] | undefined;
	/** The parser's own errors in a block file, each with its span. */
	syntaxErrors(file: string, source: string): { readonly start: number; readonly end: number; readonly message: string }[];
	/** After a typed `>`: the closing tag the element or fragment it ends lacks. */
	afterTyping(file: string, source: string, caret: number): TypingEdit | null;
} {
	const lastGood = new Map<string, Module>();
	const files = new Map<string, string>();
	// The block's files sit side by side, so a relative specifier names one of them or nothing in the project.
	const resolve = (specifier: string, importer: string) => {
		if (!specifier.startsWith('.')) return false;
		const path = new URL(specifier, `file://${importer}`).pathname;
		return files.has(path.slice(1)) ? path : null;
	};
	const project = new Project({ core, resolve });
	const classes = new Map<string, string>();

	// The project holds only versions that parse: setting a path again retires the module it held.
	function parsed(file: string, code: string): Module | undefined {
		if (!file.endsWith('.tsui') && !file.endsWith('.ts')) return undefined;
		const good = lastGood.get(file);
		if (good?.source === code && good.isCurrent) return good;
		if (analyze(code, { path: `/${file}` }).diagnostics.length > 0) return undefined;
		const module = project.set(`/${file}`, code);
		lastGood.set(file, module);
		return module;
	}

	function readClasses(): void {
		classes.clear();
		for (const [name, code] of files) {
			if (name.endsWith('.css')) classesIn(code, name, classes);
			const module = lastGood.get(name);
			for (const style of module ? findAll(module.program, 'JSXStyleElement') : [])
				for (const sheet of field<{ source: string }[]>(style, 'children') ?? []) classesIn(sheet.source, name, classes);
		}
	}

	// Where `offset` of `code` lands in the file's last good version, when it lies outside the stretch that changed since.
	function inLastGood(file: string, code: string, offset: number): [Module, number] | undefined {
		const good = lastGood.get(file);
		if (!good) return undefined;
		const old = good.source;
		let prefix = 0;
		while (prefix < old.length && prefix < code.length && old[prefix] === code[prefix]) prefix++;
		let suffix = 0;
		while (suffix < old.length - prefix && suffix < code.length - prefix && old[old.length - 1 - suffix] === code[code.length - 1 - suffix])
			suffix++;
		if (offset <= prefix) return [good, offset];
		if (offset >= code.length - suffix) return [good, offset - code.length + old.length];
		return undefined;
	}

	/** The analysis of the file without the characters from `start` to `end`: fresh, else the last good one. */
	function without(file: string, source: string, start: number, end: number): [Module, number, boolean] | undefined {
		const code = source.slice(0, start) + source.slice(end);
		const module = parsed(file, code);
		if (module) return [module, start, false];
		const mapped = inLastGood(file, code, start);
		return mapped && [...mapped, true];
	}

	/** Completions from a tree that holds the typed character. */
	function fromTree(module: Module, file: string, caret: number, typed: string): CompletionAnswer | null {
		const word = module.nodeAt(caret - 1);
		const at = module.nodeAt(caret) ?? module.program;
		const holder = word && span(word).end >= caret && word.type === 'Literal' ? word : at.type === 'Literal' ? at : undefined;
		if (holder && inside(holder, caret) && typeof field<unknown>(holder, 'value') === 'string') {
			const parent = module.parentOf(holder);
			if (parent?.type === 'ImportDeclaration' || parent?.type === 'ImportExpression') {
				const rows = [...files.keys()]
					.filter((name) => name !== file)
					.map((name) => ({ label: `./${name}`, kind: 'file', doc: '' }));
				return answer('specifiers', span(holder).start + 1, [...rows, ...BLOCK_PACKAGES.map((name) => ({ label: name, kind: 'package', doc: '' }))]);
			}
			if (parent?.type === 'JSXAttribute' && field<string>(field<Node>(parent, 'name'), 'name') === 'class') {
				// A class list is space-separated, as the DOM reads it.
				const start = span(holder).start + 1;
				const before = module.source.slice(start, caret).split(/\s/);
				const current = before.at(-1)!;
				const listed = new Set(String(field<string>(holder, 'value')).split(/\s+/));
				listed.delete(current);
				const rows = [...classes]
					.filter(([name]) => !listed.has(name))
					.map(([name, from]) => ({ label: name, kind: 'class', doc: from }));
				return answer('classes', caret - current.length, rows);
			}
			return null;
		}
		if (word && span(word).end === caret && word.type === 'JSXIdentifier') {
			const parent = module.parentOf(word);
			if (parent?.type === 'JSXAttribute' && field<Node>(parent, 'name') === word)
				return answer('attributes', span(word).start, attributeRows(module, module.parentOf(parent)!));
			return null;
		}
		if (word && span(word).end === caret && word.type === 'Identifier') {
			const parent = module.parentOf(word);
			if (parent?.type === 'ImportSpecifier' && span(field<Node>(parent, 'imported')!).start === span(word).start)
				return answer('exports', span(word).start, exportRows(module, module.parentOf(parent)!));
			const reference = module.referenceOf(word);
			if (!reference || reference.inTypePosition) return null;
			return answer('names', span(word).start, bindingsFrom(module, word));
		}
		if (at.type === 'JSXOpeningElement' && inside(at, caret) && /\s/.test(typed))
			return answer('attributes', caret, attributeRows(module, at));
		if (at.type === 'ImportDeclaration' && caret < span(field<Node>(at, 'source')!).start) {
			const specifiers = field<Node[]>(at, 'specifiers') ?? [];
			// Only between the braces of a named import list; a default or namespace import has none.
			const named = specifiers.every((entry) => entry.type === 'ImportSpecifier');
			const opened = typed === '{' || typed === ',' || (typed === ' ' && specifiers.length > 0);
			if (named && opened) return answer('exports', caret, exportRows(module, at));
		}
		return null;
	}

	/** The closing tag for the opening tag or `<>` a typed `>` ends, when the file parses with it and not without it. */
	function closingTag(file: string, source: string, caret: number): TypingEdit | null {
		const closed = (value: string) => analyze(source.slice(0, caret) + value + source.slice(caret), { path: `/${file}` });
		const fragment = closed('</>');
		const opened = fragment.diagnostics.length === 0 && findAll(fragment.program, 'JSXFragment').some((node) => span(field<Node>(node, 'openingFragment')!).end === caret);
		if (opened) return { want: 'edit', start: caret, end: caret, value: '</>' };
		const probe = analyze(`${source.slice(0, caret - 1)}/>${source.slice(caret)}`, { path: `/${file}` });
		if (probe.diagnostics.length > 0) return null;
		const opening = [...probe.ancestors(probe.nodeAt(caret - 1) ?? probe.program)].find((node) => node.type === 'JSXOpeningElement');
		const name = opening && span(opening).end === caret + 1 ? tagName(field<Node>(opening, 'name')) : undefined;
		if (!name || VOID_TAG_NAMES.has(name)) return null;
		const value = `</${name}>`;
		return closed(value).diagnostics.length === 0 ? { want: 'edit', start: caret, end: caret, value } : null;
	}

	/** The current file's analysis after taking every block file as the editors hold it, when all of them parse. */
	function current(file: string, given: readonly CodeFile[]): Module | undefined {
		for (const entry of given) files.set(entry.name, entry.code);
		const modules = given.map((entry) => [entry.name, parsed(entry.name, entry.code)] as const);
		if (modules.some(([name, module]) => !module && (name.endsWith('.tsui') || name.endsWith('.ts')))) return undefined;
		return modules.find(([name]) => name === file)?.[1];
	}

	return {
		definition(file, offset, given) {
			const module = current(file, given);
			return module ? definitionAt(module, offset) : null;
		},
		renameable(file, offset, given) {
			const module = current(file, given);
			if (!module) return { refused: 'The code does not parse yet, so nothing can be renamed.' };
			const site = renameSiteAt(project, module, offset);
			return 'refused' in site ? site : { file, ...site };
		},
		rename(file, offset, name, given) {
			const module = current(file, given);
			if (!module) return { refused: 'The code does not parse yet, so nothing was renamed.' };
			return renameAt(project, module, offset, name, resolve);
		},
		infoAt(file, source, offset) {
			if (!file.endsWith('.tsui') && !file.endsWith('.ts')) return null;
			const whole = parsed(file, source);
			if (whole) {
				const info = infoIn(whole, offset);
				return info && { ...info, fromLastGood: false };
			}
			const mapped = inLastGood(file, source, offset);
			if (!mapped) return null;
			const [good, at] = mapped;
			const info = infoIn(good, at);
			const shift = offset - at;
			// The token must sit wholly on the unchanged side the offset mapped from.
			if (!info || inLastGood(file, source, info.start + shift)?.[1] !== info.start || inLastGood(file, source, info.end + shift)?.[1] !== info.end)
				return null;
			// The last good version's line numbers may no longer hold, so a name's card says no line.
			const { declared: _stale, ...kept } = info;
			return { ...kept, start: info.start + shift, end: info.end + shift, fromLastGood: true };
		},
		syntaxErrors(file, source) {
			if (!file.endsWith('.tsui') && !file.endsWith('.ts')) return [];
			return analyze(source, { path: `/${file}` })
				.diagnostics.filter((entry) => entry.severity === 'error')
				.map((entry) => ({ start: entry.start, message: entry.message, end: visible(source, entry.start, entry.end)[1] }));
		},
		problemSpan(file, source, offset) {
			if (!file.endsWith('.tsui') && !file.endsWith('.ts')) return undefined;
			const module = analyze(source, { path: `/${file}` });
			const lineStart = source.lastIndexOf('\n', offset - 1) + 1;
			const lineEnd = source.indexOf('\n', offset);
			const clip = ([start, end]: [number, number]): [number, number] => [start, lineEnd > start ? Math.min(end, lineEnd) : end];
			// The compiler reports the parser's first error on the same line, though not always from the same column.
			const parse = module.diagnostics.find((entry) => entry.start >= lineStart && (lineEnd < 0 || entry.start <= lineEnd));
			if (parse) return clip(visible(source, parse.start, parse.end));
			if (module.diagnostics.length > 0) return clip(visible(source, offset, offset));
			const node = module.nodeAt(offset);
			return clip(node && span(node).start === offset ? [offset, span(node).end] : visible(source, offset, offset));
		},
		afterTyping(file, source, caret) {
			if (!file.endsWith('.tsui') || source[caret - 1] !== '>' || parsed(file, source)) return null;
			return closingTag(file, source, caret);
		},
		observe(next) {
			files.clear();
			for (const file of next) {
				files.set(file.name, file.code);
				parsed(file.name, file.code);
			}
			readClasses();
		},
		complete(file, source, caret) {
			const typed = source[caret - 1] ?? '';
			if (!file.endsWith('.tsui') && !file.endsWith('.ts')) return null;
			if (typed === '@' || typed === '<') {
				const found = without(file, source, caret - 1, caret);
				if (!found) return null;
				const [module, offset, stale] = found;
				const site = markupSite(module, offset);
				if (!site) return null;
				if (site.reason !== undefined) return answer('reason', caret, [{ label: site.reason, kind: '', doc: '' }], stale);
				// `@else` and its kind continue the block before, so they need no wrapper.
				const continues = site.tokens.length > BLOCKS.length;
				if (typed === '@') return answer('blocks', caret - 1, constructRows(site.tokens), stale, continues ? undefined : site.note);
				return answer('tags', caret, tagRows(module, offset, site, !stale), stale, site.note);
			}
			const whole = parsed(file, source);
			if (whole) return fromTree(whole, file, caret, typed);
			if (!/[\w$]/.test(typed)) return null;
			const found = without(file, source, caret - 1, caret);
			return found ? answer('names', caret - 1, namesWithoutWord(found[0], found[1]), found[2]) : null;
		},
	};
}
