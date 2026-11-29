import { asNodes, getIdentifierName, walkNode, type AnyNode } from '../ast/nodes.ts';
import { sourceSpan } from '../ast/source.ts';
import type { CompilerDiagnostic } from '../diagnostics.ts';
import { parseModule } from '../js-ast.ts';
import { collectImports } from './semantic-graph/imports.ts';
import { resolvedSymbolAt } from './semantic-graph/collect-expressions.ts';
import { moduleSemantics } from './semantic-graph/shared-ast.ts';

export const SHARED_DEFINITION_IN_SCRIPT_CODE = 'MARKLESS_SHARED_DEFINITION_IN_SCRIPT';

/**
 * A plain script module that calls the `shared` it imports from `@markless/core`.
 * The compiler reads shared() only in .tsrx files, so every reader of such a
 * definition would get the uncompiled function and fail when the page renders.
 */
export function collectScriptSharedDefinitionDiagnostics(input: {
	readonly filename: string;
	readonly source: string;
}): ReadonlyArray<CompilerDiagnostic> {
	let ast: AnyNode;
	try {
		ast = parseModule(input.source, input.filename) as unknown as AnyNode;
	} catch {
		return [];
	}
	const statements = asNodes(ast.body);
	const imports = collectImports(statements);
	if (![...imports.values()].includes('shared')) return [];

	const declaredNames = new Map<AnyNode, string>();
	for (const statement of statements) {
		const declaration =
			statement.type === 'ExportNamedDeclaration'
				? (statement.declaration as AnyNode | undefined)
				: statement;
		if (declaration?.type !== 'VariableDeclaration') continue;
		for (const declarator of asNodes(declaration.declarations)) {
			const name = getIdentifierName(declarator.id as AnyNode | undefined);
			const init = declarator.init as AnyNode | undefined;
			if (name && init) declaredNames.set(init, name);
		}
	}

	// Where each local the `shared` import binds is declared, so a call is matched by binding, not by spelling.
	const importDeclarations = new Set<number>();
	for (const statement of statements) {
		if (statement.type !== 'ImportDeclaration') continue;
		for (const specifier of asNodes(statement.specifiers)) {
			const local = specifier.local as AnyNode | undefined;
			const name = getIdentifierName(local);
			if (name && imports.get(name) === 'shared' && typeof local?.start === 'number')
				importDeclarations.add(local.start);
		}
	}
	const semantic = moduleSemantics(input.source, input.filename);
	const callsImport = (node: AnyNode): boolean => {
		if (node.type !== 'CallExpression') return false;
		let callee = node.callee as AnyNode | undefined;
		while (callee?.type === 'ParenthesizedExpression' || callee?.type === 'TSAsExpression' || callee?.type === 'TSNonNullExpression')
			callee = callee.expression as AnyNode | undefined;
		if (callee?.type !== 'Identifier' || typeof callee.start !== 'number') return false;
		const symbolId = resolvedSymbolAt(semantic, callee.start);
		const declared = symbolId === null ? undefined : semantic.bindings[symbolId]?.declarations[0]?.start;
		return declared !== undefined && importDeclarations.has(declared);
	};

	const diagnostics: CompilerDiagnostic[] = [];
	walkNode(ast, (node) => {
		if (!callsImport(node)) return;
		diagnostics.push(
			sharedDefinitionInScriptDiagnostic({
				filename: input.filename,
				name: declaredNames.get(node) ?? null,
				node,
			}),
		);
	});
	return diagnostics;
}

function sharedDefinitionInScriptDiagnostic(input: {
	readonly filename: string;
	readonly name: string | null;
	readonly node: AnyNode;
}): CompilerDiagnostic {
	const what = input.name ? `"${input.name}" is a shared() definition` : 'This shared() call defines state';
	const renamed = input.filename.replace(/\.[cm]?[jt]sx?$/, '.tsrx');
	const span = sourceSpan(input.node, input.filename);
	return {
		code: SHARED_DEFINITION_IN_SCRIPT_CODE,
		severity: 'error',
		phase: 'semantic-graph',
		title: 'A shared() definition must live in a .tsrx file',
		message: `${what} in ${input.filename}, a plain script file. shared() is compiled only in .tsrx files, so a component reading it would get the uncompiled function.`,
		why: 'The compiler turns a shared() definition into graph data and lowers every read and write of it. It reads only .tsrx files, so a definition in a .ts or .js file is never lowered, and its readers would fail when the page renders.',
		...(span ? { primarySpan: span } : {}),
		passId: 'script-shared-definitions',
		artifactKeys: [],
		suggestions: [
			{
				message: `Rename ${input.filename} to ${renamed}, and import it from there. A plain value it also exports, such as a client object, can stay in a .ts file of its own.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SHARED_DEFINITION_IN_SCRIPT_CODE}`,
	};
}
