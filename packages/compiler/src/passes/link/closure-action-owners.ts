import type { ModuleGraphInterfaceArtifact, SemanticComponentEdge } from '../../artifacts.ts';

export type ClosureActionOwnersInput = {
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	// Whether this module compiled a closure plan for any of its own actions.
	readonly planned: boolean;
	// Whether one of those plans belongs to a handler that can send a request.
	readonly sending: boolean;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
};

/** Components whose tree holds a compiled closure action, transitively through imports. */
export function closureActionOwnerComponents(
	moduleGraphInterface: ModuleGraphInterfaceArtifact,
	input: Omit<ClosureActionOwnersInput, 'sending'>,
	fact: 'closureActions' | 'sendingClosureActions' = 'closureActions',
): ReadonlySet<string> {
	const owning = new Set<string>(
		input.planned
			? moduleGraphInterface.render.components.map((component) => component.componentName)
			: [],
	);
	for (let grew = true; grew;) {
		grew = false;
		for (const edge of input.componentEdges) {
			if (owning.has(edge.parentComponentName)) continue;
			if (
				edge.importSource !== undefined
					? importedClosureActions(input.importedModuleInterfaces?.[edge.importSource], fact)
					: owning.has(edge.childComponentName)
			) {
				owning.add(edge.parentComponentName);
				grew = true;
			}
		}
	}
	return owning;
}

export function withClosureActionOwners(
	moduleGraphInterface: ModuleGraphInterfaceArtifact,
	input: ClosureActionOwnersInput,
): ModuleGraphInterfaceArtifact {
	const owning = closureActionOwnerComponents(moduleGraphInterface, input);
	if (owning.size === 0) return moduleGraphInterface;
	const sending = closureActionOwnerComponents(
		moduleGraphInterface,
		{ ...input, planned: input.sending },
		'sendingClosureActions',
	);
	return {
		...moduleGraphInterface,
		render: {
			...moduleGraphInterface.render,
			components: moduleGraphInterface.render.components.map((component) =>
				owning.has(component.componentName)
					? {
							...component,
							closureActions: true,
							...(sending.has(component.componentName) ? { sendingClosureActions: true as const } : {}),
						}
					: component,
			),
		},
	};
}

function importedClosureActions(
	moduleInterface: ModuleGraphInterfaceArtifact | undefined,
	fact: 'closureActions' | 'sendingClosureActions',
): boolean {
	return (
		moduleInterface?.render.components.some(
			(component) => component[fact] === true,
		) === true
	);
}
