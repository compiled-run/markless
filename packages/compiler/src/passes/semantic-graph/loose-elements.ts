import type { Node, ProgramStatement } from '@markless/yuku/yuku';
import type { SemanticGraphDiagnostic } from '../../artifacts.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';

/** Warns of elements that are a statement of the file itself: no component holds them, so no page shows them. */
export function collectLooseElements(input: {
	readonly statements: ReadonlyArray<ProgramStatement>;
	readonly source: string;
	readonly filename: string;
}): SemanticGraphDiagnostic[] {
	return input.statements.flatMap((statement) => {
		const loose = statement.type === 'ExpressionStatement' && withoutParentheses(statement.expression);
		// A loose <style> already stops the build.
		if (!loose || !loose.type.startsWith('JSX') || loose.type === 'JSXStyleElement') return [];
		const written = expressionSource(loose, input.source);
		const shown = written.length > 60 || written.includes('\n') ? undefined : written;
		return [
			{
				code: 'MARKLESS_ELEMENTS_OUTSIDE_COMPONENT' as const,
				severity: 'warning' as const,
				phase: 'semantic-graph' as const,
				title: 'These elements are never shown',
				message: `Move ${shown ? `\`${shown}\`` : 'these elements'} into a component, or remove them. They stand on their own at the top of the file, outside every component, so no page shows them.`,
				why: 'A page is made of components. Elements a file holds beside its components belong to none of them, and the build leaves them out.',
				primarySpan: sourceSpan(loose, input.filename),
				passId: 'tsrx-semantic-graph' as const,
				artifactKeys: ['semanticGraph' as const],
				source: shown,
				suggestions: [
					{
						message:
							'Write them inside the `@{ ... }` of the component that should show them, or in one of their own: `function Part() @{ ... }`, shown with `<Part />`.',
					},
				],
				docsUrl: 'https://markless.dev/errors/MARKLESS_ELEMENTS_OUTSIDE_COMPONENT',
			},
		];
	});
}

const withoutParentheses = (node: Node): Node =>
	node.type === 'ParenthesizedExpression' ? withoutParentheses(node.expression) : node;
