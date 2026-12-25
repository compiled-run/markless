import type { ModuleGraphInterfaceArtifact, SemanticComponentEdge, SemanticGraphArtifact } from '../../artifacts.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import type { ChildrenAlwaysFacts } from './children-always.ts';

export type BlockCancelFacts = {
	/** Components with a handler that cancels or a form the runtime sends, themselves or through a component they render. */
	readonly cancels: ReadonlySet<string>;
	/** Components that hand a prop to an event inside a block, themselves or through a component they render. */
	readonly relays: ReadonlySet<string>;
	/** A block of this module holds one of those handlers. */
	readonly inBlock: boolean;
};

/** Which handlers that cancel sit in an `@if`, a `@try` or a row, where they are wired after their markup shows. */
export function blockCancelFacts(
	graph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges' | 'markup'>,
	childrenAlways: ChildrenAlwaysFacts,
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): BlockCancelFacts {
	const cancels = new Set<string>();
	const relays = new Set<string>();
	const blockHosts = new Set<string>();
	const blockEdges = new Set<string>();
	for (const chunk of graph.markup.chunks) {
		if (childrenAlways.chunk(chunk)) continue;
		for (const host of chunk.hosts) blockHosts.add(host.hostNodeId);
		for (const slot of chunk.slots) {
			if (slot.kind === 'child-component') blockEdges.add(slot.componentEdgeId);
			if (slot.kind === 'spread-attributes' && slot.carriesProps) relays.add(chunk.componentName);
		}
	}
	let inBlock = false;
	for (const event of graph.events) {
		if (event.syncPolicy && event.componentName) cancels.add(event.componentName);
		if (!blockHosts.has(event.hostNodeId)) continue;
		if (event.syncPolicy) inBlock = true;
		if (event.relayedPropName && event.componentName) relays.add(event.componentName);
	}
	const child = (edge: SemanticComponentEdge) => {
		if (!edge.importSource)
			return { cancels: cancels.has(edge.childComponentName), blockRelays: relays.has(edge.childComponentName) };
		return importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource]);
	};
	const handsCancel = (edge: SemanticComponentEdge) =>
		edge.props.some((prop) => prop.kind === 'callback' && prop.syncPolicy);
	for (let size = -1; size !== cancels.size + relays.size; ) {
		size = cancels.size + relays.size;
		for (const edge of graph.componentEdges) {
			const rendered = child(edge);
			if (rendered?.cancels || handsCancel(edge)) cancels.add(edge.parentComponentName);
			if (rendered?.blockRelays || blockEdges.has(edge.id)) relays.add(edge.parentComponentName);
		}
	}
	inBlock ||= graph.componentEdges.some((edge) => {
		const rendered = child(edge);
		return blockEdges.has(edge.id) ? rendered?.cancels || handsCancel(edge) : rendered?.blockRelays && handsCancel(edge);
	});
	return { cancels, relays, inBlock };
}
