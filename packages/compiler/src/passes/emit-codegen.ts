// The one module that turns an AST back into emitted source, and the one owner of the parse and print options: the printer ignores an unknown option silently.
import { core, print } from '@markless/yuku';
import {
	b,
	parse as parseWithCore,
	walk,
	type Argument,
	type ArrayExpression,
	type ArrowFunctionExpression,
	type AwaitExpression,
	type BinaryExpression,
	type BinaryOperator,
	type BlockStatement,
	type CallExpression,
	type ChainExpression,
	type ConditionalExpression,
	type Declaration,
	type Directive,
	type ExportNamedDeclaration,
	type Expression,
	type ExpressionStatement,
	type ForStatement,
	type ForStatementInit,
	type FunctionDeclaration,
	type Identifier,
	type IfStatement,
	type ImportDeclaration,
	type Literal,
	type LogicalExpression,
	type LogicalOperator,
	type MemberExpression,
	type NewExpression,
	type Node,
	type NodeType,
	type ObjectExpression,
	type ObjectProperty,
	type ObjectPropertyKind,
	type PrintOptions,
	type Program,
	type ProgramStatement,
	type ReturnStatement,
	type SourceFile,
	type SpreadElement,
	type Statement,
	type StringLiteral,
	type UnaryExpression,
	type UnaryOperator,
	type UpdateExpression,
	type UpdateOperator,
	type VariableDeclaration,
	type VariableDeclarationKind,
} from '@markless/yuku/yuku';
import type { CompoundAssignmentOperator } from '../artifacts.ts';
import type { CompilerDiagnostic } from '../diagnostics.ts';
import { parseModule, type MarklessCompileError } from '../js-ast.ts';
import { createSourceMemo } from './semantic-graph/shared-ast.ts';
import { eraseTypes, type TypeEraseDiagnostic } from './type-erase.ts';

type SourceMap = NonNullable<ReturnType<typeof print>['map']>;

export type JavaScriptPrintResult = {
	readonly code: string;
	readonly map: SourceMap | null;
	/** The erasure's refusals, then the printer's own. */
	readonly diagnostics: readonly TypeEraseDiagnostic[];
};

/** Prints a tree as JavaScript: a copy with its types erased goes to the printer, and the tree is not modified. */
export function printJavaScript(
	node: Node,
	options: Omit<PrintOptions, 'core' | 'sourceMap'>,
): JavaScriptPrintResult {
	const erased = eraseTypes(node);
	const result = print(erased.node, options);
	return { code: result.code, map: null, diagnostics: [...erased.diagnostics, ...result.diagnostics] };
}

// The printer maps a tree back through the file it prints, so a module's source map comes from a file holding the authored source.
const sourceFiles = createSourceMemo<SourceFile>(16);

function printJavaScriptFile(
	node: Program,
	source: string,
	sourceFileName: string,
	options: PrintOptions,
): JavaScriptPrintResult {
	const erased = eraseTypes(node);
	const file = sourceFiles(sourceFileName, source, () =>
		parseWithCore(source, { path: sourceFileName, lang: 'tsx', core }),
	);
	const program: Partial<Program> = file.program;
	for (const key of Object.keys(program) as (keyof Program)[]) delete program[key];
	Object.assign(program, erased.node);
	const result = print(file, options);
	return { code: result.code, map: result.map, diagnostics: [...erased.diagnostics, ...result.diagnostics] };
}

/** Where an emission failure happened: emission spans several passes, so the site names its own. */
export type EmissionSite = {
	readonly phase: CompilerDiagnostic['phase'];
	readonly passId: string;
	/** The authored file the emitted module was derived from. */
	readonly sourceFileName: string;
	readonly symbolId?: string;
};

export const EMISSION_TSRX_NODE_CODE = 'MARKLESS_EMIT_TSRX_NODE_UNSUPPORTED';
export const EMISSION_CODEGEN_FAILED_CODE = 'MARKLESS_EMIT_CODEGEN_FAILED';
export const EMISSION_SOURCE_MAP_MISSING_CODE = 'MARKLESS_EMIT_SOURCE_MAP_MISSING';
export const EMISSION_NONDETERMINISTIC_CODE = 'MARKLESS_EMIT_NONDETERMINISTIC';

/** An emission failure that carries the diagnostic the caller should report. */
export class EmissionDiagnosticError extends Error {
	readonly diagnostic: CompilerDiagnostic;

	constructor(diagnostic: CompilerDiagnostic) {
		super(diagnostic.message);
		this.name = 'EmissionDiagnosticError';
		this.diagnostic = diagnostic;
	}
}

/** Parse options for source on its way to the printer. A comment survives only when `attachComments` here and `comments` in the print options are both set. */
export const EMISSION_PARSE_OPTIONS = Object.freeze({
	preserveParens: false,
	attachComments: true,
} as const);

/** Print options for every emitted module. `quotes: 'preserve'` keeps an authored literal's quote; a built literal has no `raw` and prints double-quoted. */
export const EMISSION_PRINT_OPTIONS = Object.freeze({
	format: 'pretty',
	indent: 2,
	quotes: 'preserve',
	comments: 'all',
	minify: false,
} as const) satisfies PrintOptions;

/** The node types only TSUI has, and namespaces. Plain JSX is not here: the printer prints it without error. */
export const TSRX_ONLY_NODE_TYPES: ReadonlySet<NodeType> = new Set<NodeType>([
	'JSXCodeBlock',
	'JSXStyleElement',
	'JSXIfExpression',
	'JSXForExpression',
	'JSXSwitchExpression',
	'JSXTryExpression',
	'TSModuleDeclaration',
	'TSModuleBlock',
]);

/** The first TSUI-only node type in the tree, or `null` when there is none. */
export function findTsrxOnlyNodeType(root: Node): NodeType | null {
	let found: NodeType | null = null;
	walk(root, {
		enter(node, path) {
			if (!TSRX_ONLY_NODE_TYPES.has(node.type)) return;
			found = node.type;
			path.stop();
		},
	});
	return found;
}

/** The printer writes a TSUI node back out as TSUI, so without this it would land in an emitted `.js` module. */
export function assertTsrxFreeForEmission(root: Node, site: EmissionSite): void {
	const nodeType = findTsrxOnlyNodeType(root);
	if (!nodeType) return;

	throw new EmissionDiagnosticError(
		emissionDiagnostic(EMISSION_TSRX_NODE_CODE, site, {
			title: 'This symbol still contains TSUI syntax at emission',
			message: `Cannot emit${symbolLabel(site)} because the tree reaching the printer contains a TSUI-only node (${nodeType}).`,
			why: 'Emission prints JavaScript modules, and TSUI syntax must be lowered by extraction before emission; without this check the printer writes the TSUI syntax back out and the emitted module fails when it loads instead of the compile reporting it.',
			suggestions: [
				{
					message:
						'Check the extraction that produced this tree: a TSUI template node reached emission instead of being lowered to render data.',
				},
			],
		}),
	);
}

export type EmittedModule = {
	readonly code: string;
	/** Non-null by construction: an absent map is a failure. */
	readonly map: SourceMap;
};

export type EmissionPrintInput = {
	/** The tree to print. */
	readonly program: Program;
	/** The authored source the tree came from; the source map is printed through a file holding it. */
	readonly source: string;
	/** The name of the emitted module, embedded as the map's `file`. */
	readonly outputFileName: string;
	readonly site: EmissionSite;
};

/**
 * Print an emitted module: assert TSUI-free, print with the owned options, and
 * require a non-null source map.
 */
export function printEmittedModule(input: EmissionPrintInput): EmittedModule {
	assertTsrxFreeForEmission(input.program, input.site);

	const options: PrintOptions = {
		...EMISSION_PRINT_OPTIONS,
		sourceMap: { file: input.outputFileName, sourcesContent: true },
	};

	let result;
	try {
		result = printJavaScriptFile(input.program, input.source, input.site.sourceFileName, options);
	} catch (error) {
		throw new EmissionDiagnosticError(
			emissionDiagnostic(EMISSION_CODEGEN_FAILED_CODE, input.site, {
				title: 'The emitted module could not be printed',
				message: `Cannot emit${symbolLabel(input.site)} because the printer rejected the tree: ${error instanceof Error ? error.message : String(error)}`,
				why: 'The printer only accepts node shapes it knows. A rejected tree means emission built a node the printer cannot render, which would otherwise abort the compile with no diagnostic.',
				suggestions: [
					{
						message:
							'Compare the node this emitter builds against the shapes the emission foundation tests cover.',
					},
				],
			}),
		);
	}

	if (result.diagnostics.length > 0) {
		throw new EmissionDiagnosticError(
			emissionDiagnostic(EMISSION_CODEGEN_FAILED_CODE, input.site, {
				title: 'The emitted module could not be printed cleanly',
				message: `Cannot emit${symbolLabel(input.site)} because the printer reported ${result.diagnostics.length} problem(s): ${result.diagnostics.map((diagnostic) => diagnostic.message).join('; ')}`,
				why: 'The printer reports constructs it elided rather than rendered. Emitting the result anyway would ship a module missing the elided code.',
				suggestions: [
					{
						message:
							'Check the reported construct: emission built a node with no JavaScript equivalent under the current print options.',
					},
				],
			}),
		);
	}

	if (!result.map) {
		throw new EmissionDiagnosticError(
			emissionDiagnostic(EMISSION_SOURCE_MAP_MISSING_CODE, input.site, {
				title: 'The emitted module carries no source map',
				message: `Cannot emit${symbolLabel(input.site)} because the printer returned a null source map.`,
				why: 'Every extracted symbol module carries a source map from day one. The printer returns a null map when the source text is missing, so a null map means the print site did not thread the authored source through.',
				suggestions: [{ message: 'Pass the authored source text to printEmittedModule.' }],
			}),
		);
	}

	return { code: result.code, map: result.map };
}

const EXPRESSION_WRAPPER_NAME = 'marklessEmittedExpression';
const EXPRESSION_WRAPPER_PREFIX = `const ${EXPRESSION_WRAPPER_NAME} = `;

/** Print a single expression, as an initializer: at statement start the printer would parenthesize a string, an object and a function. */
export function printEmissionExpression(node: Expression): string {
	const result = printJavaScript(
		moduleProgramNode([constDeclarationNode(EXPRESSION_WRAPPER_NAME, node)]),
		EMISSION_PRINT_OPTIONS,
	);
	if (result.diagnostics.length > 0) {
		throw new Error(
			`emission: printing an expression reported ${result.diagnostics.length} problem(s): ${result.diagnostics.map((diagnostic) => diagnostic.message).join('; ')}`,
		);
	}
	if (!result.code.startsWith(EXPRESSION_WRAPPER_PREFIX) || !result.code.endsWith(';')) {
		throw new Error(`emission: unexpected expression wrapper output: ${result.code}`);
	}
	return result.code.slice(EXPRESSION_WRAPPER_PREFIX.length, -1);
}

/** Parse source that is destined for the printer. An emitter names the authored `.tsui` file while its text is plain TypeScript, so it passes `lang`. */
export function parseEmissionSource(
	source: string,
	filename: string,
	lang?: 'js' | 'ts' | 'tsx',
): { readonly program: Program; readonly errors: ReadonlyArray<MarklessCompileError> } {
	const errors: MarklessCompileError[] = [];
	const program = parseModule(source, filename, {
		...EMISSION_PARSE_OPTIONS,
		...(lang ? { lang } : {}),
		errors,
	});
	return { program, errors };
}

/**
 * Print the tree twice and require identical bytes, then reparse the emitted
 * source, reprint it and require a fixpoint.
 *
 * Returns the emitted module, so a caller can assert on it afterwards.
 */
export function assertDeterministicEmission(input: EmissionPrintInput): EmittedModule {
	const first = printEmittedModule(input);
	const second = printEmittedModule(input);

	if (first.code !== second.code) {
		throw new EmissionDiagnosticError(
			nondeterminismDiagnostic(
				input.site,
				'printing the same tree twice produced different code',
			),
		);
	}
	if (first.map.mappings !== second.map.mappings) {
		throw new EmissionDiagnosticError(
			nondeterminismDiagnostic(
				input.site,
				'printing the same tree twice produced different source-map mappings',
			),
		);
	}

	const reparsed = parseModule(first.code, input.outputFileName, {
		...EMISSION_PARSE_OPTIONS,
		lang: 'ts',
		errors: [],
	});
	const reprinted = printEmittedModule({
		...input,
		program: reparsed,
		source: first.code,
	});

	if (reprinted.code !== first.code) {
		throw new EmissionDiagnosticError(
			nondeterminismDiagnostic(
				input.site,
				'reparsing and reprinting the emitted source was not a fixpoint',
			),
		);
	}

	return first;
}

export function identifierNode(name: string): Identifier {
	return b.Identifier({ name });
}

/** A literal with no `raw`, so the printer's `quotes` option governs it. */
export function literalNode(value: string): StringLiteral;
export function literalNode(value: string | number | boolean | null): Literal;
export function literalNode(value: string | number | boolean | null): Literal {
	return b.Literal({ value } as StringLiteral);
}

export function stringArrayNode(values: ReadonlyArray<string>): ArrayExpression {
	return arrayNode(values.map((value) => literalNode(value)));
}

export function arrayNode(elements: ReadonlyArray<Argument | null>): ArrayExpression {
	return b.ArrayExpression({ elements: [...elements] });
}

/** `a.b.c` from `'a.b.c'`. */
export function memberChainNode(dottedName: string): Identifier | MemberExpression {
	const [head, ...rest] = dottedName.split('.');
	if (!head) throw new Error(`emission: memberChainNode requires a name, got ${dottedName}`);
	return rest.reduce<Identifier | MemberExpression>(memberNode, identifierNode(head));
}

/** `<object>.<property>`. */
export function memberNode(object: Expression, property: string): MemberExpression {
	return b.MemberExpression({ object, property: identifierNode(property), computed: false });
}

/** `<object>[<property>]`. */
export function computedMemberNode(object: Expression, property: Expression): MemberExpression {
	return b.MemberExpression({ object, property, computed: true });
}

/** `<object>?.<property>`. */
export function optionalMemberNode(object: Expression, property: string): ChainExpression {
	return b.ChainExpression({
		expression: { ...memberNode(object, property), optional: true },
	});
}

/** `<object>?.[<property>]`. */
export function optionalComputedMemberNode(
	object: Expression,
	property: Expression,
): ChainExpression {
	return b.ChainExpression({
		expression: { ...computedMemberNode(object, property), optional: true },
	});
}

/** `new <callee>(<args>)`. */
export function newNode(
	callee: Expression,
	callArguments: ReadonlyArray<Argument>,
): NewExpression {
	return b.NewExpression({ callee, arguments: [...callArguments] });
}

export function callNode(
	callee: Expression,
	callArguments: ReadonlyArray<Argument>,
): CallExpression {
	return b.CallExpression({ callee, arguments: [...callArguments] });
}

/** `...<argument>`, in a call-argument or array-element position. */
export function spreadNode(argument: Expression): SpreadElement {
	return b.SpreadElement({ argument });
}

/** `<left> <operator> <right>` for the short-circuiting operators. */
export function logicalNode(
	operator: LogicalOperator,
	left: Expression,
	right: Expression,
): LogicalExpression {
	return b.LogicalExpression({ operator, left, right });
}

/** `<left> <operator> <right>`; the printer derives the parentheses from precedence. */
export function binaryNode(
	operator: BinaryOperator,
	left: Expression,
	right: Expression,
): BinaryExpression {
	return b.BinaryExpression({ operator, left, right });
}

/** The operator each compound assignment applies. */
const COMPOUND_OPERATORS: Readonly<
	Record<CompoundAssignmentOperator, BinaryOperator | LogicalOperator>
> = {
	'**=': '**',
	'&&=': '&&',
	'||=': '||',
	'??=': '??',
	'+=': '+',
	'-=': '-',
	'*=': '*',
	'/=': '/',
	'%=': '%',
	'&=': '&',
	'|=': '|',
	'^=': '^',
	'<<=': '<<',
	'>>=': '>>',
	'>>>=': '>>>',
};

/** `<current> + <value>` for `+=`: what a compound assignment comes to. */
export function compoundValueNode(
	assignment: CompoundAssignmentOperator,
	current: Expression,
	value: Expression,
): LogicalExpression | BinaryExpression {
	const operator = COMPOUND_OPERATORS[assignment];
	return operator === '&&' || operator === '||' || operator === '??'
		? logicalNode(operator, current, value)
		: binaryNode(operator, current, value);
}

export function unaryNode(operator: UnaryOperator, argument: Expression): UnaryExpression {
	return b.UnaryExpression({ operator, prefix: true, argument });
}

/** `<test> ? <consequent> : <alternate>`. */
export function conditionalNode(
	test: Expression,
	consequent: Expression,
	alternate: Expression,
): ConditionalExpression {
	return b.ConditionalExpression({ test, consequent, alternate });
}

/** `(<params>) => <expression>`. */
export function arrowFunctionNode(
	parameterNames: ReadonlyArray<string>,
	body: Expression,
): ArrowFunctionExpression {
	return b.ArrowFunctionExpression({
		expression: true,
		params: parameterNames.map(identifierNode),
		body,
	});
}

/** A node with a block comment on its own line; `value` is the text between the delimiters. */
export function withBlockComment<Commented extends Node>(
	node: Commented,
	position: 'before' | 'after',
	value: string,
): Commented {
	return {
		...node,
		comments: [{ type: 'Block', position, sameLine: false, value, start: 0, end: 0 }],
	};
}

/** A property written with this key node. */
export function objectPropertyNode(
	key: Expression,
	value: Expression,
	form: { readonly computed?: boolean; readonly method?: boolean; readonly shorthand?: boolean } = {},
): ObjectProperty {
	return b.Property({ kind: 'init', key, value, ...form } as ObjectProperty) as ObjectProperty;
}

/** `key: <value>`, for a key that is a valid name. */
export function propertyNode(key: string, value: Expression): ObjectProperty {
	return objectPropertyNode(identifierNode(key), value);
}

/** `"key": <value>`. */
export function stringKeyPropertyNode(key: string, value: Expression): ObjectProperty {
	return objectPropertyNode(literalNode(key), value);
}

/** `{ read }` rather than `{ read: read }`. */
export function shorthandPropertyNode(name: string): ObjectProperty {
	return objectPropertyNode(identifierNode(name), identifierNode(name), { shorthand: true });
}

/** A method-shorthand property: `update(value) { ... }`. */
export function methodPropertyNode(
	key: string,
	parameterNames: ReadonlyArray<string>,
	body: ReadonlyArray<BodyStatement>,
): ObjectProperty {
	return objectPropertyNode(
		identifierNode(key),
		b.FunctionExpression({
			params: parameterNames.map(identifierNode),
			body: blockStatementNode(body),
		}),
		{ method: true },
	);
}

export function objectNode(properties: ReadonlyArray<ObjectPropertyKind>): ObjectExpression {
	return b.ObjectExpression({ properties: [...properties] });
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** What `JSON.stringify` would have written, as nodes. The round trip gives its coercions exactly: `undefined` properties dropped, `NaN` as `null`. */
export function jsonValueNode(value: unknown): Expression {
	const text = JSON.stringify(value);
	if (text === undefined) {
		throw new Error('emission: jsonValueNode requires a JSON-serializable value');
	}
	return jsonNode(JSON.parse(text) as JsonValue);
}

function jsonNode(value: JsonValue): Expression {
	if (value === null) return literalNode(null);
	if (Array.isArray(value)) return arrayNode(value.map((item) => jsonNode(item)));
	if (typeof value === 'object') {
		return objectNode(
			Object.entries(value).map(([key, child]) =>
				stringKeyPropertyNode(key, jsonNode(child)),
			),
		);
	}
	return literalNode(value);
}

export function returnStatementNode(argument: Expression | null): ReturnStatement {
	return b.ReturnStatement({ argument });
}

export function declarationNode(
	kind: VariableDeclarationKind,
	name: string,
	init: Expression,
): VariableDeclaration {
	return b.VariableDeclaration({
		kind,
		declarations: [b.VariableDeclarator({ id: identifierNode(name), init })],
	});
}

/** `const <name> = <init>;` */
export function constDeclarationNode(name: string, init: Expression): VariableDeclaration {
	return declarationNode('const', name, init);
}

/** `let <name> = <init>`, for a loop counter. */
export function letDeclarationNode(name: string, init: Expression): VariableDeclaration {
	return declarationNode('let', name, init);
}

/** `<argument>++` / `<argument>--`. */
export function postfixUpdateNode(operator: UpdateOperator, argument: Expression): UpdateExpression {
	return b.UpdateExpression({ operator, prefix: false, argument });
}

/** A statement of a function's body. */
export type BodyStatement = Statement | Directive;

/** `{ <body> }` — a statement block. */
export function blockStatementNode(body: ReadonlyArray<BodyStatement>): BlockStatement {
	return b.BlockStatement({ body: [...body] });
}

export function expressionStatementNode(expression: Expression): ExpressionStatement {
	return b.ExpressionStatement({ expression, directive: null }) as ExpressionStatement;
}

export function awaitNode(argument: Expression): AwaitExpression {
	return b.AwaitExpression({ argument });
}

/** `if (<test>) <consequent>` — no `else` arm. */
export function ifStatementNode(test: Expression, consequent: Statement): IfStatement {
	return b.IfStatement({ test, consequent });
}

/** `for (<init>; <test>; <update>) { <body> }`. */
export function forStatementNode(
	init: ForStatementInit,
	test: Expression,
	update: Expression,
	body: ReadonlyArray<Statement>,
): ForStatement {
	return b.ForStatement({ init, test, update, body: blockStatementNode(body) });
}

/** `function <name>(<params>) { <body> }`, as a declaration statement. */
export function functionDeclarationNode(
	name: string,
	parameterNames: ReadonlyArray<string>,
	body: ReadonlyArray<BodyStatement>,
	form: { readonly async?: boolean } = {},
): FunctionDeclaration {
	return b.FunctionDeclaration({
		...form,
		id: identifierNode(name),
		params: parameterNames.map(identifierNode),
		body: blockStatementNode(body),
	});
}

/** `export <declaration>`. */
export function exportNamedDeclarationNode(declaration: Declaration): ExportNamedDeclaration {
	return b.ExportNamedDeclaration({ declaration });
}

export type ModuleImportShape =
	| { readonly kind: 'default'; readonly localName: string; readonly source: string }
	| { readonly kind: 'namespace'; readonly localName: string; readonly source: string }
	| {
			readonly kind: 'named';
			readonly localName: string;
			readonly importedName?: string;
			readonly source: string;
	  };

/** `import x from "m"` / `import * as x from "m"` / `import { a as b } from "m"`. */
export function moduleImportNode(moduleImport: ModuleImportShape): ImportDeclaration {
	const local = identifierNode(moduleImport.localName);
	const specifier =
		moduleImport.kind === 'default'
			? b.ImportDefaultSpecifier({ local })
			: moduleImport.kind === 'namespace'
				? b.ImportNamespaceSpecifier({ local })
				: b.ImportSpecifier({
						imported: identifierNode(moduleImport.importedName ?? moduleImport.localName),
						local,
					});

	return b.ImportDeclaration({
		specifiers: [specifier],
		source: literalNode(moduleImport.source),
	});
}

/** A `Program` wrapper for a printed module. */
export function moduleProgramNode(body: ReadonlyArray<ProgramStatement>): Program {
	return b.Program({ sourceType: 'module', body: [...body] });
}

export type GraphReadCallInput = {
	/** `context.graph.read` at most sites, a bound local `read` inside computed derive modules. */
	readonly callee: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
};

/** `context.graph.read("id")` / `context.graph.read("id", ["a"])`. */
export function graphReadCall(input: GraphReadCallInput): CallExpression {
	return callNode(memberChainNode(input.callee), [
		literalNode(input.graphNodeId),
		...(input.path.length === 0 ? [] : [stringArrayNode(input.path)]),
	]);
}

type GraphTargetInput = {
	readonly callee?: string;
	/** Replaces `callee` with a computed receiver, such as a write-through facade. */
	readonly calleeNode?: Expression;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	/** Replaces `path` when the path is computed at dispatch. */
	readonly pathNode?: Expression;
};

function graphTargetCall(
	operation: 'write' | 'update' | 'delete' | 'call',
	input: GraphTargetInput,
	rest: ReadonlyArray<ObjectProperty>,
): CallExpression {
	return callNode(
		input.calleeNode ?? memberChainNode(input.callee ?? `context.graph.${operation}`),
		[
			objectNode([
				propertyNode('graphNodeId', literalNode(input.graphNodeId)),
				propertyNode('path', input.pathNode ?? stringArrayNode(input.path)),
				...rest,
			]),
		],
	);
}

export type GraphWriteCallInput = GraphTargetInput & { readonly value: Expression };

/** `context.graph.write({ graphNodeId, path, value })`. */
export function graphWriteCall(input: GraphWriteCallInput): CallExpression {
	return graphTargetCall('write', input, [propertyNode('value', input.value)]);
}

type GraphUpdater = {
	readonly returnValue: string;
	/** The updater parameter name; `symbol-modules.ts` uses `value`. */
	readonly parameterName?: string;
	/** The expression the updater returns. */
	readonly updateExpression: Expression;
};

function updaterProperties(input: GraphUpdater): ObjectProperty[] {
	return [
		propertyNode('returnValue', literalNode(input.returnValue)),
		methodPropertyNode(
			'update',
			[input.parameterName ?? 'value'],
			[returnStatementNode(input.updateExpression)],
		),
	];
}

export type GraphUpdateCallInput = GraphTargetInput & GraphUpdater;

/** `context.graph.update({ graphNodeId, path, returnValue, update(value) { ... } })`. */
export function graphUpdateCall(input: GraphUpdateCallInput): CallExpression {
	return graphTargetCall('update', input, updaterProperties(input));
}

export type GraphDeleteCallInput = GraphTargetInput;

/** `context.graph.delete({ graphNodeId, path })`. */
export function graphDeleteCall(input: GraphDeleteCallInput): CallExpression {
	return graphTargetCall('delete', input, []);
}

export type GraphMethodCallInput = GraphTargetInput & {
	readonly method: string;
	readonly args: ReadonlyArray<Argument>;
};

/** `context.graph.call({ graphNodeId, path, method, args: [...] })`. */
export function graphMethodCall(input: GraphMethodCallInput): CallExpression {
	return graphTargetCall('call', input, [
		propertyNode('method', literalNode(input.method)),
		propertyNode('args', arrayNode(input.args)),
	]);
}

export type ScalarWriteCallInput = {
	readonly callee?: string;
	readonly contextName?: string;
	readonly graphNodeId: string;
} & ({ readonly value: Expression; readonly returnValue?: undefined } | (GraphUpdater & { readonly value?: undefined }));

/** `marklessWriteScalar(context, { graphNodeId, value })`, or its updater form. */
export function graphScalarWriteCall(input: ScalarWriteCallInput): CallExpression {
	return callNode(memberChainNode(input.callee ?? 'marklessWriteScalar'), [
		identifierNode(input.contextName ?? 'context'),
		objectNode([
			propertyNode('graphNodeId', literalNode(input.graphNodeId)),
			...(input.value !== undefined
				? [propertyNode('value', input.value)]
				: updaterProperties(input)),
		]),
	]);
}

function symbolLabel(site: EmissionSite): string {
	return site.symbolId ? ` symbol "${site.symbolId}"` : ' this module';
}

function nondeterminismDiagnostic(site: EmissionSite, detail: string): CompilerDiagnostic {
	return emissionDiagnostic(EMISSION_NONDETERMINISTIC_CODE, site, {
		title: 'Emission is not deterministic',
		message: `Emission for${symbolLabel(site)} is not deterministic: ${detail}.`,
		why: 'Emitted bytes must be a function of the tree alone. Nondeterministic emission makes byte-equality snapshots unstable and makes build output depend on print order.',
		suggestions: [
			{
				message:
					'Check the emitter for nodes whose fields are computed on access, or for iteration over an unordered collection.',
			},
		],
	});
}

function emissionDiagnostic(
	code: string,
	site: EmissionSite,
	fields: {
		readonly title: string;
		readonly message: string;
		readonly why: string;
		readonly suggestions: CompilerDiagnostic['suggestions'];
	},
): CompilerDiagnostic {
	return {
		code,
		severity: 'error',
		phase: site.phase,
		passId: site.passId,
		symbolId: site.symbolId,
		title: fields.title,
		message: fields.message,
		why: fields.why,
		suggestions: fields.suggestions,
		docsUrl: `https://markless.dev/errors/${code}`,
	};
}
