import type {
	PlannedSymbol,
	SemanticGraphArtifact,
	SemanticStateWrite,
	SymbolModulesDiagnostic,
} from '../artifacts.ts';
import type { SourceSpan } from '../diagnostics.ts';

const BODY_VALUE_WRITES_STATE_CODE = 'MARKLESS_BODY_VALUE_WRITES_STATE';

/** A value of the component body the browser works out again, although code inside it changes state. */
export function bodyValueWriteDiagnostics(
	derivedWrites: ReadonlyMap<PlannedSymbol, ReadonlyArray<string>>,
	graph: SemanticGraphArtifact | undefined,
): SymbolModulesDiagnostic[] {
	if (!graph) return [];
	const found = new Map<string, SymbolModulesDiagnostic>();
	for (const [symbol, targets] of derivedWrites) {
		const owner =
			'graphNodeId' in symbol &&
			graph.graphBindings.find(({ id }) => id === symbol.graphNodeId);
		if (!owner) continue;
		for (const target of targets) {
			const refused = graph.diagnostics.some(
				({ code, statePath }) =>
					code === 'MARKLESS_STATE_WRITE_IN_COMPUTED' && statePath === target,
			);
			if (refused) continue;
			const span =
				bodyWrite(target, owner.componentName, graph)?.targetSpan ??
				shownAt(owner.id, graph);
			found.set(`${target}:${span?.start}`, bodyValueWriteDiagnostic(target, span));
		}
	}
	return [...found.values()];
}

function bodyWrite(
	target: string,
	componentName: string | undefined,
	graph: SemanticGraphArtifact,
): SemanticStateWrite | undefined {
	const handlers = graph.events.flatMap(({ handlerSpan }) => handlerSpan ?? []);
	return graph.stateWrites.find(
		(write) =>
			write.target === target &&
			write.componentName === componentName &&
			!handlers.some((handler) => write.targetSpan && holds(handler, write.targetSpan)),
	);
}

// A destructured write has no record of its own.
const shownAt = (graphNodeId: string, graph: SemanticGraphArtifact) =>
	graph.templateReads.find((read) => read.computedGraphNodeId === graphNodeId)?.sourceSpan;

const holds = (outer: SourceSpan, inner: SourceSpan) =>
	inner.start >= outer.start && inner.end <= outer.end;

function bodyValueWriteDiagnostic(
	target: string,
	span: SourceSpan | undefined,
): SymbolModulesDiagnostic {
	return {
		code: BODY_VALUE_WRITES_STATE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `\`${target}\` changes inside a value the browser works out again`,
		message: `Move the call that changes \`${target}\` out of the component body: into \`attach\` on an element to run when it appears, or into an event handler. The page shows what this call returns, so the browser works it out again, and working out a value cannot change state.`,
		why: 'A value in a component body is worked out again whenever the browser needs it. If that also changed state, the change would ask for the value once more. A call that starts something, such as a timer or a listener, would start it again each time.',
		...(span ? { primarySpan: span } : {}),
		statePath: target,
		suggestions: [
			{
				message:
					'To show what the call returns, keep that in a `state()` and set it where the call now runs.',
			},
		],
		docsUrl: `https://markless.dev/errors/${BODY_VALUE_WRITES_STATE_CODE}`,
	};
}
