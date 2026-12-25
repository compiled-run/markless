import type {
	CaptureAnalysisDiagnostic,
	CaptureAnalysisInput,
	SemanticGraphArtifact,
	SemanticGraphBinding,
} from '../artifacts.ts';
import { resolveBoundaryRunners } from './public-render/boundary-runner.ts';
import { unaskedAsyncValueDiagnostic } from './semantic-graph/diagnostics.ts';

/** Reads of an async value that no `@try` in the module asks for: a prop handed to a child, or an event handler. */
export function unaskedAsyncValueDiagnostics(input: CaptureAnalysisInput): CaptureAnalysisDiagnostic[] {
	const graph = input.semanticGraph;
	const bindings = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const isAsyncCapable = (id: string) => {
		const binding = bindings.get(id);
		return binding?.kind === 'computed' && binding.asyncCapable === true;
	};
	const handlers = input.symbolResolver.symbols.flatMap((symbol) =>
		symbol.kind === 'event-handler' || symbol.kind === 'callback-prop'
			? (symbol.reads ?? [])
					.filter((read) => isAsyncCapable(read.graphNodeId))
					.map((read) => ({ symbol, read }))
			: [],
	);
	const props = graph.componentEdges.flatMap((edge) =>
		edge.asyncBoundaryId
			? []
			: edge.props.flatMap((prop) =>
					prop.kind === 'graph-reference' && isAsyncCapable(prop.graphNodeId) ? [{ edge, prop }] : [],
				),
	);
	if (handlers.length === 0 && props.length === 0) return [];

	const asked = askedGraphNodeIds(graph, bindings);
	const diagnostics: CaptureAnalysisDiagnostic[] = [];
	for (const { edge, prop } of props) {
		if (!unaskedInput(prop.graphNodeId, bindings, asked)) continue;
		diagnostics.push(
			unaskedAsyncValueDiagnostic({
				message: `<${edge.childComponentName}> gets async value "${prop.source}" in its "${prop.name}" prop, but no @try in this file shows it, so the prop is empty.`,
				fix: `Put <${edge.childComponentName}> inside @try with a @pending arm, or create the async computed inside ${edge.childComponentName}. A @try inside ${edge.childComponentName} does not wait for a value it is handed.`,
				source: prop.source,
				sourceSpan: prop.sourceSpan ?? edge.sourceSpan,
			}),
		);
	}
	const reported = new Set<string>();
	for (const { symbol, read } of handlers) {
		const missing = unaskedInput(read.graphNodeId, bindings, asked);
		if (!missing || reported.has(`${symbol.id} ${missing.id}`)) continue;
		reported.add(`${symbol.id} ${missing.id}`);
		diagnostics.push(
			unaskedAsyncValueDiagnostic({
				message: `An event handler reads async value "${missing.name}", but no @try in this file shows it, so it never loads and the handler reads undefined.`,
				fix: `Show "${missing.name}" inside @try with a @pending arm, or fetch it in the handler with await instead of in a computed.`,
				source: read.source,
				sourceSpan: read.sourceSpan ?? symbol.sourceSpan,
				symbolId: symbol.id,
			}),
		);
	}
	return diagnostics;
}

// The async value a node is worked out from that nothing shows; another file's @try may show a shared one.
function unaskedInput(
	graphNodeId: string,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	asked: ReadonlySet<string>,
): SemanticGraphBinding | undefined {
	return [...inputsOf([graphNodeId], bindings)]
		.map((id) => bindings.get(id))
		.find((binding) => binding?.async === true && !binding.sharedDefinitionId && !asked.has(binding.id));
}

function askedGraphNodeIds(
	graph: SemanticGraphArtifact,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
): ReadonlySet<string> {
	return inputsOf(
		[
			...[...resolveBoundaryRunners(graph).values()].flatMap((runner) => [
				...runner.reads.map((read) => read.graphNodeId),
				...runner.derivedGraphNodeIds,
			]),
			...(graph.responseStatements ?? []).flatMap((statement) => statement.asyncGraphNodeIds),
		],
		bindings,
	);
}

/** The given nodes and every node their values are worked out from. */
function inputsOf(
	ids: ReadonlyArray<string>,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
): ReadonlySet<string> {
	const reached = new Set(ids);
	for (const id of reached)
		for (const dependency of bindings.get(id)?.dependencies ?? []) reached.add(dependency.graphNodeId);
	return reached;
}
