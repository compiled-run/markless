import type {
	ModuleGraphInterfaceArtifact,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticSyncPolicy,
	SemanticSyncPolicyCondition,
} from '../../artifacts.ts';
import { normalizeEventName } from '../../ast/events.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import type { ChildrenAlwaysFacts } from './children-always.ts';
import { spreadHostsField } from './spread-hosts.ts';

/** Event names by component; a component with none has no entry. */
type EventNames = ReadonlyMap<string, ReadonlySet<string>>;

export type BlockCancelFacts = {
	/** Events a component's own or a rendered component's handler cancels, or that send a form through the runtime. */
	readonly cancels: EventNames;
	/** Events inside a block that a component, or one it renders, hands to a prop. */
	readonly relays: EventNames;
	/** Events cancelled from inside a block, by the component itself or one it renders. */
	readonly inBlock: EventNames;
	/** Components that put a key handler they are handed on a text field or a form, or render one that does. */
	readonly takesFieldKeys: ReadonlySet<string>;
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
	const takesFieldKeys = new Set<string>();
	let grew = false;
	const add = (names: Map<string, Set<string>>, component: string | undefined, added: Iterable<string> | undefined) => {
		if (!component || !added) return;
		for (const name of added) {
			if (name !== SPREAD && name !== KEYDOWN && !LEAVES_PAGE.has(name)) continue;
			const known = names.get(component) ?? new Set();
			if (known.has(name)) continue;
			names.set(component, known.add(name));
			grew = true;
		}
	};
	const takeFieldKeys = (component: string | undefined) => {
		if (!component || takesFieldKeys.has(component)) return;
		takesFieldKeys.add(component);
		grew = true;
	};
	const fields = new Set<string>();
	const blockHosts = new Set<string>();
	const blockEdges = new Set<string>();
	const spreads = new Set<string>();
	for (const chunk of graph.markup.chunks) {
		for (const host of chunk.hosts) if (SENDS_ON_ENTER.has(host.tagName)) fields.add(host.hostNodeId);
		for (const spread of spreadHostsField([chunk]).spreadHosts ?? [])
			if (spread.carriesProps && fields.has(spread.hostNodeId)) takeFieldKeys(chunk.componentName);
		if (childrenAlways.chunk(chunk)) continue;
		for (const host of chunk.hosts) blockHosts.add(host.hostNodeId);
		for (const slot of chunk.slots) {
			if (slot.kind === 'child-component') blockEdges.add(slot.componentEdgeId);
			if (slot.kind === 'spread-attributes' && slot.carriesProps) spreads.add(chunk.componentName);
		}
	}
	for (const event of graph.events) {
		if (event.eventName === KEYDOWN) {
			if (!fields.has(event.hostNodeId)) continue;
			if (event.relayedPropName) takeFieldKeys(event.componentName);
			else if (!event.syncPolicy || !mayCancelEnter(event.syncPolicy)) continue;
		}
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
			return {
				cancels: child?.cancels,
				relays: child?.blockRelays,
				inBlock: child?.blockCancels,
				takesFieldKeys: child?.takesFieldKeys === true,
			};
		}
		const name = edge.childComponentName;
		return {
			cancels: cancels.get(name),
			relays: relays.get(name),
			inBlock: inBlock.get(name),
			takesFieldKeys: takesFieldKeys.has(name),
		};
	};
	do {
		grew = false;
		for (const edge of graph.componentEdges) {
			const parent = edge.parentComponentName;
			const child = rendered(edge);
			const relayed = [...(child.relays ?? [])];
			const handed = edge.props.flatMap((prop) => {
				if (prop.kind !== 'callback' || !prop.syncPolicy) return [];
				const name = normalizeEventName(prop.name);
				return name !== KEYDOWN || (child.takesFieldKeys && mayCancelEnter(prop.syncPolicy)) ? [name] : [];
			});
			if (child.takesFieldKeys) takeFieldKeys(parent);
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
	return { cancels, relays, inBlock, takesFieldKeys };
}

/** Whether a handler with this policy can cancel the Enter key; a condition the build cannot decide counts as yes. */
function mayCancelEnter(policy: SemanticSyncPolicy): boolean {
	const branches = 'branches' in policy ? policy.branches : [policy];
	return branches.some((branch) => branch.actions.includes('preventDefault') && holdsOnEnter(branch.when) !== false);
}

function holdsOnEnter(when: SemanticSyncPolicyCondition): boolean | undefined {
	switch (when.type) {
		case 'and':
		case 'or': {
			const decides = when.type === 'or';
			const parts = when.conditions.map(holdsOnEnter);
			if (parts.includes(decides)) return decides;
			return parts.includes(undefined) ? undefined : !decides;
		}
		case 'not': {
			const holds = holdsOnEnter(when.condition);
			return holds === undefined ? undefined : !holds;
		}
		case 'constant-truthy':
			return !!when.value;
		case 'event-equals':
			return when.field === 'key' ? when.value === 'Enter' : undefined;
		default:
			return undefined;
	}
}

/** A relay whose event is the name of the prop its caller hands over. */
const SPREAD = '*';

/** The events whose own effect sends a form or leaves the page. A cancel of another one that comes late loses no work, so no page pays for it. */
const LEAVES_PAGE: ReadonlySet<string> = new Set(['submit', 'click', 'drop', 'dragover']);

/** Enter in a text field sends its form, so a cancel of that key loses the page too when it comes late. */
const KEYDOWN = 'keydown';

/** The elements a key handler can keep Enter from sending a form on; in a text area Enter only adds a line. */
const SENDS_ON_ENTER: ReadonlySet<string> = new Set(['input', 'form']);
