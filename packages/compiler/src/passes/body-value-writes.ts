import type { Node } from '@markless/yuku/yuku';
import type {
	PlannedSymbol,
	SemanticGraphArtifact,
	SemanticGraphBinding,
	SymbolModulesDiagnostic,
} from '../artifacts.ts';
import type { SourceSpan } from '../diagnostics.ts';
import { moduleSemantics } from './semantic-graph/shared-ast.ts';

const BODY_VALUE_WRITES_STATE_CODE = 'MARKLESS_BODY_VALUE_WRITES_STATE';

/** A value of the component body the browser works out again, although code inside it changes state. */
export function bodyValueWriteDiagnostics(
	derivedWrites: ReadonlyMap<PlannedSymbol, ReadonlyArray<string>>,
	graph: SemanticGraphArtifact | undefined,
	source: string,
): SymbolModulesDiagnostic[] {
	if (!graph || derivedWrites.size === 0) return [];
	const found = new Map<string, SymbolModulesDiagnostic>();
	for (const [symbol, targets] of derivedWrites) {
		const owner =
			'graphNodeId' in symbol &&
			graph.graphBindings.find(({ id }) => id === symbol.graphNodeId);
		if (!owner) continue;
		const shown = graph.templateReads.find(
			(read) => read.computedGraphNodeId === owner.id,
		)?.sourceSpan;
		const code = codeBehind(owner, shown, graph, source);
		const within = (span: SourceSpan | undefined) =>
			span && code.some((part) => holds(part, span));
		for (const target of targets) {
			const refused = graph.diagnostics.some(
				({ code: reported, statePath, primarySpan }) =>
					reported === 'MARKLESS_STATE_WRITE_IN_COMPUTED' &&
					statePath === target &&
					within(primarySpan),
			);
			if (refused) continue;
			// A destructured write has no record of its own.
			const write = graph.stateWrites.find(
				(candidate) => candidate.target === target && within(candidate.targetSpan),
			);
			const span = write?.targetSpan ?? shown;
			found.set(`${target}:${span?.start}`, bodyValueWriteDiagnostic(target, span));
		}
	}
	return [...found.values()];
}

/** The expression a value is written as, with every definition of the component it names; another `computed()` answers for its own. */
function codeBehind(
	owner: SemanticGraphBinding,
	shown: SourceSpan | undefined,
	graph: SemanticGraphArtifact,
	source: string,
): ReadonlyArray<Span> {
	const semantics = moduleSemantics(source, graph.filename);
	const computeds = new Set(
		graph.graphBindings.flatMap(({ kind, writtenAt }) =>
			kind === 'computed' ? (writtenAt ?? []) : [],
		),
	);
	const definition = (name: Node): Node | undefined =>
		[...semantics.ancestors(name)].find(
			({ type }) => type === 'VariableDeclarator' || type === 'FunctionDeclaration',
		);
	const own = semantics.bindings.find(
		({ name, declarations }) =>
			name === owner.name && declarations[0]?.start === owner.writtenAt,
	);
	const start = shown ?? (own && definition(own.declarations[0]!));
	const code: Span[] = start ? [start] : [];
	for (const part of code)
		for (const { node, binding } of semantics.references) {
			const declared = binding?.declarations[0];
			if (
				!holds(part, node) ||
				!declared ||
				binding.scope.kind === 'module' ||
				computeds.has(declared.start)
			)
				continue;
			const defined = definition(declared);
			if (defined && !code.some((known) => holds(known, defined))) code.push(defined);
		}
	return code;
}

type Span = Pick<SourceSpan, 'start' | 'end'>;

const holds = (outer: Span, inner: Span) => inner.start >= outer.start && inner.end <= outer.end;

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
