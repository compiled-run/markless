import { PROTOCOL_CONTAINER_HOST_NODE_ID } from '@markless/serializer';
import type {
	ModuleGraphInterfaceArtifact,
	SemanticGraphArtifact,
	SemanticGraphDiagnostic,
} from '../../artifacts.ts';
import type { DiagnosticFix } from '../../diagnostics.ts';
import type { AnyNode } from '../../ast/nodes.ts';
import { containerRepeatFix } from './container-repeat-fix.ts';
import { childRepeatWithoutElementDiagnostic } from './diagnostics.ts';

/** Components whose template holds a keyed repeat with no element around it, each with how to wrap it. */
export function containerRepeatComponents(input: {
	readonly graph: SemanticGraphArtifact;
	readonly repeatNodes: ReadonlyMap<string, AnyNode>;
	readonly source: string;
	readonly filename: string;
}): Map<string, DiagnosticFix> {
	const repeatIds = new Set(
		input.graph.keyedRepeats
			.filter((repeat) => repeat.parentHostNodeId === PROTOCOL_CONTAINER_HOST_NODE_ID)
			.map((repeat) => repeat.id),
	);
	const fixes = new Map<string, DiagnosticFix>();
	if (repeatIds.size === 0) return fixes;
	for (const chunk of input.graph.markup.chunks) {
		if (!chunk.componentName || fixes.has(chunk.componentName)) continue;
		const slot = chunk.slots.find(
			(candidate) => candidate.kind === 'repeat' && repeatIds.has(candidate.repeatId),
		);
		if (slot?.kind !== 'repeat') continue;
		const node = input.repeatNodes.get(slot.repeatId);
		const fix = node && containerRepeatFix({ node, source: input.source, filename: input.filename });
		fixes.set(chunk.componentName, fix ?? {
			span: { filename: input.filename, start: 0, end: 0 },
			noEditReason: 'The compiler could not locate the @for in the source.',
		});
	}
	return fixes;
}

/** A child placed inside another component cannot use the container as its rows' parent. */
export function childContainerRepeatDiagnostics(input: {
	readonly graph: SemanticGraphArtifact;
	readonly local: ReadonlyMap<string, DiagnosticFix>;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
}): void {
	const diagnostics = input.graph.diagnostics as SemanticGraphDiagnostic[];
	for (const edge of input.graph.componentEdges) {
		const fix =
			edge.importSource === undefined
				? input.local.get(edge.childComponentName)
				: input.importedModuleInterfaces?.[edge.importSource]?.render.components.find(
						(component) => component.componentName === edge.childComponentName,
					)?.containerRepeat;
		if (fix)
			diagnostics.push(
				childRepeatWithoutElementDiagnostic({
					childComponentName: edge.childComponentName,
					span: edge.sourceSpan,
					fix,
				}),
			);
	}
}
