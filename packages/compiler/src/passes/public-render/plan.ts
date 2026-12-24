import { topLevelEffectDiagnostics } from './top-level-effects.ts';
import { parseModule } from '../../js-ast.ts';
import { type AnyNode } from '../../ast/nodes.ts';
import type {
	PublicRenderPlanArtifact,
	PublicRenderPlanInput,
} from '../../artifacts.ts';
import { collectModuleStyleScopes, collectStylesheetImports } from './style-scopes.ts';
import { moduleIdOf } from '../../module-id.ts';
import { collectAsyncBoundaryNodes } from './async-boundaries.ts';
import { resolveBoundaryRunners } from './boundary-runner.ts';
import { gatePlanDisagreementDiagnostic } from './diagnostics.ts';
import {
	collectChildrenOpacityDiagnostics,
	collectRepeatBindingConflictDiagnostics,
	collectUndeclaredTemplateReadDiagnostics,
	collectUnsupportedConstructDiagnostics,
	componentConditionalRootDiagnostics,
	componentLoopOnlyRootDiagnostics,
	componentRootDiagnostics,
	componentUnsupportedBodyDiagnostics,
	emptyPlan,
} from './validation.ts';
import { collectKeyedRepeatRowMintDiagnostics } from './row-mint-diagnostics.ts';
import { collectRowHandlePlaceDiagnostics } from './row-handle-places.ts';
import { payloadRecordHosts } from '../row-mint.ts';
import { selectPublicRenderRoot } from './template.ts';
import { sharedDefinitionId } from '../semantic-graph/collect-shared.ts';

// A module holding shared() definitions and no component is a state module, not a page that renders nothing.
function definesOnlySharedState(graph: PublicRenderPlanInput['semanticGraph']): boolean {
	return (
		graph.components.length === 0 &&
		graph.sharedDefinitions.some(
			(definition) => definition.id === sharedDefinitionId(graph.moduleId, definition.exportedName),
		)
	);
}

// The compatibility plan now owns only fail-closed diagnostics and style
// scopes. Render and resume facts are produced once by semantic-graph and
// render-data; emitters must not rebuild a second AST projection here.
export function planPublicRender(input: PublicRenderPlanInput): PublicRenderPlanArtifact {
	const ast = parseModule(input.source.source, input.source.filename) as unknown as AnyNode;
	const conditionalRootDiagnostics = componentConditionalRootDiagnostics(
		ast,
		input.source.filename,
	);
	if (conditionalRootDiagnostics.length > 0) return emptyPlan(conditionalRootDiagnostics);
	const loopOnlyRootDiagnostics = componentLoopOnlyRootDiagnostics(
		ast,
		input.source.filename,
	);
	if (loopOnlyRootDiagnostics.length > 0) return emptyPlan(loopOnlyRootDiagnostics);
	const unsupportedBodyDiagnostics = componentUnsupportedBodyDiagnostics(
		ast,
		input.source.filename,
		input.source.source,
	);
	if (unsupportedBodyDiagnostics.length > 0) return emptyPlan(unsupportedBodyDiagnostics);

	const selectedRoot = selectPublicRenderRoot(ast, input.source.scriptRenderedExports);
	if (!selectedRoot)
		return emptyPlan(
			definesOnlySharedState(input.semanticGraph)
				? []
				: componentRootDiagnostics(ast, input.source.filename),
		);

	const repeatBindingConflictDiagnostics = collectRepeatBindingConflictDiagnostics({
		root: ast,
		filename: input.source.filename,
	});
	if (repeatBindingConflictDiagnostics.length > 0) {
		return emptyPlan(repeatBindingConflictDiagnostics);
	}
	const undeclaredTemplateReadDiagnostics = collectUndeclaredTemplateReadDiagnostics({
		ast,
		component: selectedRoot.component,
		filename: input.source.filename,
		moduleImports: input.semanticGraph.moduleImports.map((item) => item.localName),
		root: selectedRoot.root,
		source: input.source.source,
	});
	if (undeclaredTemplateReadDiagnostics.length > 0) {
		return emptyPlan(undeclaredTemplateReadDiagnostics);
	}

	const styles = collectModuleStyleScopes(ast, input.source.filename, moduleIdOf(input.source));
	const boundaryNodesByStart = new Map(
		collectAsyncBoundaryNodes(ast).map((found) => [found.node.start, found]),
	);
	const boundaryRunners = resolveBoundaryRunners(input.semanticGraph);
	const boundaryRunnerDiagnostics = input.semanticGraph.asyncBoundaries.flatMap(
		(boundary) => {
			const found = boundaryNodesByStart.get(boundary.keywordSpan?.start);
			const resolution = boundaryRunners.get(boundary.id);
			if (!found || !resolution) return [];
			if (resolution.reads.length === 0 && resolution.unresolvedSources.length === 0)
				return [];
			const runner = input.symbolResolver.symbols.find(
				(symbol) =>
					(symbol.kind === 'async-computed-runner' ||
						symbol.kind === 'sync-computed-derive') &&
					symbol.graphNodeId === resolution.runnerGraphNodeId,
			);
			if (resolution.runnerGraphNodeId && runner) return [];
			const readNames = resolution.reads.map((item) => `"${item.source}"`);
			return [
				gatePlanDisagreementDiagnostic({
					label: '@try',
					message:
						readNames.length > 1
							? `This @try block reads more than one async value (${readNames.join(', ')}), so one runner cannot safely bind every name used by its settled content.`
							: 'This @try block has no single resolvable async computed read, so no runner can settle its rendered content.',
					node: found.node,
					filename: input.source.filename,
					suggestion:
						'Make the @try content read one async computed value directly. Deriving additional values inside a settled browser arm is not supported yet.',
				}),
			];
		},
	);
	const rowMintDiagnostics = collectKeyedRepeatRowMintDiagnostics({
		...payloadRecordHosts(input.payloadArena.view),
		...(input.protocolView ? { records: input.protocolView.keyedRepeats ?? [] } : {}),
		root: ast,
		semanticGraph: input.semanticGraph,
		filename: input.source.filename,
		source: input.source.source,
		...(input.source.importedModuleInterfaces
			? { importedModuleInterfaces: input.source.importedModuleInterfaces }
			: {}),
	});
	return {
		passId: 'public-render-plan',
		styleScopes: styles.styleScopes,
		stylesheetImports: collectStylesheetImports(ast),
		diagnostics: [
			...styles.diagnostics,
			...collectUnsupportedConstructDiagnostics(selectedRoot.root, input.source.filename),
			...collectChildrenOpacityDiagnostics(ast, input.source.filename),
			...topLevelEffectDiagnostics(ast, input.source.source, input.source.filename),
			...boundaryRunnerDiagnostics,
			...rowMintDiagnostics,
			...collectRowHandlePlaceDiagnostics(input.semanticGraph),
		],
	};
}

export { firstComponentRoot, selectPublicRenderRoot } from './template.ts';
export type { PublicRenderRootSelection } from './template.ts';
