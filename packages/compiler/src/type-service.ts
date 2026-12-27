import type {
	JSXCodeBlock,
	JSXForExpression,
	JSXIfExpression,
	JSXSwitchExpression,
	JSXTryExpression,
} from '@markless/yuku';
import {
	walk,
	type ArrayPattern,
	type Identifier,
	type IfStatement,
	type JSXAttributeItem,
	type JSXClosingElement,
	type JSXElement,
	type JSXExpressionContainer,
	type JSXFragment,
	type JSXOpeningElement,
	type Node,
	type ObjectPattern,
	type TSTypeAnnotation,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	type Program,
	parseModule,
	type MarklessCompileError,
	type MarklessParseOptions,
	type MarklessParserComment,
} from './js-ast.ts';
import { marklessAttributeName } from '@markless/web/fns/attribute-name';
import { rawElementText } from './ast/raw-text.ts';
import { applyMarklessAllowDirectives, type CompilerDiagnostic } from './diagnostics.ts';
import { boundaryArmRendersInBrowserDiagnostic } from './passes/arm-renders-in-browser.ts';
import { buildSemanticGraphSync } from './passes/semantic-graph/index.ts';
import { frameworkApiSources } from './passes/semantic-graph/imports.ts';
import { lowerStateAccess } from './passes/state-lowering.ts';
import {
	asyncRefreshFacts,
	asyncRefreshInputs,
	type AsyncRefreshBoundary,
} from './passes/semantic-graph/async-refresh-facts.ts';
import { graphBindingMap } from './artifact-helpers/graph-paths.ts';
import { hasNode, isFunctionNode, isNode, type FunctionNode } from './ast/nodes.ts';
import { codeBlockOf, getComponentFunction, getElementTagNode, tsrxNode } from './ast/tsrx.ts';

export interface MarklessMappingData {
	verification: boolean;
	completion: boolean;
	semantic: boolean;
	navigation: boolean;
	structure: boolean;
	format: boolean;
	customData: {
		embeddedId?: string;
		content?: string;
		/** The span is the wrong name `wrongClosingTags` closed an open tag with. */
		wrongName?: true;
		readonly [key: string]: unknown;
	};
	readonly [key: string]: unknown;
}

export interface MarklessCodeMapping {
	sourceOffsets: number[];
	generatedOffsets: number[];
	lengths: number[];
	generatedLengths: number[];
	data: MarklessMappingData;
}

export interface MarklessVolarMappingsResult {
	code: string;
	mappings: MarklessCodeMapping[];
	cssMappings: MarklessCodeMapping[];
	/**
	 * Reserved for mappings of `<script>` regions. The yuku parser does not surface them
	 * yet, so the type service emits an empty array to keep the result shape stable for
	 * editor hosts that already read this field.
	 */
	scriptMappings: MarklessCodeMapping[];
	errors: MarklessCompileError[];
	sourceAst: Program;
	/** The text the compiler read: the authored one, or its repair when that was half typed. */
	parsedSource: string;
	/** The first authored syntax error a repair took out of `code`. One left in, such as a dot, TypeScript finds itself. */
	repairedError?: RepairedError;
}

export type RepairedError = {
	readonly message: string;
	readonly pos?: number | undefined;
	readonly end?: number | undefined;
};

export type TsrxTypeServiceOptions = MarklessParseOptions & {
	/** Close an open tag under a wrong name rather than not at all: TypeScript reports the tag once and reads on. */
	readonly wrongClosingTags?: boolean;
	readonly [key: string]: unknown;
};

type SourceTextSpan = {
	readonly sourceOffset: number;
	readonly text: string;
};

export type TsrxCodeMapping = MarklessCodeMapping;

export type MarklessTsrxTypeServiceResult = MarklessVolarMappingsResult;

const fullMappingData: MarklessMappingData = {
	verification: true,
	completion: true,
	semantic: true,
	navigation: true,
	structure: true,
	format: false,
	customData: {},
};
const valueMappingData: MarklessMappingData = {
	...fullMappingData,
	structure: false,
};
const gapMappingData: MarklessMappingData = {
	...fullMappingData,
	verification: false,
	semantic: false,
	navigation: false,
};
const structureMappingData: MarklessMappingData = {
	verification: false,
	completion: false,
	semantic: false,
	navigation: false,
	structure: true,
	format: false,
	customData: {},
};
type MappingProfile = 'full' | 'value' | 'gap' | 'structure';
const mappingProfiles: Record<MappingProfile, MarklessMappingData> = {
	full: fullMappingData,
	value: valueMappingData,
	gap: gapMappingData,
	structure: structureMappingData,
};
const mapStart = '\0markless-map:';
const mapSeparator = '\0';
const mapEnd = '\0/markless-map\0';

export function compileTsrxForTypeService(
	source: string,
	filename = 'module.tsui',
	options: TsrxTypeServiceOptions = {},
): MarklessTsrxTypeServiceResult {
	const errors: MarklessCompileError[] = [];
	const comments: MarklessParserComment[] = [];
	const sourceAst = parseModule(source, filename, {
		...options,
		authoredAttributeNames: true,
		authoredEmptyArms: true,
		collect: true,
		loose: !!options?.loose,
		errors,
		comments,
	});
	settleUnparsedStyles(sourceAst, errors);
	const emittedCode = emitProgramForTypeService(sourceAst, source, comments);
	const generated = finalizeSourceMapMarkers(emittedCode);
	addImportInsertionMappings(sourceAst, source, generated.mappings);

	return {
		code: generated.code,
		mappings: generated.mappings,
		cssMappings: collectCssMappings(sourceAst),
		scriptMappings: [],
		errors,
		sourceAst,
		parsedSource: source,
	};
}

export const compile_to_volar_mappings = compileTsrxForTypeService;

// The CSS parser's own diagnostic codes; a `<style>` whose sheet it rejects comes back as a plain element holding its text.
const CSS_PARSE_CODE = /^TSUI3\d{3}:/;

/**
 * A half-typed stylesheet must not cost the editor the whole file: a CSS parse error inside a
 * `<style>` is reported as a usage error at its CSS position, and the element is read as the
 * style element it is, so its text still maps to the CSS service.
 */
function settleUnparsedStyles(ast: Program, errors: MarklessCompileError[]): void {
	const cssErrors = errors.filter(
		(error) => error.type === 'fatal' && CSS_PARSE_CODE.test(error.message),
	);
	if (cssErrors.length === 0) return;
	const unparsed: JSXElement[] = [];
	walk(ast, {
		JSXElement(node) {
			const [first] = node.children;
			const last = node.children.at(-1);
			if (!first || !last || !isStyleTag(node) || rawElementText(node) === null) return;
			const inside = cssErrors.filter(({ pos }) => pos! >= first.start && pos! <= last.end);
			if (inside.length === 0) return;
			for (const error of inside) error.type = 'usage';
			unparsed.push(node);
		},
	});
	for (const node of unparsed) Object.assign(node, { type: 'JSXStyleElement' });
}

function isStyleTag({ openingElement: { name } }: JSXElement): boolean {
	return name.type === 'JSXIdentifier' && name.name === 'style';
}

/** True for a camelCase spelling, such as `strokeWidth`, that the compiler writes as a real attribute name. */
export function isCamelCaseAttributeSpelling(name: string): boolean {
	return marklessAttributeName(name) !== name;
}

/**
 * The warnings one file decides on its own - shapes that compile but do not
 * behave the way they read - for the editor and the type checker. Errors stay
 * with the build, which links the imports a single file cannot see.
 */
export function collectTsrxAuthorWarnings(
	source: string,
	filename = 'module.tsui',
): ReadonlyArray<CompilerDiagnostic> {
	let semanticGraph: ReturnType<typeof buildSemanticGraphSync>;
	try {
		semanticGraph = buildSemanticGraphSync({ filename, source });
	} catch {
		return [];
	}
	// An imported value can be graph state the build links in, so what lowering says about
	// a read or a write is decided by the build unless this file sees every binding alone.
	const seesEveryBinding = semanticGraph.moduleImports.every(
		(entry) => entry.typeOnly === true || FRAMEWORK_API_SOURCES.has(entry.source),
	);
	const lowering = seesEveryBinding ? lowerStateAccess({ semanticGraph }).diagnostics : [];
	const armWarnings = applyMarklessAllowDirectives(
		{
			source,
			filename,
			phase: 'public-render',
			diagnostics: semanticGraph.branchSites.flatMap(
				(site) => boundaryArmRendersInBrowserDiagnostic(site, semanticGraph) ?? [],
			),
		},
		{ reportUnused: false },
	);
	return [...semanticGraph.diagnostics, ...lowering, ...armWarnings].filter(
		(diagnostic) => diagnostic.severity === 'warning' && diagnostic.suppressed !== true,
	);
}

export type TsrxRefreshHover = {
	readonly start: number;
	readonly end: number;
	readonly text: string;
};

/** Editor hovers on each `@try` and async read saying what a refresh does, from the facts the runtime's busy marks follow. */
export function collectTsrxRefreshHovers(
	source: string,
	filename = 'module.tsui',
): ReadonlyArray<TsrxRefreshHover> {
	let graph: ReturnType<typeof buildSemanticGraphSync>;
	let program: Program;
	try {
		graph = buildSemanticGraphSync({ filename, source });
		program = parseModule(source, filename);
	} catch {
		return [];
	}
	const boundaries = asyncRefreshFacts(graph);
	const inputsOf = asyncRefreshInputs(graph);
	const hovers: TsrxRefreshHover[] = [];
	for (const boundary of boundaries) {
		const text = refreshText(
			boundary.values.map((value) => value.name),
			boundary.inputs.map((input) => input.name),
			tagsOf(boundary.busy),
			'block',
		);
		if (boundary.keywordSpan && text)
			hovers.push({ start: boundary.keywordSpan.start, end: boundary.keywordSpan.end, text });
	}
	for (const statement of program.body) {
		const component = getComponentFunction(statement);
		if (!component) continue;
		const bindings = graphBindingMap(graph, null, component.name);
		visitReads(component.node, (identifier) => {
			const binding = bindings.get(identifier.name);
			if (binding?.kind !== 'computed' || binding.async !== true) return;
			const busy = boundaries.flatMap((boundary) =>
				boundary.busy.filter((element) => element.values.includes(binding.id)),
			);
			const text = refreshText(
				[binding.name],
				inputsOf(binding.id).map((input) => input.name),
				tagsOf(busy),
				'value',
			);
			if (text) hovers.push({ start: identifier.start, end: identifier.end, text });
		});
	}
	return hovers;
}

function tagsOf(busy: AsyncRefreshBoundary['busy']): ReadonlyArray<string> {
	return [...new Set(busy.map((element) => element.tagName))];
}

const code = (name: string) => `\`${name}\``;
function listed(names: ReadonlyArray<string>, joiner: 'and' | 'or'): string {
	const quoted = names.map(code);
	return quoted.length < 2
		? (quoted[0] ?? '')
		: `${quoted.slice(0, -1).join(', ')} ${joiner} ${quoted.at(-1)}`;
}

function refreshText(
	values: ReadonlyArray<string>,
	inputs: ReadonlyArray<string>,
	busyTags: ReadonlyArray<string>,
	subject: 'block' | 'value',
): string | undefined {
	if (values.length === 0) return undefined;
	const named = listed(values, 'and');
	if (inputs.length === 0)
		return `${named} ${values.length > 1 ? 'read' : 'reads'} no state or prop, so ${values.length > 1 ? 'they run' : 'it runs'} once and never ${values.length > 1 ? 'refresh' : 'refreshes'}. To refresh it, read a counter in its recipe (\`let reload = state(0)\`) and bump it.`;
	const kept =
		subject === 'block'
			? 'this block keeps its content'
			: `the block keeps showing the current ${named}`;
	const marks =
		busyTags.length > 0
			? ` and marks ${busyTags.map((tag) => code(`<${tag}>`)).join(', ')} busy`
			: '';
	const here = subject === 'block' ? 'Text here' : 'Text';
	return `When ${listed(inputs, 'or')} ${inputs.length > 1 ? 'change' : 'changes'}, ${named} ${values.length > 1 ? 'run' : 'runs'} again: ${kept}${marks} until the new result lands. ${here} that reads ${listed(values, 'or')} keeps the ${listed(inputs, 'and')} it was fetched with.`;
}

// Identifiers read as values: not property names, object keys or member names after a dot.
function visitReads(component: Node, visit: (identifier: Identifier) => void): void {
	walk(component, {
		Identifier(node, path) {
			const { parent, key } = path;
			path.skip();
			if (parent?.type === 'MemberExpression' && key === 'property' && !parent.computed)
				return;
			if (parent?.type === 'Property' && key === 'key' && !parent.computed) return;
			visit(node);
		},
	});
}

const FRAMEWORK_API_SOURCES = frameworkApiSources();

function emitProgramForTypeService(
	program: Program,
	source: string,
	comments: readonly MarklessParserComment[] = [],
): string {
	// Statement spans exclude the gap a doc comment sits in, so it has to be carried over by hand.
	const docComments = comments
		.filter((comment) => comment.type === 'Block' && comment.value.startsWith('*'))
		.sort((left, right) => left.start - right.start);
	const parts: string[] = [];
	let cursor = 0;
	for (const statement of program.body) {
		const emitted = emitTopLevelStatement(statement, source);
		if (emitted) {
			for (const comment of docComments) {
				if (comment.start >= cursor && comment.end <= statement.start) {
					parts.push(source.slice(comment.start, comment.end));
				}
			}
			parts.push(emitted);
		}
		cursor = Math.max(cursor, statement.end);
	}
	return `/** @jsxImportSource @markless/compiler */\n${parts.join('\n')}`;
}

function emitTopLevelStatement(statement: Node, source: string): string {
	if (
		(statement.type === 'ExportNamedDeclaration' ||
			statement.type === 'ExportDefaultDeclaration') &&
		statement.declaration
	) {
		const { declaration } = statement;
		return `${sourceSliceRange(statement, source, statement.start, declaration.start)}${emitTopLevelStatement(declaration, source)}`;
	}

	if (isFunctionNode(statement)) {
		const block = codeBlockOf(statement);
		if (block) return emitFunctionWithTsrxBody(statement, block, source);
	}
	return emitPlainStatement(statement, source);
}

function emitFunctionWithTsrxBody(node: FunctionNode, body: JSXCodeBlock, source: string): string {
	const props = destructuredProps(node);
	if (!props)
		return `${sourceSliceRange(node, source, node.start, body.start)}${emitTsrxCodeBlock(body, source)}`;
	const header = `${sourceSliceRange(node, source, node.start, props.param.start)}${emitPropsParameter(props, source)}${sourceSliceRange(node, source, props.param.end, body.start)}`;
	return `${header}{\nreturn (${emitPropsPattern(props, source)} => ${emitTsrxCodeBlock(body, source)})(props);\n}`;
}

type DestructuredProps = {
	readonly param: Node;
	readonly pattern: ObjectPattern | ArrayPattern;
	readonly annotation: TSTypeAnnotation;
};

// A destructured component parameter is declared as `props: <its type>`, so a hover prints the call rather than the pattern; the authored pattern then destructures `props` as an inner arrow's parameter, so its names stay parameters at their authored positions.
function destructuredProps(fn: FunctionNode): DestructuredProps | null {
	if (fn.async || fn.generator || fn.params.length !== 1) return null;
	const [param] = fn.params;
	const pattern = param.type === 'AssignmentPattern' ? param.left : param;
	if (pattern.type !== 'ObjectPattern' && pattern.type !== 'ArrayPattern') return null;
	const annotation = pattern.typeAnnotation;
	return annotation && !namesProps(fn) ? { param, pattern, annotation } : null;
}

// Any `props` the component binds or reads would meet the declared parameter, so such a component keeps its authored parameter.
const namesProps = (fn: FunctionNode): boolean =>
	hasNode(fn, (node) => node.type === 'Identifier' && node.name === 'props');

function emitPropsParameter(
	{ param, pattern, annotation }: DestructuredProps,
	source: string,
): string {
	return `props${sourceSliceRange(pattern, source, annotation.start, pattern.end)}${sourceSliceRange(param, source, pattern.end, param.end)}`;
}

function emitPropsPattern({ pattern, annotation }: DestructuredProps, source: string): string {
	return `(${sourceSliceRange(pattern, source, pattern.start, annotation.start).trimEnd()}: typeof props)`;
}

function emitTsrxCodeBlock({ body, render: output }: JSXCodeBlock, source: string): string {
	const statements = body.map((statement) => emitPlainStatement(statement, source));
	const render = output ? emitTemplateNode(output, source) : '';
	// A construct, `{expression}` or `<{tag}>` render is a JSX child, so it needs a fragment to be returned.
	const markup =
		output?.type === 'JSXFragment' || (output?.type === 'JSXElement' && !dynamicTagOf(output));
	const renderStatement = render ? `return ${markup ? render : `<>${render}</>`};` : '';
	return ['{', ...statements, renderStatement, '}'].filter(Boolean).join('\n');
}

const emitPlainStatement = (statement: Node, source: string): string =>
	emitAroundTemplates(statement, source, 'full')?.trim() ?? sourceSlice(statement, source);

/** Code with each template in it written as the expression TypeScript reads; null when it has none. */
function emitAroundTemplates(node: Node, source: string, profile: MappingProfile): string | null {
	const replacements: Array<{
		readonly start: number;
		readonly end: number;
		readonly text: string;
	}> = [];
	collectPlainStatementTemplateReplacements(node, source, replacements);
	if (replacements.length === 0) return null;

	let text = '';
	let cursor = node.start;
	for (const replacement of replacements.sort((left, right) => left.start - right.start)) {
		text += sourceSliceRange(node, source, cursor, replacement.start, profile);
		text += replacement.text;
		cursor = replacement.end;
	}
	return text + sourceSliceRange(node, source, cursor, node.end, profile);
}

function emitTemplateNode(node: Node, source: string): string {
	switch (node.type) {
		case 'JSXElement':
			return dynamicTagOf(node)
				? `{${emitElement(node, source)}}`
				: emitElement(node, source);
		case 'JSXStyleElement':
			return '';
		case 'JSXFragment':
			return emitFragment(node, source);
		case 'JSXExpressionContainer':
			return emitExpressionContainer(node, source);
		case 'JSXIfExpression':
		case 'JSXForExpression':
		case 'JSXTryExpression':
		case 'JSXSwitchExpression':
			return `{${emitConstructExpression(node, source)}}`;
		case 'JSXCodeBlock':
			return `{${emitChildCodeBlockExpression(node, source)}}`;
		case 'JSXText':
			return markNodeText(node, source, 'value');
		default:
			return sourceSlice(node, source);
	}
}

function dynamicTagOf(node: JSXElement): JSXExpressionContainer | null {
	const tag = getElementTagNode(node);
	return tag.type === 'JSXExpressionContainer' ? tag : null;
}

/** The element as an expression. */
function emitElement(node: JSXElement, source: string): string {
	const tag = dynamicTagOf(node);
	if (tag) return emitDynamicElement(node, tag, source);
	const output = emitOpeningElement(node.openingElement, source);
	if (node.openingElement.selfClosing) return output;
	const closing = node.closingElement ? emitClosingElement(node.closingElement, source) : '';
	return `${output}${emitTemplateChildren(node.children, source)}${closing}`;
}

const markGap = (source: string, start: number, end: number): string =>
	markSourceText(start, source.slice(start, end), 'gap');

function emitOpeningElement(node: JSXOpeningElement, source: string): string {
	const { name } = node;
	return `${markGap(source, node.start, name.start)}${markNodeText(name, source, 'full')}${emitAttributes(node, name.end, source)}`;
}

// The attributes of an opening tag, and everything between them, from the end of its name to its `>`.
function emitAttributes(opening: JSXOpeningElement, nameEnd: number, source: string): string {
	let output = '';
	let cursor = nameEnd;
	for (const attribute of opening.attributes) {
		output += markGap(source, cursor, attribute.start) + emitAttribute(attribute, source);
		cursor = attribute.end;
	}
	return output + markGap(source, cursor, opening.end);
}

function emitClosingElement(node: JSXClosingElement, source: string): string {
	const { name } = node;
	return `${markGap(source, node.start, name.start)}${markNodeText(name, source, 'full')}${markGap(source, name.end, node.end)}`;
}

function emitAttribute(attribute: JSXAttributeItem, source: string): string {
	if (attribute.type === 'JSXSpreadAttribute')
		return emitInside(attribute, attribute.argument, source);
	const { name, value } = attribute;
	const written = markNodeText(name, source, 'full');
	if (!value) return written;
	const output = written + markGap(source, name.end, value.start);
	if (value.type === 'JSXExpressionContainer')
		return output + emitExpressionContainer(value, source);
	const text = output + markNodeText(value, source, 'value');
	if (value.type !== 'Literal') return text;
	const raw = source.slice(value.start, value.end);
	return (raw.startsWith('"') || raw.startsWith("'")) && raw.length >= 2
		? text +
				markOverlay(
					value.start + 1,
					raw.length - 2,
					raw.length - 1,
					raw.length - 2,
					'value',
				)
		: text;
}

/** An expression with the punctuation around it that `outer` writes, such as `{` and `}`. */
function emitInside(outer: Node, expression: Node, source: string): string {
	return `${markGap(source, outer.start, expression.start)}${emitValue(expression, source)}${markGap(source, expression.end, outer.end)}`;
}

function emitExpressionContainer(node: JSXExpressionContainer, source: string): string {
	return node.expression.type === 'JSXEmptyExpression'
		? markGap(source, node.start, node.end)
		: emitInside(node, node.expression, source);
}

function emitFragment({ start, end, children }: JSXFragment, source: string): string {
	const openingEnd = children[0]?.start ?? source.indexOf('>', start) + 1;
	const closingStart = children.at(-1)?.end ?? source.lastIndexOf('</', end);
	const opening = tagBracketSpans({ sourceOffset: start, text: source.slice(start, openingEnd) })
		.map((part) => markSourceText(part.sourceOffset, part.text, 'gap'))
		.join('');
	return `${opening}${emitTemplateChildren(children, source)}${markGap(source, closingStart, end)}`;
}

function emitDynamicElement(
	{ openingElement, children }: JSXElement,
	tag: JSXExpressionContainer,
	source: string,
): string {
	const attributes = emitAttributes(openingElement, tag.end, source);
	const rest = openingElement.selfClosing
		? ''
		: `${emitTemplateChildren(children, source)}</__Tag>`;
	return `((__Tag) => <__Tag${attributes}${rest})(${emitValue(tag.expression, source)})`;
}

function emitChildCodeBlockExpression(node: JSXCodeBlock, source: string): string {
	const statements = node.body.map((statement) => emitPlainStatement(statement, source));
	const render = node.render ? emitTemplateNode(node.render, source) : '';
	if (statements.length === 0 && !render)
		return markSourceReplacement(node.start, 1, 'null', 'value');
	return `(() => {${statements.join('\n')}${render ? `\nreturn <>${render}</>;` : '\nreturn null;'}})()`;
}

type ConstructNode = JSXIfExpression | JSXForExpression | JSXTryExpression | JSXSwitchExpression;

function emitConstructExpression(node: ConstructNode, source: string): string {
	switch (node.type) {
		case 'JSXIfExpression':
			return `(() => {\n${emitIfChain(node, source, emitKeywordAt(node.start, '@if', 'if', source))}\n})()`;
		case 'JSXForExpression':
			return emitForExpression(node, source);
		case 'JSXTryExpression':
			return emitTryExpression(node, source);
		case 'JSXSwitchExpression':
			return emitSwitchExpression(node, source);
	}
}

function emitIfChain(node: JSXIfExpression | IfStatement, source: string, keyword: string): string {
	const output = `${keyword} (${emitValue(node.test, source)}) ${emitConditionalReturningArm(node.consequent, source)}`;
	const alternate = node.alternate && tsrxNode(node.alternate);
	if (!alternate) return `${output}\nreturn null;`;

	const elseOffset = findKeywordBefore('@else', alternate.start, node.consequent, source);
	const elseKeyword = emitKeywordAt(elseOffset, '@else', 'else', source);
	const rest =
		alternate.type === 'IfStatement' || alternate.type === 'JSXIfExpression'
			? emitIfChain(alternate, source, emitKeywordAt(alternate.start, 'if', 'if', source))
			: emitConditionalReturningArm(alternate, source);
	return `${output}\n${elseKeyword} ${rest}`;
}

function emitForExpression(node: JSXForExpression, source: string): string {
	const { index, key } = node;
	const body = emitArmParts(node.body, source);
	const left =
		node.left.type === 'VariableDeclaration'
			? emitValue(node.left, source)
			: `const ${emitValue(node.left, source)}`;
	const setup = index ? '\nlet __index = 0;' : '';
	const keyCheck = key ? `\nvoid (${emitValue(key, source)});` : '';
	const increment = index ? '\n__index += 1;' : '';
	let empty = '';
	if (node.empty) {
		const emptyKeywordOffset = findKeywordBefore('@empty', node.empty.start, node.body, source);
		const emptyKeyword = emitKeywordAt(emptyKeywordOffset, '@empty', 'if', source);
		const emptyArm = emitArmParts(node.empty, source);
		if (emptyArm.statements.length === 0) {
			empty = `\n${emptyKeyword} (__rows.length === 0) __rows.push(<>${emptyArm.render}</>);`;
		} else {
			empty = `\n${emptyKeyword} (__rows.length === 0) {\n${emptyArm.statements.join('\n')}\n__rows.push(<>${emptyArm.render}</>);\n}`;
		}
	}
	return `(() => {\nconst __rows: Array<Markless.Element> = [];${setup}\n${emitKeywordAt(node.start, '@for', 'for', source)} (${left} of ${emitValue(node.right, source)}) {${index ? `\n__rows.push(((${emitValue(index, source)}: number) => {${keyCheck}\n${body.statements.join('\n')}\nreturn <>${body.render}</>;\n})(__index));` : `${keyCheck}\n${body.statements.join('\n')}\n__rows.push(<>${body.render}</>);`}${increment}\n}${empty}\nreturn __rows;\n})()`;
}

function emitTryExpression(node: JSXTryExpression, source: string): string {
	const { handler, pending } = node;
	const tryBlock = `${emitKeywordAt(node.start, '@try', 'try', source)} {\n${emitReturningArm(node.block.body, source)}\n}`;
	let catchBlock: string;
	if (handler) {
		const catchKeyword = emitKeywordAt(handler.start, '@catch', 'catch', source);
		// Parameters, not consts, so an unused one follows noUnusedParameters and its `_` exemption.
		const parameters: string[] = [];
		const values: string[] = [];
		if (handler.param) {
			parameters.push(`${emitValue(handler.param, source)}: any`);
			values.push('__caught');
		}
		if (handler.resetParam) {
			parameters.push(`${emitValue(handler.resetParam, source)}: () => void`);
			values.push('() => {}');
		}
		const arm = emitArmParts(handler.body, source);
		catchBlock = `${catchKeyword} (__caught) {\nreturn ((${parameters.join(', ')}) => {\n${arm.statements.join('\n')}\nreturn <>${arm.render}</>;\n})(${values.join(', ')});\n}`;
	} else {
		catchBlock = 'catch (__caught) {\nreturn null;\n}';
	}
	const tryAndCatch = `${tryBlock} ${catchBlock}`;
	if (!pending) return `(() => {\n${tryAndCatch}\n})()`;

	const pendingKeywordOffset = findKeywordBefore('@pending', pending.start, node.block, source);
	const pendingKeyword = emitKeywordAt(pendingKeywordOffset, '@pending', 'if', source);
	return `((__pending: boolean) => {\n${pendingKeyword} (__pending) ${emitConditionalReturningArm(pending, source)}\n${tryAndCatch}\n})(false as boolean)`;
}

function emitSwitchExpression(node: JSXSwitchExpression, source: string): string {
	const cases = node.cases.map(({ start, test, consequent }) => {
		const label = test
			? `${emitKeywordAt(start, '@case', 'case', source)} ${emitValue(test, source)}`
			: emitKeywordAt(start, '@default', 'default', source);
		return `${label}: ${emitReturningArm(consequent, source)}`;
	});
	return `(() => {\n${emitKeywordAt(node.start, '@switch', 'switch', source)} (${emitValue(node.discriminant, source)}) {\n${cases.join('\n')}\n}\nreturn null;\n})()`;
}

function emitReturningArm(items: ReadonlyArray<Node>, source: string): string {
	const arm = emitArmItems(items, source);
	return `${arm.statements.join('\n')}${arm.statements.length ? '\n' : ''}return <>${arm.render}</>;`;
}

function emitConditionalReturningArm(block: Node, source: string): string {
	const arm = emitArmParts(block, source);
	if (arm.statements.length === 0) return `return <>${arm.render}</>;`;
	return `{\n${arm.statements.join('\n')}\nreturn <>${arm.render}</>;\n}`;
}

type ArmParts = { readonly statements: string[]; readonly render: string };

const emitArmParts = (block: Node, source: string): ArmParts =>
	emitArmItems(block.type === 'BlockStatement' ? block.body : [], source);

function emitArmItems(items: ReadonlyArray<Node>, source: string): ArmParts {
	const statements: string[] = [];
	const rendered: string[] = [];
	for (const item of items) {
		if (isTemplateSyntaxNode(item) || item.type === 'JSXExpressionContainer')
			rendered.push(emitTemplateNode(item, source));
		else statements.push(emitPlainStatement(item, source));
	}
	return { statements, render: rendered.filter(Boolean).join('\n') };
}

const emitValue = (node: Node, source: string): string =>
	emitAroundTemplates(node, source, 'value') ??
	sourceSliceRange(node, source, node.start, node.end, 'value');

function emitKeywordAt(
	offset: number | undefined,
	sourceKeyword: string,
	generatedKeyword: string,
	source: string,
): string {
	return offset !== undefined && source.startsWith(sourceKeyword, offset)
		? markSourceReplacement(offset, sourceKeyword.length, generatedKeyword, 'structure')
		: generatedKeyword;
}

function findKeywordBefore(
	keyword: string,
	before: number,
	after: Node,
	source: string,
): number | undefined {
	const offset = source.lastIndexOf(keyword, before);
	return offset >= after.end ? offset : undefined;
}

function emitTemplateChildren(children: ReadonlyArray<Node>, source: string): string {
	return children
		.map((child) => emitTemplateNode(child, source))
		.filter(Boolean)
		.join('\n');
}

function emitTemplateExpression(node: TemplateNode, source: string): string {
	switch (node.type) {
		case 'JSXCodeBlock':
			return emitChildCodeBlockExpression(node, source);
		case 'JSXElement':
			return emitElement(node, source);
		case 'JSXFragment':
			return emitFragment(node, source);
		case 'JSXStyleElement':
			return 'null';
		default:
			return emitConstructExpression(node, source);
	}
}

function collectCssMappings(ast: Program): TsrxCodeMapping[] {
	const mappings: TsrxCodeMapping[] = [];
	walk(ast, {
		JSXStyleElement(node) {
			// An interpolated body is an expression, not CSS text for the CSS service.
			const css = rawElementText(node);
			if (css === null) return;
			mappings.push({
				...createMapping((node.children[0] ?? node).start, css.length, 0, css.length),
				data: {
					...fullMappingData,
					customData: {
						content: css,
					},
				},
			});
		},
	});
	return mappings;
}

function addImportInsertionMappings(
	program: Program,
	source: string,
	mappings: TsrxCodeMapping[],
): void {
	if (source.length === 0) return;
	mappings.push(createMapping(0, 1, 0, 1, gapMappingData));
	for (const span of program.body) {
		if (span.type !== 'ImportDeclaration') continue;
		const authoredMapping = mappings.find((mapping) => {
			const mappingStart = mapping.sourceOffsets[0];
			return span.start <= mappingStart && mappingStart < span.end;
		});
		if (!authoredMapping) continue;
		const offsetDelta = authoredMapping.generatedOffsets[0] - authoredMapping.sourceOffsets[0];
		mappings.push(
			createMapping(span.end - 1, 1, span.end - 1 + offsetDelta, 1, gapMappingData),
		);
	}
}

function finalizeSourceMapMarkers(codeWithMarkers: string): {
	readonly code: string;
	readonly mappings: TsrxCodeMapping[];
} {
	let code = '';
	const mappings: TsrxCodeMapping[] = [];
	for (let index = 0; index < codeWithMarkers.length;) {
		if (!codeWithMarkers.startsWith(mapStart, index)) {
			code += codeWithMarkers[index++];
			continue;
		}

		const headerEnd = codeWithMarkers.indexOf(mapSeparator, index + mapStart.length);
		const contentEnd = headerEnd === -1 ? -1 : codeWithMarkers.indexOf(mapEnd, headerEnd + 1);
		if (headerEnd === -1 || contentEnd === -1) {
			code += codeWithMarkers[index++];
			continue;
		}

		const [
			sourceOffsetText,
			sourceLengthText,
			profileText,
			markerKind,
			backText,
			generatedLengthText,
		] = codeWithMarkers.slice(index + mapStart.length, headerEnd).split(':');
		const text = codeWithMarkers.slice(headerEnd + mapSeparator.length, contentEnd);
		const sourceOffset = Number(sourceOffsetText);
		const sourceLength = Number(sourceLengthText);
		const profile = profileText as MappingProfile;
		const generatedOffset =
			markerKind === 'overlay' ? code.length - Number(backText) : code.length;
		code += text;

		if (Number.isFinite(sourceOffset) && Number.isFinite(sourceLength) && sourceLength > 0) {
			mappings.push(
				createMapping(
					sourceOffset,
					sourceLength,
					generatedOffset,
					markerKind === 'overlay' ? Number(generatedLengthText) : text.length,
					mappingProfiles[profile] ?? fullMappingData,
				),
			);
		}
		index = contentEnd + mapEnd.length;
	}
	return { code, mappings: dedupeMappings(mappings) };
}

function trimmedSourceSpan(node: Node, source: string): SourceTextSpan | undefined {
	if (isTemplateSyntaxNode(node)) return undefined;
	let { start, end } = node;
	while (start < end && /\s/.test(source[start])) start += 1;
	while (end > start && /\s/.test(source[end - 1])) end -= 1;
	const text = source.slice(start, end);
	if (!text || text.startsWith('@')) return undefined;
	return { sourceOffset: start, text };
}

function collectPlainStatementTemplateReplacements(
	node: Node,
	source: string,
	replacements: Array<{ readonly start: number; readonly end: number; readonly text: string }>,
): void {
	if (node.type === 'ArrowFunctionExpression') {
		const body = codeBlockOf(node);
		const props = body && destructuredProps(node);
		if (props) {
			const { start, end } = props.param;
			replacements.push(
				{ start, end, text: emitPropsParameter(props, source) },
				{
					start: body.start,
					end: body.end,
					text: `(${emitPropsPattern(props, source)} => ${emitChildCodeBlockExpression(body, source)})(props)`,
				},
			);
			return;
		}
	}
	if (isTemplateNode(node)) {
		replacements.push({
			start: node.start,
			end: node.end,
			text: emitTemplateExpression(node, source),
		});
		return;
	}
	for (const child of writtenChildren(node)) {
		collectPlainStatementTemplateReplacements(child, source, replacements);
	}
}

function createMapping(
	sourceOffset: number,
	sourceLength: number,
	generatedOffset: number,
	generatedLength: number,
	data: MarklessMappingData = fullMappingData,
): TsrxCodeMapping {
	return {
		sourceOffsets: [sourceOffset],
		generatedOffsets: [generatedOffset],
		lengths: [sourceLength],
		generatedLengths: [generatedLength],
		data,
	};
}

function markSourceText(
	sourceOffset: number,
	text: string,
	profile: MappingProfile = 'full',
): string {
	return `${mapStart}${sourceOffset}:${text.length}:${profile}:text${mapSeparator}${text}${mapEnd}`;
}

function markSourceReplacement(
	sourceOffset: number,
	sourceLength: number,
	text: string,
	profile: MappingProfile,
): string {
	return `${mapStart}${sourceOffset}:${sourceLength}:${profile}:text${mapSeparator}${text}${mapEnd}`;
}

function markOverlay(
	sourceOffset: number,
	sourceLength: number,
	generatedBack: number,
	generatedLength: number,
	profile: MappingProfile,
): string {
	return `${mapStart}${sourceOffset}:${sourceLength}:${profile}:overlay:${generatedBack}:${generatedLength}${mapSeparator}${mapEnd}`;
}

function markNodeText({ start, end }: Node, source: string, profile: MappingProfile): string {
	return markSourceText(start, source.slice(start, end), profile);
}

function markSourceSpans(
	source: string,
	start: number,
	end: number,
	spans: readonly SourceTextSpan[],
	profile: MappingProfile = 'full',
): string {
	const ordered = [...spans].sort((left, right) => left.sourceOffset - right.sourceOffset);
	let output = '';
	let cursor = start;
	for (const span of ordered) {
		const spanEnd = span.sourceOffset + span.text.length;
		if (span.sourceOffset < cursor || spanEnd > end) continue;
		output += source.slice(cursor, span.sourceOffset);
		output += markSourceText(span.sourceOffset, span.text, profile);
		cursor = spanEnd;
	}
	return `${output}${source.slice(cursor, end)}`;
}

function dedupeMappings(mappings: TsrxCodeMapping[]): TsrxCodeMapping[] {
	const seen = new Set<string>();
	return mappings.filter((mapping) => {
		const key = `${mapping.sourceOffsets[0]}:${mapping.lengths[0]}:${mapping.generatedOffsets[0]}:${mapping.generatedLengths[0]}`;
		if (seen.has(key)) return false;
		seen.add(key);
		return true;
	});
}

/** Every node a node holds, with the names and tags `childNodes` leaves out. */
const writtenChildren = (node: Node): Node[] =>
	Object.entries(node).flatMap(([key, value]) =>
		key === 'parent' ? [] : [value].flat().filter(isNode),
	);

/** What a template renders. */
type TemplateNode = NonNullable<JSXCodeBlock['render']>;

function isTemplateNode(node: Node): node is TemplateNode {
	return is.oneOf(node, [
		'JSXElement',
		'JSXFragment',
		'JSXStyleElement',
		'JSXCodeBlock',
		'JSXIfExpression',
		'JSXForExpression',
		'JSXSwitchExpression',
		'JSXTryExpression',
	] as const);
}

const isTemplateSyntaxNode = (node: Node): boolean =>
	isTemplateNode(node) || node.type === 'JSXText';

function sourceSlice(node: Node, source: string): string {
	const span = trimmedSourceSpan(node, source);
	if (!span) return '';
	const start = span.sourceOffset;
	const end = start + span.text.length;
	return sourceSliceRange(node, source, start, end);
}

function sourceSliceRange(
	node: Node,
	source: string,
	start: number,
	end: number,
	profile: MappingProfile = 'full',
): string {
	if (end <= start) return '';
	const spans = collectSourceMappingSpans(node, source, start, end);
	return markSourceSpans(source, start, end, spans, profile);
}

function collectSourceMappingSpans(
	node: Node,
	source: string,
	start: number,
	end: number,
): SourceTextSpan[] {
	const span = trimmedSourceSpan(node, source);
	if (span && shouldMapWholeSourceNode(node)) {
		return span.sourceOffset >= start && span.sourceOffset + span.text.length <= end
			? [span]
			: [];
	}

	const spans: SourceTextSpan[] = [];
	for (const child of writtenChildren(node)) {
		const childSpan = trimmedSourceSpan(child, source);
		if (!childSpan) continue;
		const childEnd = childSpan.sourceOffset + childSpan.text.length;
		if (childEnd <= start || childSpan.sourceOffset >= end) continue;
		spans.push(...collectSourceMappingSpans(child, source, start, end));
	}
	if (span && isTagNode(node))
		spans.push(...tagPunctuationSpans(span, spans, source, start, end));
	return spans;
}

// A tag's `<`, `</`, `>` and `/>` map too, so the editor can find the tag the author just typed.
function isTagNode(node: Node): boolean {
	return (
		node.type === 'JSXOpeningElement' ||
		node.type === 'JSXClosingElement' ||
		node.type === 'JSXOpeningFragment' ||
		node.type === 'JSXClosingFragment'
	);
}

function tagPunctuationSpans(
	tag: SourceTextSpan,
	inner: readonly SourceTextSpan[],
	source: string,
	start: number,
	end: number,
): SourceTextSpan[] {
	const gaps: SourceTextSpan[] = [];
	let cursor = Math.max(tag.sourceOffset, start);
	const tagEnd = Math.min(tag.sourceOffset + tag.text.length, end);
	for (const span of [...inner].sort((left, right) => left.sourceOffset - right.sourceOffset)) {
		if (span.sourceOffset > cursor) {
			gaps.push({
				sourceOffset: cursor,
				text: source.slice(cursor, Math.min(span.sourceOffset, tagEnd)),
			});
		}
		cursor = Math.max(cursor, span.sourceOffset + span.text.length);
	}
	if (tagEnd > cursor) gaps.push({ sourceOffset: cursor, text: source.slice(cursor, tagEnd) });
	return gaps.filter((gap) => gap.text.length > 0).flatMap(tagBracketSpans);
}

// The editor looks a typed tag's `<` and `>` up as mappings of their own, so a `<>` maps as two.
function tagBracketSpans(gap: SourceTextSpan): SourceTextSpan[] {
	if (gap.text !== '<>') return [gap];
	return [
		{ sourceOffset: gap.sourceOffset, text: '<' },
		{ sourceOffset: gap.sourceOffset + 1, text: '>' },
	];
}

function shouldMapWholeSourceNode(node: Node): boolean {
	switch (node.type) {
		case 'Identifier':
		case 'JSXIdentifier':
		case 'Literal':
		case 'ThisExpression':
		case 'Super':
		case 'MetaProperty':
		case 'MemberExpression':
		case 'JSXMemberExpression':
		case 'CallExpression':
		case 'NewExpression':
		case 'UpdateExpression':
		case 'AssignmentExpression':
		case 'ConditionalExpression':
		case 'BinaryExpression':
		case 'LogicalExpression':
		case 'UnaryExpression':
		case 'AwaitExpression':
		case 'ChainExpression':
		case 'TemplateLiteral':
		case 'TaggedTemplateExpression':
		case 'ObjectExpression':
		case 'ArrayExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'TSInstantiationExpression':
			return true;
		default:
			return false;
	}
}

export { globalEventAttribute } from './ast/events.ts';
