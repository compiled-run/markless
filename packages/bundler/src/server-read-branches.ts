import { PROTOCOL_PROP_GRAPH_NODE_PREFIX, PROTOCOL_PROPS_GRAPH_NODE_ID } from '@markless/serializer';
import {
	propDecidedArm,
	serverKnownValue,
	type CompileTsrxModuleResult,
	type KnownPropValue,
	type SemanticBranchSite,
	type SemanticGraphBinding,
	type SemanticMarkupSlot,
	type PageAddressProp,
	type PageReload,
	type SemanticComponentEdge,
	type SemanticComponentPropBinding,
	type ServerKnownComputed,
} from '@markless/compiler';

export const SERVER_READ_IN_BROWSER_BRANCH = 'MARKLESS_SERVER_READ_IN_BROWSER_BRANCH';

/** What the browser can change behind a value: its own state, state of a shared() definition, or a prop its callers pass. */
export type BrowserInputs = {
	readonly states: ReadonlyArray<string>;
	readonly shared: ReadonlyArray<{ readonly name: string; readonly definitionId: string }>;
	readonly props: ReadonlyArray<string>;
};

/** One @if, @switch or @for around a place in markup, and what decides whether that place shows. */
export type BranchGate = BrowserInputs & {
	readonly construct: string;
	readonly position?: { readonly line: number; readonly column: number };
	/** The arm the place sits in, and the site's test with each state written as the value it starts with. */
	readonly start?: Pick<SemanticBranchSite, 'kind' | 'armCount' | 'propTest' | 'armTests'> & { readonly arm: number };
};

export type PassedInputs = BrowserInputs & { readonly start?: { readonly value: unknown } };

/**
 * Where a prop's value comes from at one call site. `known`: a constant, or values read from `props` of the component
 * that passes it and from loaded values, through `computed`.
 */
export type HandedProp =
	| { readonly kind: 'known'; readonly props?: ReadonlyArray<string>; readonly computed?: ReadonlyArray<ServerKnownComputed> }
	| { readonly kind: 'changes' | 'untraced'; readonly source: string };

const CONSTANT: HandedProp = { kind: 'known' };

export type ModuleServerReads = {
	/** Async values the page asks its own address for, with the branches around each @try that shows one. */
	readonly reads: ReadonlyArray<{
		readonly componentName: string;
		readonly name: string;
		readonly graphNodeId: string;
		readonly needs?: PageReload['needs'];
		readonly shownIn: ReadonlyArray<ReadonlyArray<BranchGate>>;
	}>;
	/** The same for values of a shared() definition, one entry per component that shows one: together they decide whether a page loads it. */
	readonly sharedReads: ReadonlyArray<{
		readonly componentName: string;
		readonly name: string;
		readonly definitionName: string;
		readonly graphNodeId: string;
		readonly shownIn: ReadonlyArray<ReadonlyArray<BranchGate>>;
	}>;
	/** The component the host renders as a page, and the props it derives from the page address alone. */
	readonly page?: { readonly componentName: string; readonly addressProps: ReadonlyArray<string> };
	/** Per component edge, every prop it passes that is not a constant; `*` stands for a spread. */
	readonly handed: Readonly<Record<string, Readonly<Record<string, HandedProp>>>>;
	readonly edgeGates: Readonly<Record<string, ReadonlyArray<BranchGate>>>;
	/** Per component edge, the props whose value the browser can change; `*` stands for a spread. */
	readonly passed: Readonly<Record<string, Readonly<Record<string, PassedInputs>>>>;
	/** The shared() definitions code of this module writes after the page is shown. */
	readonly sharedWrites: ReadonlyArray<string>;
};

export type GateVerdict = 'starts-open' | 'server-decides' | 'browser-opens';

type Graph = CompileTsrxModuleResult['semanticGraph'];

const NOTHING: BrowserInputs = { states: [], shared: [], props: [] };
const hasInputs = (inputs: BrowserInputs) =>
	inputs.states.length + inputs.shared.length + inputs.props.length > 0;

export function moduleServerReads(
	compiled: CompileTsrxModuleResult,
	source: string,
	pageAddressProps: ReadonlyArray<PageAddressProp> = [],
): ModuleServerReads {
	const graph = compiled.semanticGraph;
	const inputsOf = browserInputsReader(graph);
	const place = (span: { readonly start: number } | undefined) => {
		if (!span) return {};
		const before = source.slice(0, span.start);
		return { position: { line: before.split('\n').length, column: span.start - before.lastIndexOf('\n') } };
	};
	const bindings = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	// Whether code that runs while the page renders writes a state behind this value, so its constant start proves nothing.
	const renderWrites = (graphNodeId: string, seen = new Set<string>()): boolean => {
		const binding = bindings.get(graphNodeId);
		if (!binding || seen.has(graphNodeId)) return false;
		seen.add(graphNodeId);
		return binding.kind === 'state'
			? writtenInRender(graph, binding)
			: (binding.dependencies ?? []).some((next) => renderWrites(next.graphNodeId, seen));
	};
	const chunks = new Map(graph.markup.chunks.map((chunk) => [chunk.id, chunk]));
	const branches = new Map(compiled.renderData.branches.map((branch) => [branch.branchSiteId, branch]));
	const boundaryGates = new Map<string, ReadonlyArray<BranchGate>>();
	const boundaryComponents = new Map<string, string>();
	let visited = '';
	const edgeGates: Record<string, ReadonlyArray<BranchGate>> = {};

	const branchGate = (siteId: string, arm: number): BranchGate => {
		const site = graph.branchSites.find((candidate) => candidate.id === siteId);
		const testReads = branches.get(siteId)?.testReads ?? [];
		const inputs = joined(testReads.map((read) => inputsOf(read.graphNodeId, read.path)));
		const propTest = testReads.some((read) => renderWrites(read.graphNodeId)) ? undefined : (site?.startTest ?? site?.propTest);
		return {
			...inputs,
			construct: `${site?.kind === 'switch' ? '@switch' : '@if'} (${site?.testSource ?? ''})`,
			...place(site?.keywordSpan),
			...(site && propTest && {
				start: { kind: site.kind, armCount: site.armCount, armTests: site.armTests, propTest, arm },
			}),
		};
	};
	const repeatGate = (repeatId: string): BranchGate => {
		const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
		return {
			...(repeat?.collectionGraphNodeId
				? inputsOf(repeat.collectionGraphNodeId, repeat.collectionPath)
				: NOTHING),
			construct: `@for (${repeat ? `${repeat.itemPattern ?? repeat.itemName} of ${repeat.collectionSource}` : ''})`,
		};
	};
	const visit = (chunkId: string | undefined, gates: ReadonlyArray<BranchGate>): void => {
		for (const slot of (chunkId && chunks.get(chunkId)?.slots) || []) visitSlot(slot, gates);
	};
	const visitSlot = (slot: SemanticMarkupSlot, gates: ReadonlyArray<BranchGate>): void => {
		switch (slot.kind) {
			case 'branch':
				slot.armTemplateIds.forEach((armId, arm) => visit(armId, [...gates, branchGate(slot.branchSiteId, arm)]));
				return;
			case 'repeat': {
				const inside = [...gates, repeatGate(slot.repeatId)];
				visit(slot.rowTemplateId, inside);
				visit(slot.emptyTemplateId, inside);
				return;
			}
			case 'async':
				boundaryGates.set(slot.boundaryId, gates);
				boundaryComponents.set(slot.boundaryId, visited);
				visit(slot.armTemplateIds.try, gates);
				for (const [armId, construct] of [
					[slot.armTemplateIds.pending, '@pending'],
					[slot.armTemplateIds.catch, '@catch'],
				] as const)
					visit(armId, [...gates, { ...NOTHING, construct }]);
				return;
			case 'child-component':
				if (gates.some(hasInputs)) edgeGates[slot.componentEdgeId] = gates;
				visit(slot.projectionChunkId, gates);
				return;
			case 'dynamic-host':
				visit(slot.childChunkId, gates);
				return;
			default:
		}
	};
	for (const component of graph.components) {
		visited = component.name;
		visit(`template:${component.name}`, []);
	}

	const waitsOn = (graphNodeId: string, wanted: string, seen = new Set<string>()): boolean => {
		if (graphNodeId === wanted) return true;
		if (seen.has(graphNodeId)) return false;
		seen.add(graphNodeId);
		return (bindings.get(graphNodeId)?.dependencies ?? []).some((next) => waitsOn(next.graphNodeId, wanted, seen));
	};
	const pageComponent = graph.components.find((component) =>
		pageAddressProps.some(({ exportName }) => exportName === component.exportName),
	);
	const page = pageComponent && {
		componentName: pageComponent.name,
		addressProps: pageAddressProps.flatMap(({ exportName, propName }) =>
			exportName === pageComponent.exportName ? [propName] : [],
		),
	};
	const { pageReloads } = compiled.serverModuleReach;
	const shownIn = (graphNodeId: string, componentName?: string) =>
		compiled.payloadArena.view.asyncBoundaries.flatMap((boundary) => {
			const gates = boundaryGates.get(boundary.id);
			return gates &&
				(componentName === undefined || boundaryComponents.get(boundary.id) === componentName) &&
				boundary.asyncReads.some((read) => waitsOn(read.graphNodeId, graphNodeId))
				? [gates]
				: [];
		});
	const reloads = new Set(pageReloads.map((reload) => reload.graphNodeId));
	const definitionNames = new Map(
		[...(graph.composedSharedInstances ?? []), ...graph.sharedInstances].map((instance) => [instance.definitionId, instance.definitionName]),
	);
	return {
		reads: pageReloads.flatMap(({ graphNodeId, needs }) => {
			const binding = bindings.get(graphNodeId);
			if (!binding?.componentName) return [];
			return [{ componentName: binding.componentName, name: binding.name, graphNodeId, ...(needs && { needs }), shownIn: shownIn(graphNodeId) }];
		}),
		sharedReads: graph.graphBindings.flatMap((binding) => {
			const { id, name, sharedDefinitionId } = binding;
			if (!sharedDefinitionId || !(binding.asksPage || reloads.has(id))) return [];
			return graph.components.flatMap((component) => {
				const places = shownIn(id, component.name);
				return places.length > 0
					? [{ componentName: component.name, name, definitionName: definitionNames.get(sharedDefinitionId) ?? sharedDefinitionId, graphNodeId: id, shownIn: places }]
					: [];
			});
		}),
		...(page && { page }),
		handed: Object.fromEntries(
			graph.componentEdges.flatMap((edge) => {
				const handed = edge.props.flatMap((prop): Array<[string, HandedProp]> => {
					const value = handedProp(graph, edge, prop);
					return value === CONSTANT ? [] : [[prop.kind === 'spread' ? '*' : prop.name, value]];
				});
				return handed.length > 0 ? [[edge.id, Object.fromEntries(handed)]] : [];
			}),
		),
		edgeGates,
		passed: Object.fromEntries(
			graph.componentEdges.flatMap((edge) => {
				const props = edge.props.flatMap((prop): Array<[string, PassedInputs]> => {
					if (prop.kind !== 'graph-reference' && prop.kind !== 'spread') return [];
					const inputs = inputsOf(prop.graphNodeId, prop.path);
					const binding = bindings.get(prop.graphNodeId);
					const start = prop.kind === 'graph-reference' && binding ? startValue(graph, binding, prop.path) : undefined;
					return hasInputs(inputs)
						? [[prop.kind === 'spread' ? '*' : prop.name, { ...inputs, ...(start && { start }) }]]
						: [];
				});
				return props.length > 0 ? [[edge.id, Object.fromEntries(props)]] : [];
			}),
		),
		sharedWrites: sharedWritesOf(graph),
	};
}

function handedProp(graph: Graph, edge: SemanticComponentEdge, prop: SemanticComponentPropBinding): HandedProp {
	const traced = (graphNodeId: string, path: ReadonlyArray<string>): HandedProp => {
		const value = serverKnownValue(graph, graphNodeId, path, true);
		return value.kind === 'known' ? value : { kind: value.kind, source: prop.source };
	};
	if (prop.kind === 'serializable') return CONSTANT;
	if (prop.kind === 'spread' && prop.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID && prop.path.length === 0)
		return { kind: 'known', props: ['*'] };
	if (prop.kind === 'graph-reference' || prop.kind === 'spread') return traced(prop.graphNodeId, prop.path);
	if (prop.kind !== 'opaque') return { kind: 'untraced', source: prop.source };
	if (prop.buildTimeValue) return CONSTANT;
	if (prop.fixedReads) {
		const { dependencies, functionSource, writtenAt } = prop.fixedReads;
		const inputs = dependencies.map((read) => traced(read.graphNodeId, read.path));
		return joinHanded(inputs, {
			name: prop.name,
			functionSource,
			writtenAt,
			inputNames: dependencies.map((read) => read.local.name),
		});
	}
	const lists: HandedProp[] = [];
	for (
		let repeatId = edge.keyedRepeatScopeIds?.includes(prop.rowRead?.repeatId ?? '') ? prop.rowRead?.repeatId : undefined;
		repeatId !== undefined;
	) {
		const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
		if (!repeat?.collectionGraphNodeId && !repeat?.enclosingItemPath) return { kind: 'untraced', source: prop.source };
		if (repeat.collectionGraphNodeId) lists.push(traced(repeat.collectionGraphNodeId, repeat.collectionPath));
		repeatId = repeat.enclosingRepeatId;
	}
	return lists.length > 0 ? joinHanded(lists) : { kind: 'untraced', source: prop.source };
}

function joinHanded(parts: ReadonlyArray<HandedProp>, through?: ServerKnownComputed): HandedProp {
	const props = new Set<string>();
	const computed = through ? [through] : [];
	for (const part of parts) {
		if (part.kind !== 'known') return part;
		for (const name of part.props ?? []) props.add(name);
		computed.push(...(part.computed ?? []));
	}
	return { kind: 'known', props: [...props], computed };
}

// A state's value in every load: a constant start that nothing writes while the page renders.
function startValue(
	graph: Graph,
	binding: SemanticGraphBinding,
	path: ReadonlyArray<string>,
): { readonly value: unknown } | undefined {
	if (binding.kind !== 'state' || !binding.initialValueKnown || path.length > 0) return undefined;
	return writtenInRender(graph, binding) ? undefined : { value: binding.initialValue };
}

const writtenInRender = (graph: Graph, binding: SemanticGraphBinding) =>
	graph.stateWrites.some((write) => write.writeScope === 'component' && writesTo(write, binding));

type Write = Graph['stateWrites'][number];
const rootOf = (path: string) => path.split(/[.[?]/, 1)[0];

function writesTo(write: Write, binding: SemanticGraphBinding): boolean {
	if (write.sharedDefinitionId !== binding.sharedDefinitionId) return false;
	if (write.componentName !== undefined && write.componentName !== binding.componentName) return false;
	const { through } = write;
	if (through?.kind === 'path') return rootOf(through.target) === binding.name;
	if (through?.kind === 'element') return rootOf(through.collection) === binding.name;
	// A write through a local or a row item the analysis cannot name may land in any object the component holds.
	if (through || write.rowRepeatId) return binding.valueKind !== 'scalar';
	return rootOf(write.target) === binding.name;
}

const afterShown = (write: Write) => write.writeScope !== 'component' && write.writeScope !== 'module';

function sharedWritesOf(graph: Graph): string[] {
	const instances = [...graph.sharedInstances, ...(graph.composedSharedInstances ?? [])];
	return [
		...new Set(
			graph.stateWrites.filter(afterShown).flatMap((write) => [
				...(write.sharedDefinitionId ? [write.sharedDefinitionId] : []),
				...instances.flatMap((instance) =>
					instance.localName === rootOf(write.target) &&
					(write.componentName === undefined || instance.componentName === write.componentName)
						? [instance.definitionId]
						: [],
				),
			]),
		),
	];
}

// A loaded value, the page address, a storage() value (its cookie travels with the request) and the request are the
// server's to decide: a load of the page with this visitor's cookies answers them all.
function browserInputsReader(graph: Graph) {
	const bindings = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const definitionNames = new Map(
		graph.sharedInstances.map((instance) => [instance.definitionId, instance.definitionName]),
	);
	const inputsOf = (graphNodeId: string, path: ReadonlyArray<string>, seen = new Set<string>()): BrowserInputs => {
		if (graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID) return { ...NOTHING, props: [path[0] ?? '*'] };
		if (graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX))
			return { ...NOTHING, props: [graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length)] };
		const binding = bindings.get(graphNodeId);
		if (!binding || seen.has(graphNodeId)) return NOTHING;
		seen.add(graphNodeId);
		if (binding.kind === 'computed')
			return joined(
				(binding.dependencies ?? [])
					.filter((dependency) => !('armGuard' in dependency && dependency.armGuard))
					.map((dependency) => inputsOf(dependency.graphNodeId, dependency.path, seen)),
			);
		if (binding.kind !== 'state' || binding.storage) return NOTHING;
		if (binding.sharedDefinitionId)
			return {
				...NOTHING,
				shared: [
					{
						name: [definitionNames.get(binding.sharedDefinitionId) ?? binding.name, ...path].join('.'),
						definitionId: binding.sharedDefinitionId,
					},
				],
			};
		return graph.stateWrites.some((write) => afterShown(write) && writesTo(write, binding))
			? { ...NOTHING, states: [binding.name] }
			: NOTHING;
	};
	return (graphNodeId: string, path: ReadonlyArray<string>) => inputsOf(graphNodeId, path);
}

function joined(all: ReadonlyArray<BrowserInputs>): BrowserInputs {
	return {
		states: [...new Set(all.flatMap((inputs) => inputs.states))],
		shared: all.flatMap((inputs) => inputs.shared),
		props: [...new Set(all.flatMap((inputs) => inputs.props))],
	};
}

/** Whether a load of the page shows what sits behind this gate, given what one caller passes and what the browser can change. */
export function gateVerdict(
	gate: BranchGate,
	browserChanges: boolean,
	prop: (path: ReadonlyArray<string>) => KnownPropValue,
): GateVerdict {
	if (gate.start && propDecidedArm(gate.start, prop) === gate.start.arm) return 'starts-open';
	return browserChanges ? 'browser-opens' : 'server-decides';
}

/** A branch only the browser opens, and what it changes to open it. */
export type OpenedGate = { readonly gate: BranchGate; readonly changes: string };

/** An opened branch, the component whose markup holds it, and the one it renders when the read is further down. */
export type GateFound = OpenedGate & {
	readonly gateSource: string;
	readonly gateComponent: string;
	readonly renders?: string;
};

export function serverReadBranchMessage(input: {
	readonly source: string;
	readonly componentName: string;
	/** The shared() definition that holds the value: one place that shows it with the page gives it to every other. */
	readonly definitionName?: string;
	readonly name: string;
	readonly places: ReadonlyArray<GateFound>;
}): string {
	const owner = input.definitionName ? `shared() \`${input.definitionName}\`, used in ${input.source},` : `<${input.componentName}> in ${input.source}`;
	const told = input.places.map(({ gate, changes, gateSource, gateComponent, renders }) => {
		const at = gate.position ? `${gateSource}:${gate.position.line}:${gate.position.column}` : gateSource;
		const keyword = gate.construct.split(' ', 1)[0]!;
		const shows = renders
			? `<${gateComponent}> renders <${renders}> only inside ${gate.construct}`
			: `its @try is only inside ${gate.construct}`;
		const fix = renders
			? `Render <${renders}> outside the ${keyword} and hide it with an attribute, or read the value in <${gateComponent}> with the @try around the ${keyword}`
			: `Put the @try around the ${keyword}, so the page loads the value`;
		return { at, shows, changes, fix };
	});
	const [{ at, shows, changes, fix }] = told as [(typeof told)[number]];
	if (told.length === 1)
		return `${SERVER_READ_IN_BROWSER_BRANCH}: ${at}: the async computed "${input.name}" of ${owner} reads server code, and ${shows}, which shows it only after ${changes}. The page asks the server for this value, and the server answers only what a load of the page shows, so here it would always fail. ${fix}. If not every visitor may see the value, check that in the code that reads it.`;
	const places = told.map((each) => `\n  - ${each.at}: ${each.shows}, which shows it only after ${each.changes}. ${each.fix}.`).join('');
	return `${SERVER_READ_IN_BROWSER_BRANCH}: ${at}: the async computed "${input.name}" of ${owner} reads server code, and it is behind ${told.length} branches that only the browser opens. The page asks the server for this value, and the server answers only what a load of the page shows, so here it would always fail. ${input.definitionName ? 'Fix one of them' : 'Fix every one'}:${places}\nIf not every visitor may see the value, check that in the code that reads it.`;
}
