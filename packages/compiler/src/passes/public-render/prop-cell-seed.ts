import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import type { PublicRenderModuleInput } from '../../artifacts.ts';
import type { FunctionNode } from '../../ast/nodes.ts';
import { authoredExpressionReads } from '../row-mint.ts';
import { rowBoundNames } from '../semantic-graph/repeat-item-binding.ts';
import { slotChunkIds } from '../semantic-graph/slot-chunks.ts';
import { callerOpenedBranches } from '../symbol-modules.ts';
import { componentDeriveGraphNodeIds, computedDependencyEdges } from './derive-set.ts';
import { guardPropReads } from './guard-prop-reads.ts';
import { PROJECTION_PROP_NAME } from './shared-seed-pass.ts';
import { componentPropCellId } from './shared.ts';
import { staticRowRepeats } from './static-rows.ts';

/**
 * A prop cell the served payload has to carry, and which of its properties.
 * `keys` names the properties the bag must hold; `null` marks a cell that IS one
 * destructured prop. `deriveKeys` names properties only a resume-time derive
 * reads, carried when their value is data the serializer encodes, narrowed to
 * `derivePaths` when the derives read only some of it; `scalarKeys`
 * is projected children a derive reads, carried only as a scalar, since markup
 * is already in the served HTML. `rowKeys` names properties a minted row's slots
 * or a behavior's inputs read, carried whatever their value. `staticRowKeys` are
 * row keys only a static-row repeat reads, left out where the caller fixed them;
 * `staticRowDerives` names the derive keys only rows of such repeats read, with the
 * collections that all have to be fixed before one is left out.
 * An arm or derive key is dropped when the composer routes it to its own node,
 * which then carries it.
 */
export type SsrPropCellSeed = {
	readonly graphNodeId: string;
	readonly keys: ReadonlyArray<string> | null;
	readonly scalarKeys?: ReadonlyArray<string>;
	readonly deriveKeys?: ReadonlyArray<string>;
	readonly derivePaths?: Readonly<Record<string, ReadonlyArray<ReadonlyArray<string>>>>;
	readonly rowKeys?: ReadonlyArray<string>;
	readonly staticRowKeys?: ReadonlyArray<string>;
	readonly staticRowDerives?: Readonly<Record<string, ReadonlyArray<string>>>;
};

type PropRead = {
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
};

// The prop reads a browser flip or arm render makes to rebuild this component's
// arms, in text or attributes — an arm showing projected `children` is the common one.
function armRebuildPropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead> {
	return input.renderData.chunks.flatMap((chunk) =>
		chunk.componentName !== componentName ||
		(chunk.kind !== 'branch-arm' && chunk.kind !== 'async-arm')
			? []
			: chunk.slots.flatMap((slot) =>
					(slot.kind === 'text' || slot.kind === 'attribute') &&
					slot.residue.kind === 'graph-read'
						? [{ graphNodeId: slot.residue.graphNodeId, path: slot.residue.path }]
						: [],
				),
	);
}

/**
 * The prop reads this component's resume-time derives make. A sync `computed()`
 * re-derives in the browser off the graph, so a part whose only motion is
 * `computed(() => shared.value === value)` has no arm to rebuild yet still needs
 * `value` in the payload, or the derive reads `undefined` forever after resume.
 */
function derivePropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead> {
	const reachable = new Set(componentDeriveGraphNodeIds(input, componentName));
	// A text or attribute that joins a prop with state re-derives from the prop cell on the first write.
	const hosts = new Set(
		input.renderData.chunks.flatMap((chunk) =>
			chunk.componentName === componentName ? chunk.hosts.map((host) => host.hostNodeId) : [],
		),
	);
	const edges = computedDependencyEdges(input);
	const queue = input.protocolView.domUpdates.flatMap((update) =>
		hosts.has(update.hostNodeId) ? [update.graphNodeId] : [],
	);
	// Text this component puts straight into another one is written there, but re-derives from here.
	for (const { parentComponentName, children } of input.semanticGraph.componentEdges)
		if (parentComponentName === componentName)
			for (const text of [children.text, ...(children.markedTexts ?? [])]) if (text) queue.push(text.graphNodeId);
	while (queue.length > 0) {
		const id = queue.pop()!;
		if (!edges.has(id) || reachable.has(id)) continue;
		reachable.add(id);
		queue.push(...(edges.get(id) ?? []));
	}
	const rootComponentName = input.renderData.root?.componentName;
	// An async recipe runs again in the browser whenever a dependency moves, and reads every prop it read before.
	const asyncRecipes = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.kind === 'computed' &&
			binding.async &&
			(binding.componentName ?? rootComponentName) === componentName
				? [binding.id]
				: [],
		),
	);
	return input.protocolState.computed.flatMap((computed) =>
		(
			computed.async
				? !asyncRecipes.has(computed.graphNodeId)
				: computed.deriveSymbolId === undefined || !reachable.has(computed.graphNodeId)
		)
			? []
			: (computed.dependencies ?? []).map((dependency) => ({
					graphNodeId: dependency.graphNodeId,
					path: dependency.path,
				})),
	);
}

// A row or @empty arm the browser builds fills its template's plain prop slots from the bag, unless the caller routes the prop live.
function rowSlotPropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead> {
	const owned = new Set(
		input.renderData.chunks.flatMap((chunk) =>
			chunk.componentName === componentName
				? chunk.slots.flatMap((slot) => (slot.kind === 'repeat' ? [slot.repeatId] : []))
				: [],
		),
	);
	return (input.protocolView.keyedRepeats ?? []).flatMap((repeat) => {
		if (!owned.has(repeat.id)) return [];
		const branches = repeat.rowTemplate?.branchSlots ?? [];
		const slots = [repeat.rowTemplate, repeat.emptyArm, ...branches.flatMap((branch) => branch.arms)].flatMap(
			(markup) => [...(markup?.textSlots ?? []), ...(markup?.attributeSlots ?? [])],
		);
		return [...branches, ...slots].flatMap((slot) =>
			'graphNodeId' in slot ? [{ graphNodeId: slot.graphNodeId, path: slot.graphPath }] : [],
		);
	});
}

// What a row holding a component reads of its owner's props when the browser draws it, by the repeat that draws it.
function drawnRowPropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead & { readonly repeatId: string }> {
	const chunks = new Map(input.renderData.chunks.map((chunk) => [chunk.id, chunk]));
	const graph = input.semanticGraph;
	return (input.protocolView.keyedRepeats ?? []).flatMap((record) => {
		const rowChunkId = input.renderData.repeats.find((entry) => entry.repeatId === record.id)?.rowChunkId;
		if (!record.rowComponent || !rowChunkId || chunks.get(rowChunkId)?.componentName !== componentName) return [];
		const reads: PropRead[] = [];
		const walk = (chunkId: string, rowNames: ReadonlySet<string>): void => {
			const authored = (source: string | undefined) => {
				if (source) reads.push(...(authoredExpressionReads(source, graph, componentName, rowNames) ?? []));
			};
			for (const slot of chunks.get(chunkId)?.slots ?? []) {
				let names = rowNames;
				if (slot.kind === 'text' || slot.kind === 'attribute') {
					if (slot.residue.kind === 'graph-read') reads.push(slot.residue);
					else if (slot.residue.kind === 'authored-expression') authored(slot.residue.source);
				} else if (slot.kind === 'child-component') {
					for (const prop of graph.componentEdges.find((edge) => edge.id === slot.componentEdgeId)?.props ?? []) {
						if (prop.kind === 'graph-reference') reads.push(prop);
						else if (prop.kind === 'opaque') authored(prop.source);
					}
				} else if (slot.kind === 'branch') {
					const site = graph.branchSites.find((candidate) => candidate.id === slot.branchSiteId);
					if (site?.testComputedGraphNodeId) reads.push({ graphNodeId: site.testComputedGraphNodeId, path: [] });
					else authored(site?.testSource);
				} else if (slot.kind === 'repeat') {
					const nested = graph.keyedRepeats.find((candidate) => candidate.id === slot.repeatId);
					authored(nested?.collectionSource);
					names = new Set([...rowNames, ...rowBoundNames(nested)]);
				}
				for (const id of slotChunkIds(slot)) walk(id, names);
			}
		};
		walk(rowChunkId, new Set(rowBoundNames(graph.keyedRepeats.find((repeat) => repeat.id === record.id))));
		return reads.flatMap((read) => computedPropReads(input, read)).map((read) => ({ ...read, repeatId: record.id }));
	});
}

// The prop reads behind a read: itself, or what the sync computeds under it read.
function computedPropReads(
	input: PublicRenderModuleInput,
	read: PropRead,
	seen = new Set<string>(),
): ReadonlyArray<PropRead> {
	if (read.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)) return [read];
	if (seen.has(read.graphNodeId)) return [];
	seen.add(read.graphNodeId);
	const computed = input.protocolState.computed.find((candidate) => candidate.graphNodeId === read.graphNodeId);
	return computed && !computed.async
		? (computed.dependencies ?? []).flatMap((dependency) => computedPropReads(input, dependency, seen))
		: [];
}

// The props an arm rendered in the browser hands its components and lists, none of which that render is given again.
function openedArmPropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead> {
	return callerOpenedBranches(input).armChunks.flatMap((chunk) =>
		chunk.componentName !== componentName
			? []
			: chunk.slots.flatMap((slot): ReadonlyArray<PropRead> => {
					if (slot.kind === 'repeat') {
						const repeat = input.renderData.repeats.find((candidate) => candidate.repeatId === slot.repeatId);
						return repeat?.collectionGraphNodeId
							? [{ graphNodeId: repeat.collectionGraphNodeId, path: repeat.collectionPath }]
							: [];
					}
					if (slot.kind !== 'child-component') return [];
					const edge = input.semanticGraph.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
					return (edge?.props ?? []).flatMap((prop) => (prop.kind === 'graph-reference' ? [prop] : []));
				}),
	);
}

// Forwarding a prop to a child whose tree reads it back: the child drops its copy once
// this component routes the prop live, so this component's own bag has to carry it.
function forwardedDerivePropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead> {
	const derived = moduleDerivedProps(input);
	return input.semanticGraph.componentEdges.flatMap((edge) =>
		edge.parentComponentName === componentName ? edgeForwardedReads(input, edge, derived) : [],
	);
}

// Each prop's read paths below the prop, as the child's derives read it; an empty path reads it whole.
type DerivedProps = ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>>;

function edgeForwardedReads(
	input: PublicRenderModuleInput,
	edge: PublicRenderModuleInput['semanticGraph']['componentEdges'][number],
	derived: ReadonlyMap<string, DerivedProps>,
): ReadonlyArray<PropRead> {
	const child = childDerivedProps(input, edge, derived);
	if (!child) return [];
	// A component that places itself again reads its prop at every depth, so it forwards the prop whole.
	const recursive =
		edge.importSource === undefined &&
		reachesComponent(input, edge.childComponentName, edge.parentComponentName);
	return edge.props.flatMap((prop) => {
		const paths =
			prop.kind === 'graph-reference' &&
			prop.graphBindingKind === 'prop' &&
			child.get(prop.name);
		if (!paths) return [];
		return (recursive ? [[]] : paths).map((rest) => ({
			graphNodeId: prop.graphNodeId,
			path: [...prop.path, ...rest],
		}));
	});
}

function childDerivedProps(
	input: PublicRenderModuleInput,
	edge: PublicRenderModuleInput['semanticGraph']['componentEdges'][number],
	derived: ReadonlyMap<string, DerivedProps>,
): DerivedProps | undefined {
	return edge.importSource === undefined
		? derived.get(edge.childComponentName)
		: importedDerivedProps(
				input.source.importedModuleInterfaces?.[
					edge.importSource
				]?.render.components.find(
					(component) => component.componentName === edge.childComponentName,
				),
			);
}

/** The computeds handed to a child that reads the prop back before anything they read is written. */
export function readBackComputedPropGraphNodeIds(input: PublicRenderModuleInput): ReadonlyArray<string> {
	const derived = moduleDerivedProps(input);
	return input.semanticGraph.componentEdges.flatMap((edge) =>
		edge.props.flatMap((prop) =>
			prop.kind === 'graph-reference' &&
			prop.graphBindingKind === 'computed' &&
			childDerivedProps(input, edge, derived)?.has(prop.name)
				? [prop.graphNodeId]
				: [],
		),
	);
}

function importedDerivedProps(
	component:
		| {
				readonly derivedProps?: ReadonlyArray<string>;
				readonly derivedPropPaths?: Readonly<
					Record<string, ReadonlyArray<ReadonlyArray<string>>>
				>;
		  }
		| undefined,
): DerivedProps | undefined {
	return component?.derivedProps
		? new Map(
				component.derivedProps.map((key) => [
					key,
					component.derivedPropPaths && Object.hasOwn(component.derivedPropPaths, key)
						? component.derivedPropPaths[key]!
						: [[]],
				]),
			)
		: undefined;
}

function reachesComponent(input: PublicRenderModuleInput, from: string, to: string): boolean {
	const seen = new Set<string>();
	const queue = [from];
	while (queue.length > 0) {
		const name = queue.pop()!;
		if (name === to) return true;
		if (seen.has(name)) continue;
		seen.add(name);
		for (const edge of input.semanticGraph.componentEdges)
			if (edge.importSource === undefined && edge.parentComponentName === name)
				queue.push(edge.childComponentName);
	}
	return false;
}

/**
 * The props a browser read takes back out of a component's bag after resume (an
 * arm rebuild or a derive, in its own tree or one it forwards them into), each
 * with the paths below it those reads take. Published on the module interface so
 * a module routing its own prop into this component carries it, narrowed the
 * same way; the component then drops its own copy.
 */
export function derivedProps(input: PublicRenderModuleInput, componentName: string): DerivedProps {
	return moduleDerivedProps(input).get(componentName) ?? new Map();
}

const derivedPropsByModule = new WeakMap<
	PublicRenderModuleInput,
	ReadonlyMap<string, DerivedProps>
>();

// Grown to a fixpoint over the module's edges, so each component is analyzed once whatever the shape of its tree.
function moduleDerivedProps(input: PublicRenderModuleInput): ReadonlyMap<string, DerivedProps> {
	const cached = derivedPropsByModule.get(input);
	if (cached) return cached;
	const names = new Set([
		...input.semanticGraph.components.map((component) => component.name),
		...input.semanticGraph.componentEdges.map((edge) => edge.parentComponentName),
	]);
	const derived = new Map<string, Map<string, Array<ReadonlyArray<string>>>>();
	const add = (componentName: string, reads: ReadonlyArray<PropRead>): boolean => {
		const props = derived.get(componentName)!;
		let grew = false;
		for (const { graphNodeId, path } of reads) {
			const [key, ...rest] = path;
			if (graphNodeId !== PROTOCOL_PROPS_GRAPH_NODE_ID || !key) continue;
			const paths = props.get(key) ?? [];
			if (!props.has(key)) props.set(key, paths);
			if (readsWhole(paths) || paths.some((known) => samePath(known, rest))) continue;
			paths.push(rest);
			grew = true;
		}
		return grew;
	};
	for (const componentName of names) {
		derived.set(componentName, new Map());
		add(componentName, [
			...armRebuildPropReads(input, componentName),
			...derivePropReads(input, componentName),
			...rowSlotPropReads(input, componentName),
			...drawnRowPropReads(input, componentName),
			...openedArmPropReads(input, componentName),
			...collectionPropReads(input, componentName),
			...guardPropReads(input, componentName),
		]);
	}
	for (let grew = true; grew;) {
		grew = false;
		for (const edge of input.semanticGraph.componentEdges)
			if (
				derived.has(edge.parentComponentName) &&
				add(edge.parentComponentName, edgeForwardedReads(input, edge, derived))
			)
				grew = true;
	}
	derivedPropsByModule.set(input, derived);
	return derived;
}

function readsWhole(paths: ReadonlyArray<ReadonlyArray<string>>): boolean {
	return paths.some((path) => path.length === 0);
}

function samePath(left: ReadonlyArray<string>, right: ReadonlyArray<string>): boolean {
	return left.length === right.length && left.every((key, index) => key === right[index]);
}

function propKey(read: PropRead): string | undefined {
	return read.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID
		? read.path[0]
		: read.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)
			? read.graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length)
			: undefined;
}

// The props a row template's expressions read, its @if tests and arms included, for a row minted later.
function rowExpressionPropKeys(input: PublicRenderModuleInput, componentName: string): Set<string> {
	const keys = (input.protocolView.keyedRepeats ?? []).flatMap(({ rowTemplate: template }) =>
		template?.componentName !== componentName
			? []
			: [
					...(template.propSlots ?? []),
					...(template.branchSlots ?? []),
					...[template, ...(template.branchSlots ?? []).flatMap((branch) => branch.arms)].flatMap((markup) => [
						...(markup.textSlots ?? []),
						...(markup.attributeSlots ?? []),
					]),
				].flatMap((slot) => ('reads' in slot ? (slot.reads ?? []).flatMap((read) => propKey(read) ?? []) : [])),
	);
	return new Set(keys);
}

// The props read back after resume whatever their value: a row template's expression
// slots, and what a handler or attach reads when it runs.
function rowTemplatePropKeys(
	input: PublicRenderModuleInput,
	componentName: string,
	symbolReads: boolean,
): Set<string> {
	const keys = rowExpressionPropKeys(input, componentName);
	const addKey = (read: PropRead): void => {
		const key = propKey(read);
		if (key) keys.add(key);
	};
	const componentHostIds = new Set(
		input.renderData.chunks.flatMap((chunk) =>
			chunk.componentName === componentName ? chunk.hosts.map((host) => host.hostNodeId) : [],
		),
	);
	for (const behavior of input.protocolView.behaviors)
		if (componentHostIds.has(behavior.hostNodeId))
			for (const read of behavior.inputGraphReads ?? []) addKey(read);
	// A row's attach reads its props when the row starts, as a plain element's does.
	for (const repeat of input.protocolView.keyedRepeats ?? [])
		if (componentHostIds.has(repeat.parentHostNodeId))
			for (const behavior of repeat.rowBehaviors ?? [])
				for (const read of behavior.inputGraphReads ?? []) addKey(read);
	// A handler or attach body reads its props off the graph when it runs, long after the render.
	for (const symbol of symbolReads ? input.symbolResolver.symbols : []) {
		if (symbol.kind === 'event-handler' && componentHostIds.has(symbol.hostNodeId))
			for (const read of symbol.reads ?? []) addKey(read);
		else if (symbol.kind === 'behavior' && componentHostIds.has(symbol.hostNodeId))
			for (const read of symbol.graphAccess?.reads ?? []) addKey(read);
	}
	return keys;
}

// The props this component's own `@for` iterates: resume matches each served row
// to its item, and a row handler reads its binding, from the collection. A key
// only static-row repeats iterate is also in `staticKeys`.
function repeatCollectionPropKeys(
	input: PublicRenderModuleInput,
	componentName: string,
	bagCellId: string,
): { readonly keys: Set<string>; readonly staticKeys: Set<string> } {
	const keys = new Set<string>();
	const live = new Set<string>();
	const fixable = new Set(
		staticRowRepeats(input, componentName).map((repeat) => repeat.repeatId),
	);
	for (const chunk of input.renderData.chunks) {
		if (chunk.componentName !== componentName) continue;
		for (const slot of chunk.slots) {
			if (slot.kind !== 'repeat') continue;
			const repeat = input.renderData.repeats.find(
				(candidate) => candidate.repeatId === slot.repeatId,
			);
			const key = repeat?.collectionPath[0];
			if (
				key &&
				key !== '*' &&
				(repeat.collectionGraphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID ||
					repeat.collectionGraphNodeId === bagCellId)
			) {
				keys.add(key);
				if (!fixable.has(repeat.repeatId)) live.add(key);
			}
		}
	}
	return { keys, staticKeys: new Set([...keys].filter((key) => !live.has(key))) };
}

// A handler, handle or attach of a row finds its item in the list, so the prop the list walks is read back wherever the caller routed it.
function collectionPropReads(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<PropRead> {
	const records = input.protocolView.keyedRepeats ?? [];
	const runsInRows = (record: (typeof records)[number]): boolean =>
		record.rowEvents.length > 0 ||
		!!record.rowBehaviors?.length ||
		!!record.rowElementHandles?.length ||
		records.some((other) => other.enclosingRow?.repeatId === record.id && runsInRows(other));
	return records.flatMap((record) => {
		const render = input.renderData.repeats.find((entry) => entry.repeatId === record.id);
		const rowChunk = input.renderData.chunks.find((chunk) => chunk.id === render?.rowChunkId);
		return rowChunk?.componentName === componentName && record.collectionGraphNodeId && runsInRows(record)
			? [{ graphNodeId: record.collectionGraphNodeId, path: record.collectionPath }]
			: [];
	});
}

/**
 * The prop cells this component's server render has to leave in the payload. A
 * bag cell keeps only the properties something reads back: a props bag can hold
 * projected `children` markup, already in the served HTML, so a read naming no
 * property widens nothing.
 */
export function ssrPropCellSeeds(
	input: PublicRenderModuleInput,
	component: FunctionNode | undefined,
	componentName: string,
): ReadonlyArray<SsrPropCellSeed> {
	return ssrPropCellSeedsForCell(
		input,
		component ? componentPropCellId(component) : null,
		componentName,
	);
}

export function ssrPropCellSeedsForCell(
	input: PublicRenderModuleInput,
	bagCellId: string | null,
	componentName: string,
	symbolReads = true,
): ReadonlyArray<SsrPropCellSeed> {
	const { armKeysByCell, deriveKeysByCell, rowKeysByCell, staticRowKeysByCell, staticRowDerives } = propCellKeys(
		input,
		bagCellId,
		componentName,
		symbolReads,
	);
	return [
		...new Set([
			...armKeysByCell.keys(),
			...deriveKeysByCell.keys(),
			...rowKeysByCell.keys(),
			...staticRowKeysByCell.keys(),
		]),
	].flatMap((graphNodeId): SsrPropCellSeed[] => {
		const armKeys = armKeysByCell.has(graphNodeId)
			? (armKeysByCell.get(graphNodeId) ?? null)
			: new Set<string>();
		const rowKeys = [...(rowKeysByCell.get(graphNodeId) ?? [])];
		const staticRowKeys = [...(staticRowKeysByCell.get(graphNodeId) ?? [])];
		// A row key is carried whatever its value, which already covers a derive read of it.
		const derivePaths = [...(deriveKeysByCell.get(graphNodeId) ?? [])].filter(
			([key]) => !rowKeys.includes(key),
		);
		const deriveKeys = derivePaths.map(([key]) => key);
		if (armKeys === null) return [{ graphNodeId, keys: null }];
		if (
			armKeys.size === 0 &&
			deriveKeys.length === 0 &&
			rowKeys.length === 0 &&
			staticRowKeys.length === 0
		)
			return [];
		const projected = deriveKeys.filter((key) => key === PROJECTION_PROP_NAME);
		const data = derivePaths.filter(([key]) => key !== PROJECTION_PROP_NAME);
		const staticDerives = deriveKeys.flatMap((key) => {
			const collections = staticRowDerives.get(key);
			return collections ? [[key, [...collections]] as const] : [];
		});
		const narrowed = data.filter(([, paths]) => !readsWhole(paths));
		return [
			{
				graphNodeId,
				keys: [...armKeys],
				...(projected.length > 0 ? { scalarKeys: projected } : {}),
				...(data.length > 0 ? { deriveKeys: data.map(([key]) => key) } : {}),
				...(narrowed.length > 0 ? { derivePaths: Object.fromEntries(narrowed) } : {}),
				...(rowKeys.length > 0 ? { rowKeys } : {}),
				...(staticRowKeys.length > 0 ? { staticRowKeys } : {}),
				...(staticDerives.length > 0 ? { staticRowDerives: Object.fromEntries(staticDerives) } : {}),
			},
		];
	});
}

function propCellKeys(
	input: PublicRenderModuleInput,
	bagCellId: string | null,
	componentName: string,
	symbolReads: boolean,
) {
	const armKeysByCell = new Map<string, Set<string> | null>();
	for (const { graphNodeId, path } of armRebuildPropReads(input, componentName)) {
		if (!graphNodeId.startsWith('prop:')) continue;
		if (graphNodeId === 'prop:props' || graphNodeId === bagCellId) {
			const keys = armKeysByCell.get(graphNodeId) ?? new Set<string>();
			if (path[0]) keys.add(path[0]);
			armKeysByCell.set(graphNodeId, keys);
		} else armKeysByCell.set(graphNodeId, null);
	}

	// A derive read only widens a bag: the whole-prop cells stay whatever the arm
	// rebuilds asked for.
	const deriveKeysByCell = new Map<string, Map<string, Array<ReadonlyArray<string>>>>();
	const collections = repeatCollectionPropKeys(input, componentName, bagCellId ?? PROTOCOL_PROPS_GRAPH_NODE_ID);
	const staticRows = new Map(staticRowRepeats(input, componentName).map((repeat) => [repeat.repeatId, repeat.prop]));
	const staticRowDerives = new Map<string, Set<string> | null>();
	for (const { graphNodeId, path, repeatId } of [
		...[
			...derivePropReads(input, componentName),
			...rowSlotPropReads(input, componentName),
			...openedArmPropReads(input, componentName),
			...forwardedDerivePropReads(input, componentName),
		].map((read) => ({ ...read, repeatId: undefined })),
		...drawnRowPropReads(input, componentName),
	]) {
		const [key, ...rest] = path;
		if (graphNodeId !== 'prop:props' && graphNodeId !== bagCellId) continue;
		if (!key || armKeysByCell.get(graphNodeId)?.has(key)) continue;
		const collection = repeatId === undefined ? undefined : staticRows.get(repeatId);
		const fixedBy = staticRowDerives.get(key);
		if (collection === undefined || fixedBy === null) staticRowDerives.set(key, null);
		else staticRowDerives.set(key, (fixedBy ?? new Set()).add(collection));
		const keys =
			deriveKeysByCell.get(graphNodeId) ?? new Map<string, Array<ReadonlyArray<string>>>();
		const paths = keys.get(key) ?? [];
		if (!paths.some((known) => samePath(known, rest))) paths.push(rest);
		keys.set(key, paths);
		deriveKeysByCell.set(graphNodeId, keys);
	}

	const rowKeysByCell = new Map<string, Set<string>>();
	const staticRowKeysByCell = new Map<string, Set<string>>();
	if (bagCellId) {
		const templateKeys = rowTemplatePropKeys(input, componentName, symbolReads);
		const expressionKeys = rowExpressionPropKeys(input, componentName);
		for (const key of new Set([...templateKeys, ...collections.keys])) {
			// An arm key leaves the bag once routed; a template expression still reads it from there.
			if (armKeysByCell.get(bagCellId)?.has(key) && !expressionKeys.has(key)) continue;
			const byCell =
				collections.staticKeys.has(key) &&
				!templateKeys.has(key) &&
				!deriveKeysByCell.get(bagCellId)?.has(key)
					? staticRowKeysByCell
					: rowKeysByCell;
			byCell.set(bagCellId, (byCell.get(bagCellId) ?? new Set()).add(key));
		}
	}

	return { armKeysByCell, deriveKeysByCell, rowKeysByCell, staticRowKeysByCell, staticRowDerives };
}

// The composed state a server-rendered component returns, plus the prop cells
// its arm flips and its resume-time derives read back.
export function ssrComposeStateExpression(
	input: PublicRenderModuleInput,
	component: FunctionNode | undefined,
	componentName: string,
): string {
	const composed = 'marklessSsrComposeState(marklessSsrPayloadState, marklessSsrChildren)';
	const cells = ssrPropCellSeeds(input, component, componentName);
	if (cells.length === 0) return composed;
	const context = cells.some((cell) => cell.deriveKeys) ? ', marklessSsrRenderContext' : '';
	const seeds = cells.some((cell) => cell.staticRowKeys || cell.staticRowDerives)
		? `marklessSsrStaticRowCells(${JSON.stringify(cells)}, marklessSsrRenderContext)`
		: JSON.stringify(cells);
	return `marklessSsrSeedPropCells(${composed}, marklessSsrProps, ${seeds}${context})`;
}
