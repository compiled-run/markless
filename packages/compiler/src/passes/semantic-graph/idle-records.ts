import { PROTOCOL_IDLE_EVENT_NAME, PROTOCOL_VISIBLE_EVENT_NAME } from '@markless/serializer';
import { isUpdateMomentEvent } from '@markless/web/fns/update-moment-names';
import type { ModuleGraphInterfaceArtifact, SemanticGraphArtifact } from '../../artifacts.ts';
import { normalizeEventName } from '../../ast/events.ts';
import { importedEdgeComponent } from '../link/component-target.ts';
import { resolveBoundaryRunners } from '../public-render/boundary-runner.ts';
import { componentSharedSeedWrite } from './collect-shared.ts';

type ImportedInterfaces = Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined;
type InterfaceComponent = ModuleGraphInterfaceArtifact['render']['components'][number];

/** `own`, plus every component that renders one of them or an imported component `imported` accepts. */
export function componentsRenderingAny(
	graph: Pick<SemanticGraphArtifact, 'componentEdges'>,
	own: Iterable<string>,
	importedModuleInterfaces: ImportedInterfaces,
	imported: (component: InterfaceComponent) => boolean,
): ReadonlySet<string> {
	const found = new Set(own);
	for (let grew = true; grew; ) {
		grew = false;
		for (const edge of graph.componentEdges) {
			if (found.has(edge.parentComponentName)) continue;
			const child = edge.importSource
				? importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource])
				: undefined;
			if (!(edge.importSource ? !!child && imported(child) : found.has(edge.childComponentName)))
				continue;
			found.add(edge.parentComponentName);
			grew = true;
		}
	}
	return found;
}

/** Components with a `@for` themselves, or that render a component with one. */
export function componentsWithRows(
	graph: Pick<SemanticGraphArtifact, 'markup' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		graph.markup.chunks.flatMap((chunk) =>
			chunk.slots.some((slot) => slot.kind === 'repeat') ? [chunk.componentName] : [],
		),
		importedModuleInterfaces,
		(component) => component.rows === true,
	);
}

/** Components that render an `onIdle` record themselves, pass an `onIdle` on to another, or render a component that does. */
export function componentsWithIdleRecords(
	graph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		[
			...graph.events.flatMap((event) =>
				event.componentName && event.eventName === PROTOCOL_IDLE_EVENT_NAME ? [event.componentName] : [],
			),
			...graph.componentEdges.flatMap((edge) =>
				edge.props.some((prop) => prop.kind === 'callback' && normalizeEventName(prop.name) === PROTOCOL_IDLE_EVENT_NAME)
					? [edge.parentComponentName]
					: [],
			),
		],
		importedModuleInterfaces,
		(component) => component.idleRecords === true,
	);
}

/**
 * Components that handle `input` or `change` themselves, or render a component that does. A callback prop named
 * like one of them that reads its event's field is meant for the child's element.
 */
export function componentsWithEditRecords(
	graph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		[
			...graph.events.flatMap((event) =>
				event.componentName && isEditEvent(event.eventName) ? [event.componentName] : [],
			),
			...graph.componentEdges.flatMap((edge) =>
				edge.props.some((prop) => prop.kind === 'callback' && prop.fieldReads?.length && isEditEvent(normalizeEventName(prop.name)))
					? [edge.parentComponentName]
					: [],
			),
		],
		importedModuleInterfaces,
		(component) => component.editRecords === true,
	);
}

const isEditEvent = (eventName: string) => eventName === 'input' || eventName === 'change';

/** Components that own an `attach` or `onVisible` themselves (the behavior runtime runs both), or render a component that does. */
export function componentsWithBehaviors(
	graph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges'>,
	attachComponents: Iterable<string>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		[
			...attachComponents,
			...graph.events.flatMap((event) =>
				event.componentName && event.eventName === PROTOCOL_VISIBLE_EVENT_NAME ? [event.componentName] : [],
			),
		],
		importedModuleInterfaces,
		(component) => component.behaviorRecords === true,
	);
}

/** Components with an `attach` in a `@for` row, or that render a component with one. */
export function componentsWithRowBehaviors(
	graph: Pick<SemanticGraphArtifact, 'componentEdges'>,
	rowAttachComponents: Iterable<string>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		rowAttachComponents,
		importedModuleInterfaces,
		(component) => component.rowBehaviors === true,
	);
}

/** Components with an `attach` or `onVisible` that calls one of their props, or that render a component with one. */
export function componentsWithBehaviorCallbacks(
	graph: Pick<SemanticGraphArtifact, 'componentEdges'>,
	callbackComponents: Iterable<string>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		callbackComponents,
		importedModuleInterfaces,
		(component) => component.behaviorCallbacks === true,
	);
}

/** Components that have an element with onBeforeUpdate, onAfterUpdate or onBeforeRemove themselves, or render a component that does. */
export function componentsWithUpdateMoments(
	graph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		graph.events.flatMap((event) =>
			event.componentName && isUpdateMomentEvent(event.eventName) ? [event.componentName] : [],
		),
		importedModuleInterfaces,
		(component) => component.updateMoments === true,
	);
}

/** Components with an async value the page asks its own address for after a save, or that render a component with one. */
export function componentsAskingPage(
	graph: Pick<SemanticGraphArtifact, 'graphBindings' | 'componentEdges' | 'sharedInstances' | 'composedSharedInstances'>,
	pageReloads: ReadonlyArray<{ readonly graphNodeId: string }>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	const reloads = new Set(pageReloads.map((reload) => reload.graphNodeId));
	const asking = graph.graphBindings.filter((binding) => binding.asksPage || reloads.has(binding.id));
	const definitions = new Set(asking.flatMap((binding) => binding.sharedDefinitionId ?? []));
	// A definition whose factory resolves one of these asks through it.
	for (const definitionId of definitions)
		for (const instance of graph.composedSharedInstances ?? [])
			if (instance.composedBy && instance.definitionId === definitionId) definitions.add(instance.composedBy);
	return componentsRenderingAny(
		graph,
		[
			...asking.flatMap((binding) => binding.componentName ?? []),
			...graph.sharedInstances.flatMap((instance) =>
				instance.componentName && definitions.has(instance.definitionId) ? [instance.componentName] : [],
			),
		],
		importedModuleInterfaces,
		(component) => component.asksPage === true,
	);
}

/** Components with a `@pending` themselves, or that render a component with one. */
export function componentsWithPendingArms(
	graph: Pick<SemanticGraphArtifact, 'markup' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		graph.markup.chunks.flatMap((chunk) =>
			chunk.componentName && chunk.slots.some((slot) => slot.kind === 'async' && slot.armTemplateIds.pending !== undefined)
				? [chunk.componentName]
				: [],
		),
		importedModuleInterfaces,
		(component) => component.pendingArms === true,
	);
}

/**
 * Where a @try with no `@pending` is waited for: `boundaryIds` holds the blocks around one, up to the nearest that shows
 * a `@pending`; `showing` those nearest ones; `components` those with one that no `@pending` of their own covers.
 */
export type InnerWaits = {
	readonly boundaryIds: ReadonlySet<string>;
	readonly showing: ReadonlySet<string>;
	readonly components: ReadonlySet<string>;
};

export function innerWaits(graph: SemanticGraphArtifact, importedModuleInterfaces: ImportedInterfaces): InnerWaits {
	const withPending = new Set(
		graph.markup.chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) =>
				slot.kind === 'async' && slot.armTemplateIds.pending !== undefined ? [slot.boundaryId] : [],
			),
		),
	);
	const boundaries = new Map(graph.asyncBoundaries.map((boundary) => [boundary.id, boundary]));
	const around = (id: string | undefined, arm: number | undefined) => {
		const ids: string[] = [];
		while (id !== undefined && !arm) {
			ids.push(id);
			if (withPending.has(id)) return { ids, showing: id };
			const boundary = boundaries.get(id);
			id = boundary?.parentBoundaryId;
			arm = boundary?.parentBoundaryArm;
		}
		return { ids, showing: undefined };
	};
	const runners = resolveBoundaryRunners(graph);
	const waiting = graph.asyncBoundaries
		.filter((boundary) => !withPending.has(boundary.id) && !runners.get(boundary.id)!.waitsOnNothing)
		.map((boundary) => ({
			componentName: boundary.componentName,
			...around(boundary.parentBoundaryId, boundary.parentBoundaryArm),
		}));
	const edges = graph.componentEdges.map((edge) => ({
		edge,
		...around(edge.asyncBoundaryId, edge.asyncBoundaryArm),
	}));
	const components = componentsRenderingAny(
		{ componentEdges: edges.flatMap(({ edge, showing }) => (showing === undefined ? [edge] : [])) },
		waiting.flatMap(({ componentName, showing }) => (componentName && showing === undefined ? [componentName] : [])),
		importedModuleInterfaces,
		(component) => component.blockingTry === true,
	);
	const held = [
		...waiting,
		...edges.filter(({ edge }) =>
			edge.importSource
				? importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource])?.blockingTry === true
				: components.has(edge.childComponentName),
		),
	];
	return {
		boundaryIds: new Set(held.flatMap(({ ids }) => ids)),
		showing: new Set(held.flatMap(({ showing }) => showing ?? [])),
		components,
	};
}

type BlockGraph = Pick<SemanticGraphArtifact, 'branchSites' | 'asyncBoundaries' | 'components' | 'componentEdges'>;

/** Components with an @if, @switch or @try themselves, or that render a component with one; a component nothing is known of may have one. */
export function componentsWithBlocks(
	graph: BlockGraph,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	const names = new Set(graph.components.map((component) => component.name));
	const unknown = graph.componentEdges.filter((edge) =>
		edge.importSource
			? !importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource])
			: !names.has(edge.childComponentName),
	);
	return componentsRenderingAny(
		graph,
		[
			...[...graph.branchSites, ...graph.asyncBoundaries].flatMap((block) => block.componentName ?? []),
			...unknown.map((edge) => edge.parentComponentName),
			...unknown.flatMap((edge) => (edge.importSource ? [] : [edge.childComponentName])),
		],
		importedModuleInterfaces,
		(component) => component.blocks === true,
	);
}

/** Whether this module places a component with an @if, @switch or @try, whose records then need the instance they belong to. */
export function placesComponentWithBlocks(
	graph: BlockGraph,
	importedModuleInterfaces: ImportedInterfaces,
): boolean {
	const holding = componentsWithBlocks(graph, importedModuleInterfaces);
	return graph.componentEdges.some((edge) => {
		if (!edge.importSource) return holding.has(edge.childComponentName);
		const child = importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource]);
		return !child || child.blocks === true;
	});
}

/** Components that carry an `overlay` mark themselves, or render a component that does. */
export function componentsWithOverlays(
	graph: Pick<SemanticGraphArtifact, 'overlays' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		graph.overlays.flatMap((overlay) => (overlay.componentName ? [overlay.componentName] : [])),
		importedModuleInterfaces,
		(component) => component.overlayRecords === true,
	);
}

/** Components that resolve a shared() instance outliving the page themselves, or render a component that does. */
export function componentsWithLiveShared(
	graph: Pick<SemanticGraphArtifact, 'sharedInstances' | 'sharedDefinitions' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	const live = new Set(
		graph.sharedDefinitions
			.filter((definition) => definition.scope !== 'subtree')
			.map((definition) => definition.id),
	);
	return componentsRenderingAny(
		graph,
		graph.sharedInstances.flatMap((instance) =>
			instance.componentName && live.has(instance.definitionId) ? [instance.componentName] : [],
		),
		importedModuleInterfaces,
		(component) => component.liveShared === true,
	);
}

/** Components that write a shared() instance's first value while they render, or that render a component that does. */
export function componentsSeedingShared(
	graph: SemanticGraphArtifact,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	return componentsRenderingAny(
		graph,
		[
			...graph.stateWrites.flatMap((write) => componentSharedSeedWrite(write, graph)?.componentName ?? []),
			...(graph.sharedCallbackBindings ?? []).map((binding) => binding.componentName),
		],
		importedModuleInterfaces,
		(component) => component.sharedSeeds === true,
	);
}

/** Whether a @try of this module holds a component that seeds a shared() instance, itself or through what it renders. */
export function asyncArmsSeedShared(
	graph: SemanticGraphArtifact,
	importedModuleInterfaces: ImportedInterfaces,
): boolean {
	const seeding = componentsSeedingShared(graph, importedModuleInterfaces);
	return graph.componentEdges.some(
		(edge) =>
			edge.asyncBoundaryId !== undefined &&
			(edge.importSource
				? importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource])?.sharedSeeds === true
				: seeding.has(edge.childComponentName)),
	);
}

/** Components whose served records can hold a shared() definition: a module writes all of its own, whoever reads them. */
export function componentsWithSharedRecords(
	graph: Pick<SemanticGraphArtifact, 'sharedDefinitions' | 'components' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	const names = new Set(graph.components.map((component) => component.name));
	return componentsRenderingAny(
		graph,
		graph.sharedDefinitions.length > 0
			? names
			: graph.componentEdges.flatMap((edge) =>
					(edge.importSource
						? importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource])
						: names.has(edge.childComponentName))
						? []
						: [edge.parentComponentName],
				),
		importedModuleInterfaces,
		(component) => component.holdsShared === true,
	);
}

/** Components that resolve a subtree-scoped shared() instance (a widget) themselves, or render a component that does. */
export function componentsWithWidgets(
	graph: Pick<SemanticGraphArtifact, 'sharedInstances' | 'sharedDefinitions' | 'componentEdges'>,
	importedModuleInterfaces: ImportedInterfaces,
): ReadonlySet<string> {
	const widgets = new Set(
		graph.sharedDefinitions
			.filter((definition) => definition.scope === 'subtree')
			.map((definition) => definition.id),
	);
	return componentsRenderingAny(
		graph,
		graph.sharedInstances.flatMap((instance) =>
			instance.componentName && widgets.has(instance.definitionId) ? [instance.componentName] : [],
		),
		importedModuleInterfaces,
		(component) => component.widgets === true,
	);
}
