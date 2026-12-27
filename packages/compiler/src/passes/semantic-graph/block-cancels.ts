import type { ModuleGraphInterfaceArtifact, SemanticComponentEdge, SemanticGraphArtifact } from '../../artifacts.ts';
import { normalizeEventName } from '../../ast/events.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import type { ChildrenAlwaysFacts } from './children-always.ts';

/** Event names by component; a component with none has no entry. */
type EventNames = ReadonlyMap<string, ReadonlySet<string>>;

export type BlockCancelFacts = {
	/** Events a component's own or a rendered component's handler cancels, or that send a form through the runtime. */
	readonly cancels: EventNames;
	/** Events inside a block that a component, or one it renders, hands to a prop. */
	readonly relays: EventNames;
	/** Events cancelled from inside a block, by the component itself or one it renders. */
	readonly inBlock: EventNames;
};

/** Which handlers that cancel an event that can lose the page sit in an `@if`, a `@try` or a row, where they are wired after their markup shows. */
export function blockCancelFacts(
	graph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges' | 'markup'>,
	childrenAlways: ChildrenAlwaysFacts,
	importedModuleInterfaces: Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined,
): BlockCancelFacts {
	const cancels = new Map<string, Set<string>>();
	const relays = new Map<string, Set<string>>();
	const inBlock = new Map<string, Set<string>>();
	let grew = false;
	const add = (names: Map<string, Set<string>>, component: string | undefined, added: Iterable<string> | undefined) => {
		if (!component || !added) return;
		for (const name of added) {
			if (name !== SPREAD && !LEAVES_PAGE.has(name)) continue;
			const known = names.get(component) ?? new Set();
			if (known.has(name)) continue;
			names.set(component, known.add(name));
			grew = true;
		}
	};
	const blockHosts = new Set<string>();
	const blockEdges = new Set<string>();
	const spreads = new Set<string>();
	for (const chunk of graph.markup.chunks) {
		if (childrenAlways.chunk(chunk)) continue;
		for (const host of chunk.hosts) blockHosts.add(host.hostNodeId);
		for (const slot of chunk.slots) {
			if (slot.kind === 'child-component') blockEdges.add(slot.componentEdgeId);
			if (slot.kind === 'spread-attributes' && slot.carriesProps) spreads.add(chunk.componentName);
		}
	}
	for (const event of graph.events) {
		if (event.syncPolicy) add(cancels, event.componentName, [event.eventName]);
		if (!blockHosts.has(event.hostNodeId)) continue;
		if (event.syncPolicy) add(inBlock, event.componentName, [event.eventName]);
		if (event.relayedPropName) add(relays, event.componentName, [event.eventName]);
	}
	// A spread puts a prop on the element under the prop's own name.
	for (const component of spreads) add(relays, component, [SPREAD]);
	const rendered = (edge: SemanticComponentEdge) => {
		if (edge.importSource) {
			const child = importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource]);
			return { cancels: child?.cancels, relays: child?.blockRelays, inBlock: child?.blockCancels };
		}
		const name = edge.childComponentName;
		return { cancels: cancels.get(name), relays: relays.get(name), inBlock: inBlock.get(name) };
	};
	do {
		grew = false;
		for (const edge of graph.componentEdges) {
			const parent = edge.parentComponentName;
			const child = rendered(edge);
			const relayed = [...(child.relays ?? [])];
			const handed = edge.props.flatMap((prop) =>
				prop.kind === 'callback' && prop.syncPolicy ? [normalizeEventName(prop.name)] : [],
			);
			// The element may name the event otherwise than the prop does.
			const cancelled = handed.length > 0 ? [...handed, ...relayed.filter((name) => name !== SPREAD)] : [];
			add(cancels, parent, child.cancels);
			add(cancels, parent, cancelled);
			add(relays, parent, relayed);
			if (blockEdges.has(edge.id)) add(relays, parent, [SPREAD]);
			add(inBlock, parent, child.inBlock);
			if (blockEdges.has(edge.id)) add(inBlock, parent, child.cancels);
			if (blockEdges.has(edge.id) || relayed.length > 0) add(inBlock, parent, cancelled);
		}
	} while (grew);
	return { cancels, relays, inBlock };
}

/** A relay whose event is the name of the prop its caller hands over. */
const SPREAD = '*';

/** The events whose own effect sends a form or leaves the page. A cancel of another one that comes late loses no work, so no page pays for it. */
const LEAVES_PAGE: ReadonlySet<string> = new Set(['submit', 'click', 'drop', 'dragover']);
