import type {
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceSpreadHost,
	SemanticComponentEdge,
	SemanticMarkupChunk,
} from '../../artifacts.ts';
import { componentEdgeHostSegment } from '../../component-edge-instance.ts';

/**
 * The elements of one component's markup that spread the component's own props,
 * reported on the module-graph interface so a parent can join them against the
 * props it passes. The slot says what the spread can never carry; the host at
 * the same coordinate says which element it lands on.
 */
export function spreadHostsField(chunks: ReadonlyArray<SemanticMarkupChunk>): {
	readonly spreadHosts?: ReadonlyArray<ModuleGraphInterfaceSpreadHost>;
} {
	const spreadHosts = chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => {
			if (slot.kind !== 'spread-attributes') return [];
			const host = chunk.hosts.find(
				(candidate) =>
					candidate.coordinate.kind === slot.coordinate.kind &&
					samePath(candidate.coordinate.path, slot.coordinate.path),
			);
			return host
				? [
						{
							hostNodeId: host.hostNodeId,
							tagName: host.tagName.toLowerCase(),
							...(slot.carriesProps ? { carriesProps: true as const } : {}),
							excludeNames: slot.excludeNames,
							destructuredNames: slot.destructuredNames ?? [],
							...(slot.leadingClass ? { leadingClass: slot.leadingClass } : {}),
							...(slot.showsValue ? { showsValue: true as const } : {}),
						},
					]
				: [];
		}),
	);
	return spreadHosts.length > 0 ? { spreadHosts } : {};
}

/**
 * Per component of this module, the elements its props reach: its own, and through every child it hands its rest
 * binding on to, that child's. The host is named the way composition names it, by the edge the child is placed through.
 */
export function reachedSpreadHosts(input: {
	readonly components: ReadonlyArray<{ readonly name: string }>;
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly alwaysShown: (chunk: SemanticMarkupChunk) => boolean;
}): (componentName: string) => ReadonlyArray<ModuleGraphInterfaceSpreadHost> {
	const own = new Set(input.components.map((component) => component.name));
	const known = new Map<string, ReadonlyArray<ModuleGraphInterfaceSpreadHost>>();
	const childHosts = (edge: SemanticComponentEdge, above: ReadonlySet<string>) =>
		edge.importSource
			? (input.importedModuleInterfaces?.[edge.importSource]?.render.components.find(
					(component) => component.componentName === edge.childComponentName,
				)?.spreadHosts ?? [])
			: own.has(edge.childComponentName)
				? reached(edge.childComponentName, above)
				: [];
	const reached = (
		componentName: string,
		above: ReadonlySet<string>,
	): ReadonlyArray<ModuleGraphInterfaceSpreadHost> => {
		const ready = known.get(componentName);
		if (ready) return ready;
		// A component that places itself hands its props to ever deeper copies; the first copy is where they are read.
		if (above.has(componentName)) return [];
		const inside = new Set([...above, componentName]);
		const written = input.chunks
			.filter((chunk) => chunk.componentName === componentName)
			.flatMap((chunk) => {
				const hosts = spreadHostsField([chunk]).spreadHosts ?? [];
				return input.alwaysShown(chunk) ? hosts : hosts.map((host) => (host.carriesProps ? { ...host, late: true as const } : host));
			});
		const handedOn = input.componentEdges
			.filter((edge) => edge.parentComponentName === componentName)
			.flatMap((edge) => {
				const at = edge.props.findLastIndex(
					(prop) => prop.kind === 'spread' && prop.graphNodeId === 'prop:props' && prop.path.length === 0,
				);
				const spread = edge.props[at];
				if (spread?.kind !== 'spread') return [];
				const placed = input.chunks.find((chunk) =>
					chunk.slots.some((slot) => slot.kind === 'child-component' && slot.componentEdgeId === edge.id),
				);
				const late = !placed || !input.alwaysShown(placed);
				const taken = [...spread.excludeNames, ...edge.props.slice(at + 1).map((prop) => prop.name)];
				return childHosts(edge, inside).flatMap((host) =>
					host.carriesProps
						? [
								{
									...host,
									hostNodeId: componentEdgeHostSegment(edge, input.componentEdges) + host.hostNodeId,
									destructuredNames: [...new Set([...host.destructuredNames, ...taken])],
									...(late ? { late: true as const } : {}),
								},
							]
						: [],
				);
			});
		const all = [...written, ...handedOn];
		if (above.size === 0) known.set(componentName, all);
		return all;
	};
	return (componentName) => reached(componentName, new Set());
}

function samePath(left: ReadonlyArray<number>, right: ReadonlyArray<number>): boolean {
	return left.length === right.length && left.every((step, index) => step === right[index]);
}
