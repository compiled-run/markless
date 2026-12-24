import { asNodes, type AnyNode } from '../../ast/nodes.ts';
import { sourceSpan } from '../../ast/source.ts';
import type { CompilerDiagnostic } from '../../diagnostics.ts';
import { refusedTopLevelStatements, type TopLevelStatementRefusal } from './shared.ts';
import { collectStylesheetImports } from './style-scopes.ts';

const TOP_LEVEL_EFFECT_CODE = 'MARKLESS_TOP_LEVEL_EFFECT_UNSUPPORTED' as const;

/** Module-level code that runs only for its effect: a .tsrx file is split into parts, and no part would run it. */
export function topLevelEffectDiagnostics(
	ast: AnyNode,
	source: string,
	filename: string,
): ReadonlyArray<CompilerDiagnostic> {
	return [
		// A shared() name read outside every component has its own message.
		...refusedTopLevelStatements(asNodes(ast.body), source, filename).flatMap(({ statement, refusal }) =>
			refusal.reason === 'shared'
				? []
				: [diagnostic(statement, filename, 'error', ...refusalText(refusal.reason, refusal.name))],
		),
		...effectImports(ast).map(({ statement, request }) =>
			diagnostic(
				statement,
				filename,
				'warning',
				`This import takes nothing from '${request}', so '${request}' runs on the server and never in the browser.`,
				`If the browser needs it, export what the page needs from '${request}' and import that by name, or import it from a .ts file the page uses. A stylesheet is imported by its file name, such as './page.css'.`,
			),
		),
	];
}

function refusalText(
	reason: Exclude<TopLevelStatementRefusal['reason'], 'shared'>,
	name?: string,
): readonly [message: string, suggestion: string] {
	const outside = 'This statement stands outside every component and';
	switch (reason) {
		case 'component':
			return [
				`${outside} uses \`${name}\`, a component. A component is not a value that code outside components can read or change.`,
				`Remove the statement. A component needs no \`displayName\`, and a part such as \`Card.Title\` is exported under a name of its own and written as \`<CardTitle>\`.`,
			];
		case 'import':
			return [
				`${outside} uses \`${name}\`, which this file does not declare. Such a statement may only use what the file itself declares.`,
				'Move it into the handler or attach function that needs it. If it prepares something the page reads, put both in a .ts file and import what it prepares.',
			];
		case 'host':
			return [
				`${outside} uses \`${name}\`, which is not part of the JavaScript language. The statement would run on the server too, and in the browser only once something that needs it loads.`,
				'Move it into the handler that needs it, or into an attach function on the element it is for: that runs in the browser when the element is there, and what it returns runs when the element goes.',
			];
		case 'touches-nothing':
			return [
				`${outside} touches nothing this file declares, so it would never run.`,
				'Move it into the handler or attach function that needs it. If it prepares something the page reads, put both in a .ts file and import what it prepares.',
			];
	}
}

/** `import './setup.ts'`: a file imported only to run it. */
export function effectImports(ast: AnyNode): ReadonlyArray<{ readonly statement: AnyNode; readonly request: string }> {
	const stylesheets = new Set(collectStylesheetImports(ast));
	return asNodes(ast.body).flatMap((statement) => {
		if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') return [];
		if (asNodes(statement.specifiers).length > 0) return [];
		const request = (statement.source as AnyNode | undefined)?.value;
		return typeof request === 'string' && !stylesheets.has(request) ? [{ statement, request }] : [];
	});
}

function diagnostic(
	node: AnyNode,
	filename: string,
	severity: CompilerDiagnostic['severity'],
	message: string,
	suggestion: string,
): CompilerDiagnostic {
	return {
		code: TOP_LEVEL_EFFECT_CODE,
		severity,
		phase: 'public-render',
		title: 'This code never runs in the browser',
		message,
		why: 'A .tsrx file is not loaded as one module. The server and the browser each get only the components, handlers and values they use, together with the top-level code those touch.',
		primarySpan: sourceSpan(node, filename),
		passId: 'public-render-plan',
		artifactKeys: ['publicRenderPlan'],
		suggestions: [{ message: suggestion }],
		docsUrl: `https://markless.dev/errors/${TOP_LEVEL_EFFECT_CODE}`,
	};
}
