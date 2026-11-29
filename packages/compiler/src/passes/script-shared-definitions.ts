import { asNodes, getIdentifierName, walkNode, type AnyNode } from '../ast/nodes.ts';
import { sourceSpan } from '../ast/source.ts';
import type { CompilerDiagnostic } from '../diagnostics.ts';
import { parseModule } from '../js-ast.ts';
import { collectImports, getFrameworkApiForCall } from './semantic-graph/imports.ts';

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

	const diagnostics: CompilerDiagnostic[] = [];
	walkNode(ast, (node) => {
		if (getFrameworkApiForCall(node, imports) !== 'shared') return;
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
