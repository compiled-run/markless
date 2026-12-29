import type { ProtocolRowTemplateSlotValue } from '@markless/serializer';
import type {
	SemanticComponentEdge,
	SemanticComponentPropBinding,
	SemanticGraphArtifact,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
	SemanticTextRun,
} from '../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../artifact-helpers/graph-paths.ts';
import {
	joinDeciders,
	propsDeciding,
	rowsDecidedBy,
} from '../artifact-helpers/prop-deciders.ts';
import {
	childConstructReach,
	childRootBoundary,
	type ConstructReachInput,
} from './construct-reach.ts';
import { TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX } from './public-render/html.ts';
import {
	createResidueDependencyReader,
	residueReferences,
} from './public-render/residue-dependencies.ts';
import { childRootIsOneElement } from './row-range.ts';
import { rowBoundNames } from './semantic-graph/repeat-item-binding.ts';
import { slotChunkIds } from './semantic-graph/slot-chunks.ts';

export type RowComponentMint = {
	/** Absent when `rowChunkId` names the row's own markup instead of one edge. */
	readonly componentEdgeId?: string;
	readonly componentName: string;
	readonly itemPropName?: string;
	/**
	 * Where the child's nodes go inside the row's own markup, as the
	 * fragment-relative path of the marker they replace. Absent when the row IS
	 * the component and there is no wrapper to place it in.
	 */
	readonly slotPath?: ReadonlyArray<number>;
	/**
	 * The owner's row chunk, rendered whole for each new row: set for a row
	 * neither its markup alone nor one component can finish.
	 */
	readonly rowChunkId?: string;
	/** Set when the row can change and holds a form field, or an @if its own branch slots do not reach. */
	readonly swapsContent?: true;
};

/**
 * The component a row roots, named by identity, for the mint that builds a row
 * the server never rendered.
 *
 * A component row carries no markup of its own: the client rebuilds it by
 * running the same one-edge render the server ran, so what it needs is the edge
 * to run and the component that owns it, not a copy of the output.
 *
 * Two row shapes reach that point. The row can BE the component - one slot, no
 * element of its own - or a row element can WRAP it, which is the checklist
 * idiom: `<li data-row={item.id}><Card ... /></li>`. A wrapper is admitted only
 * when the wrapper's own slots are ones the row template already mints (text or
 * attribute values off the repeated item or off the page's graph), and the record
 * then carries both
 * halves: the wrapper markup in `rowTemplate`, the child identity here, and
 * `slotPath` naming the marker inside the wrapper the child's nodes replace.
 *
 * A row that PROJECTS children mints when the projection is component parts and
 * the text between them (see `projectionIsMintable`): the parts render in the
 * row's own identity and compose beside the row's child. The child itself may
 * live in another module - the payload's component surface carries the import
 * chain the row render walks - so an imported child mints on the same terms as a
 * local one.
 *
 * A branch or a boundary (`@try`) is admitted: the minted row counts its comment
 * anchors like its own elements. A child whose tree this module cannot reach is refused.
 *
 * The public render plan pass asks the same question to decide whether a row
 * that cannot grow deserves a diagnostic, so the answer lives here once.
 */
export function resolveRowComponentMint(
	input: RowMintInput & {
		readonly rowChunkId: string;
		readonly rowElementCount: number;
		readonly itemName: string;
		readonly indexName?: string;
	},
): RowComponentMint | null {
	const chunk = input.chunks.find((candidate) => candidate.id === input.rowChunkId);
	if (!chunk) return null;
	const componentSlots = chunk.slots.filter((candidate) => candidate.kind === 'child-component');
	if (componentSlots.length !== 1) return null;
	const slot = componentSlots[0]!;
	if (slot.kind !== 'child-component') return null;
	const wraps = input.rowElementCount > 0;
	const componentName = chunk.componentName;
	if (!componentName) return null;
	if (wraps) {
		// The wrapper is minted from markup, so its own slots have to be ones that
		// markup, the item and the owner's reader can finish - and the child needs a marker to land on.
		if (slot.coordinate.kind !== 'comment-anchor') return null;
		const rowNames = new Set([input.itemName, ...(input.indexName ? [input.indexName] : [])]);
		const finishes = (candidate: SemanticMarkupSlot) =>
			candidate === slot ||
			mintableSlotValue(candidate) !== null ||
			(!!input.semanticGraph &&
				!isLoweredStyleObject(candidate) &&
				expressionSlotValue(candidate, input.semanticGraph, componentName, rowNames) !== null);
		if (!chunk.slots.every(finishes)) return null;
	} else if (chunk.slots.length !== 1) return null;
	const edge = input.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
	if (!edge || edge.parentComponentName !== componentName) return null;
	if (edge.children.childCount > 0 && slot.projectionChunkId === undefined) return null;
	if (
		slot.projectionChunkId !== undefined &&
		!projectionIsMintable(input, slot.projectionChunkId, new Set(), [input.itemName])
	)
		return null;
	if (!childIsMintable(input, edge, slot.childTemplateId, new Set(), !wraps)) return null;
	const itemProps = edge.props.filter((prop) => prop.source === input.itemName);
	return {
		componentEdgeId: slot.componentEdgeId,
		componentName,
		...(itemProps.length === 1 ? { itemPropName: itemProps[0]!.name } : {}),
		...(wraps ? { slotPath: slot.coordinate.path } : {}),
	};
}

/** The props of a row's components whose value mixes the row's item with something the browser can change, and those reads; null where one cannot be named. */
export function rowFollowedProps(graph: SemanticGraphArtifact, repeatId: string): ReadonlyArray<{
	readonly edge: SemanticComponentEdge;
	readonly prop: Extract<SemanticComponentPropBinding, { readonly rowFollows?: unknown }>;
	readonly reads: ReturnType<typeof authoredExpressionReads>;
}> {
	const rowNames = new Set(rowBoundNames(graph.keyedRepeats.find((candidate) => candidate.id === repeatId)));
	return graph.componentEdges.flatMap((edge) =>
		edge.props.flatMap((prop): ReturnType<typeof rowFollowedProps> => {
			if (prop.kind !== 'opaque' || prop.rowFollows?.repeatId !== repeatId) return [];
			const reads = authoredExpressionReads(prop.source, graph, edge.parentComponentName, rowNames);
			if (reads?.some((read) => !constantInBrowser(graph, edge.parentComponentName, read.graphNodeId)))
				return [{ edge, prop, reads }];
			return !reads || prop.rowFollows.readsState ? [{ edge, prop, reads: null }] : [];
		}),
	);
}

/** The text a row hands its components, `<Show>{name}</Show>`, that page state changes and no element of its own keeps current. */
export function rowFollowedText(
	input: Pick<RowMintInput, 'chunks' | 'liveHostIds'>,
	graph: SemanticGraphArtifact,
	repeatId: string,
	rowChunkId: string,
): ReadonlyArray<{
	readonly source: string;
	readonly reads: NonNullable<ReturnType<typeof authoredExpressionReads>>;
	/** The `@if`s of the row the text stands in, which leave it to the row. */
	readonly branchSiteIds: ReadonlyArray<string>;
}> {
	const rowNames = new Set(rowBoundNames(graph.keyedRepeats.find((candidate) => candidate.id === repeatId)));
	const givenIn = (chunkId: string, branchSiteIds: ReadonlyArray<string>): ReturnType<typeof rowFollowedText> => {
		const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
		return (chunk?.slots ?? []).flatMap((slot) => {
			if (slot.kind === 'child-component')
				return slot.projectionChunkId === undefined ? [] : givenIn(slot.projectionChunkId, branchSiteIds);
			if (slot.kind === 'branch') return slot.armTemplateIds.flatMap((armId) => givenIn(armId, [...branchSiteIds, slot.branchSiteId]));
			if (chunk!.kind !== 'component-projection' || !chunk!.componentName) return [];
			if (slot.kind !== 'text' || slotHostIsLive(input, chunk!, slot)) return [];
			const value = expressionSlotValue(slot, graph, chunk!.componentName, rowNames);
			const reads = value && 'reads' in value ? value.reads : undefined;
			return value && 'source' in value && reads?.some((read) => !constantInBrowser(graph, chunk!.componentName!, read.graphNodeId))
				? [{ source: value.source, reads, branchSiteIds }]
				: [];
		});
	};
	return givenIn(rowChunkId, []);
}

/** Whether an authored expression reads one of these row names. */
export function sourceReads(source: string, names: ReadonlySet<string>): boolean {
	if (names.size === 0) return false;
	const read = readResidueNames(source, 'expression');
	return [...names].some((name) => residueReferences(read, name));
}

/** The names a live row can see change without its own item changing: its index, and what the rows around it bind. */
export function rowPlaceNames(
	graph: SemanticGraphArtifact,
	repeat: SemanticGraphArtifact['keyedRepeats'][number],
): { readonly indexName?: string; readonly outer: ReadonlySet<string> } {
	const own = new Set(rowBoundNames(repeat));
	const outer = new Set<string>();
	const enclosing = (at: typeof repeat) =>
		graph.keyedRepeats.find((candidate) => candidate.id === at.enclosingRepeatId);
	for (let at = enclosing(repeat); at; at = enclosing(at))
		for (const name of rowBoundNames(at)) if (!own.has(name)) outer.add(name);
	return { ...(repeat.indexName ? { indexName: repeat.indexName } : {}), outer };
}

/** Which of `names` a drawn row shows somewhere no slot of `patched` rewrites, so only drawing it again brings them up to date. */
export function rowReadsBesidePatches(
	input: {
		readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
		readonly semanticGraph: SemanticGraphArtifact;
	},
	rowChunkId: string,
	names: ReadonlySet<string>,
	patched: ReadonlySet<SemanticMarkupSlot>,
): ReadonlySet<string> {
	const graph = input.semanticGraph;
	const found = new Set<string>();
	const visit = (chunkId: string, visible: ReadonlySet<string>): void => {
		if (visible.size === 0) return;
		const read = (source: string | undefined) => {
			if (source === undefined) return;
			for (const name of visible) if (sourceReads(source, new Set([name]))) found.add(name);
		};
		for (const slot of input.chunks.find((candidate) => candidate.id === chunkId)?.slots ?? []) {
			let inside = visible;
			if (slot.kind === 'child-component') {
				const edge = graph.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
				for (const prop of edge?.props ?? []) read(prop.source);
			} else if (slot.kind === 'branch') {
				const site = graph.branchSites.find((candidate) => candidate.id === slot.branchSiteId);
				if (!patched.has(slot)) read(site?.armIndexSource ?? site?.testSource);
			} else if (slot.kind === 'repeat') {
				const nested = graph.keyedRepeats.find((candidate) => candidate.id === slot.repeatId);
				read(nested?.collectionSource);
				const own = rowBoundNames(nested);
				inside = new Set([...visible].filter((name) => !own.includes(name)));
			} else if ('residue' in slot && slot.residue.kind === 'authored-expression' && !patched.has(slot))
				read(slot.residue.source);
			for (const id of slotChunkIds(slot)) visit(id, inside);
		}
	};
	visit(rowChunkId, names);
	return found;
}

/** A text or attribute slot reads the row it renders in, its item or a name bound beside it. */
export function slotReadsRow(slot: SemanticMarkupSlot, rowNames: ReadonlySet<string>): boolean {
	if (slot.kind !== 'text' && slot.kind !== 'attribute') return false;
	if (slot.residue.kind === 'repeat-item') return true;
	if (slot.residue.kind !== 'authored-expression') return false;
	const names = readResidueNames(slot.residue.source, 'expression');
	return [...rowNames].some((name) => residueReferences(names, name));
}

/** Whether an expression reads more of the row's item than its key, which no live row's item changes. */
export function readsChangingItem(
	source: string,
	repeat: SemanticGraphArtifact['keyedRepeats'][number],
): boolean {
	if (repeat.keyPath.length === 0 && !repeat.keyParts && !repeat.indexKey) return false;
	const { memberReads } = readResidueNames(source, 'expression');
	const key = repeat.keyPath.join('.');
	return [{ name: repeat.itemName, path: [] }, ...(repeat.itemAliases ?? [])].some(({ name, path }) => {
		if (!memberReads.has(name) || (path.length > 0 && path.join('.') === key)) return false;
		const members = memberReads.get(name);
		return !members || [...members].some((member) => [...path, member].join('.') !== key);
	});
}

/** Whether a branch the row item alone picks draws only what the row item decides, with no element to wire. */
export function rowOnlyContentIsMintable(
	input: RowMintInput,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'branch' }>,
	componentName: string,
	rowNames: ReadonlyArray<string>,
	seen = new Set<string>(),
): boolean {
	const site = input.semanticGraph?.branchSites.find(
		(candidate) => candidate.id === slot.branchSiteId,
	);
	return (
		!!site &&
		!site.asyncBoundaryId &&
		!site.testComputedGraphNodeId &&
		readsOnlyTheRow(input, componentName, site.armIndexSource ?? site.testSource, rowNames) &&
		slot.armTemplateIds.every((armChunkId) =>
			rowContentIsMintable(input, armChunkId, seen, rowNames),
		)
	);
}

/** Whether a component placed in a row's own markup, projection included, starts fresh in a row the browser built. */
export function childPartMints(
	input: RowMintInput,
	chunk: SemanticMarkupChunk,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'child-component' }>,
	rowNames: ReadonlyArray<string>,
	seen = new Set<string>(),
): boolean {
	if (slot.projectionChunkId !== undefined && !projectionIsMintable(input, slot.projectionChunkId, seen, rowNames))
		return false;
	const edge = input.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
	if (!edge || edge.parentComponentName !== chunk.componentName) return false;
	if (edge.children.childCount > 0 && slot.projectionChunkId === undefined) return false;
	return childIsMintable(input, edge, slot.childTemplateId, new Set());
}

/** An @if or @switch among what a row passes to a component as children that no page record keeps current in every row. */
export type StaleChildrenBranch = {
	readonly componentName: string;
	readonly branchLabel: '@if' | '@switch';
	readonly testSource: string;
	/** Page state alone picks the arm: the one record the page holds for it then changes the last row. */
	readonly lastRowChanges: boolean;
};

export function staleChildrenBranch(
	input: RowMintInput,
	rowChunk: SemanticMarkupChunk,
	rowNames: ReadonlyArray<string>,
): StaleChildrenBranch | null {
	const parts = (chunk: SemanticMarkupChunk) =>
		chunk.slots.flatMap((slot) =>
			slot.kind === 'child-component' && slot.projectionChunkId !== undefined ? [slot] : [],
		);
	const find = (part: ReturnType<typeof parts>[number]): StaleChildrenBranch | null => {
		const chunk = input.chunks.find((candidate) => candidate.id === part.projectionChunkId);
		for (const slot of chunk?.slots ?? []) {
			if (slot.kind !== 'branch' || !chunk!.componentName) continue;
			const site = input.semanticGraph?.branchSites.find(
				(candidate) => candidate.id === slot.branchSiteId,
			);
			if (!site || site.asyncBoundaryId) continue;
			if (rowOnlyContentIsMintable(input, slot, chunk!.componentName, rowNames)) continue;
			const readsRow = sourceReads(site.testSource, new Set(rowNames));
			if (!readsRow && readsOnlyTheRow(input, chunk!.componentName, site.testSource, rowNames))
				continue;
			return {
				componentName: part.childComponentName,
				branchLabel: site.kind === 'switch' ? '@switch' : '@if',
				testSource: site.testSource,
				lastRowChanges: !readsRow,
			};
		}
		for (const inner of chunk ? parts(chunk) : []) {
			const found = find(inner);
			if (found) return found;
		}
		return null;
	};
	for (const part of parts(rowChunk)) {
		const found = find(part);
		if (found) return found;
	}
	return null;
}

/** The first value among what a row passes to a component as children that the page would not keep current. */
export function staleChildrenValue(
	input: RowMintInput,
	rowChunk: SemanticMarkupChunk,
	rowNames: ReadonlyArray<string>,
): { readonly componentName: string; readonly source: string; readonly attributeName?: string } | null {
	for (const part of rowChunk.slots) {
		if (part.kind !== 'child-component' || part.projectionChunkId === undefined) continue;
		const chunk = input.chunks.find((candidate) => candidate.id === part.projectionChunkId);
		if (!chunk) continue;
		for (const slot of chunk.slots)
			if (
				(slot.kind === 'text' || slot.kind === 'attribute') &&
				slot.residue.kind === 'authored-expression' &&
				!mintableSlotValue(slot) &&
				!projectedExpressionStaysCurrent(input, chunk, slot, rowNames, false)
			)
				return {
					componentName: part.childComponentName,
					source: slot.residue.source,
					...(slot.kind === 'attribute' ? { attributeName: slot.name } : {}),
				};
		const inner = staleChildrenValue(input, chunk, rowNames);
		if (inner) return inner;
	}
	return null;
}

function rowContentIsMintable(
	input: RowMintInput,
	chunkId: string,
	seen: Set<string>,
	rowNames: ReadonlyArray<string>,
): boolean {
	if (seen.has(chunkId)) return false;
	seen.add(chunkId);
	const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk || !input.recordHostIds) return false;
	if (chunk.hosts.some((host) => input.recordHostIds!.has(host.hostNodeId))) return false;
	return chunk.slots.every((slot) => {
		if (slot.kind === 'text' || slot.kind === 'attribute') {
			if (slot.residue.kind === 'repeat-item') return true;
			return (
				slot.residue.kind === 'authored-expression' &&
				readsOnlyTheRow(input, chunk.componentName, slot.residue.source, rowNames)
			);
		}
		if (slot.kind === 'branch')
			return rowOnlyContentIsMintable(input, slot, chunk.componentName, rowNames, seen);
		if (slot.kind === 'async')
			return Object.values(slot.armTemplateIds).every(
				(armChunkId) => !armChunkId || rowArmIsMintable(input, armChunkId, seen, rowNames),
			);
		return slot.kind === 'child-component' && childPartMints(input, chunk, slot, rowNames, seen);
	});
}

// A row @try's arm is drawn again whenever a value it reads is written, so its text may read the page beside the row.
export function rowArmIsMintable(
	input: RowMintInput,
	chunkId: string,
	seen: Set<string>,
	rowNames: ReadonlyArray<string>,
): boolean {
	if (seen.has(chunkId)) return false;
	seen.add(chunkId);
	const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk?.componentName || !input.semanticGraph || !input.wiredHostIds) return false;
	// A row built in a composed child cannot follow the child's own async value, so only a page's row may show one.
	const refused = chunk.componentName === input.pageComponentName ? input.wiredHostIds : input.recordHostIds;
	if (chunk.hosts.some((host) => refused?.has(host.hostNodeId) ?? true)) return false;
	return chunk.slots.every(
		(slot) =>
			(slot.kind === 'text' || slot.kind === 'attribute') &&
			(mintableSlotValue(slot) !== null ||
				expressionSlotValue(slot, input.semanticGraph!, chunk.componentName!, new Set(rowNames)) !==
					null),
	);
}

// Answered by the owner's reader with nothing outside the row: a graph read here would go stale in a minted row.
function readsOnlyTheRow(
	input: RowMintInput,
	componentName: string | undefined,
	source: string,
	rowNames: ReadonlyArray<string>,
): boolean {
	if (!input.semanticGraph || !componentName) return false;
	const value = expressionSlotValue(
		{
			kind: 'text',
			residue: { kind: 'authored-expression', source },
		} as SemanticMarkupSlot,
		input.semanticGraph,
		componentName,
		new Set(rowNames),
	);
	return value !== null && !('reads' in value && value.reads?.length);
}

export type RowMintInput = ConstructReachInput & {
	/** Hosts a record names; absent, every host in a projection's nested row is refused. */
	readonly recordHostIds?: ReadonlySet<string>;
	/** Hosts carrying an event, a behavior or an element handle: what a new row has to wire, a DOM update aside. */
	readonly wiredHostIds?: ReadonlySet<string>;
	/** The component the router renders as the page, which no other component places; absent in any other module. */
	readonly pageComponentName?: string;
	/** Hosts carrying a behavior or an element handle, which a row cannot register again on a flip. */
	readonly unregistrableHostIds?: ReadonlySet<string>;
	/** Hosts a DOM update keeps current. */
	readonly liveHostIds?: ReadonlySet<string>;
	/** Branches the row draws again by themselves, wherever a component puts them. */
	readonly drawnBranchIds?: ReadonlySet<string>;
	/** Answers which names a projected expression reads; absent, only live hosts admit one. */
	readonly semanticGraph?: SemanticGraphArtifact;
};

type PayloadRecordView = {
	readonly events: ReadonlyArray<{ readonly hostNodeId: string }>;
	readonly domUpdates: ReadonlyArray<{ readonly hostNodeId: string }>;
	readonly behaviors: ReadonlyArray<{ readonly hostNodeId: string }>;
	readonly elementHandles: ReadonlyArray<{ readonly hostNodeId: string }>;
};

/** The record facts `RowMintInput` reads, off the module's payload. */
export function payloadRecordHosts(
	view: PayloadRecordView,
): Pick<RowMintInput, 'recordHostIds' | 'wiredHostIds' | 'liveHostIds' | 'unregistrableHostIds'> {
	return {
		wiredHostIds: new Set(
			[...view.events, ...view.behaviors, ...view.elementHandles].map(
				(record) => record.hostNodeId,
			),
		),
		unregistrableHostIds: new Set(
			[...view.behaviors, ...view.elementHandles].map((record) => record.hostNodeId),
		),
		recordHostIds: new Set(
			[...view.events, ...view.domUpdates, ...view.behaviors, ...view.elementHandles].map(
				(record) => record.hostNodeId,
			),
		),
		liveHostIds: new Set(view.domUpdates.map((update) => update.hostNodeId)),
	};
}

/** Whether a row's own `@if`/`@switch` ships as a row template branch slot, answered for the diagnostics. */
export function rowBranchMints(
	input: RowMintInput & { readonly semanticGraph: SemanticGraphArtifact },
	componentName: string,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'branch' }>,
	rowNames: ReadonlySet<string>,
	repeatMints?: (repeatId: string) => boolean,
): boolean {
	const graph = input.semanticGraph;
	const site = graph.branchSites.find((candidate) => candidate.id === slot.branchSiteId);
	if (!site || site.asyncBoundaryId || (site.kind === 'switch' && !site.armTests)) return false;
	const expression = (source: string) =>
		expressionSlotValue(
			{ kind: 'text', residue: { kind: 'authored-expression', source } } as SemanticMarkupSlot,
			graph,
			componentName,
			rowNames,
		) !== null;
	const testReadable =
		site.testComputedGraphNodeId !== undefined ||
		(site.armIndexSource === undefined &&
			resolveGraphPath(
				site.testSource,
				graphBindingMap(graph, null, componentName),
				semanticAliasMap(graph, null, componentName),
			) !== null) ||
		expression(site.armIndexSource ?? site.testSource);
	if (!testReadable) return false;
	return slot.armTemplateIds.every((chunkId) => {
		const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
		if (!chunk) return false;
		if (chunk.hosts.some((host) => input.unregistrableHostIds?.has(host.hostNodeId))) return false;
		return chunk.slots.every(
			(armSlot) =>
				(armSlot.kind === 'repeat' && repeatMints?.(armSlot.repeatId) === true) ||
				((armSlot.kind === 'text' || armSlot.kind === 'attribute') &&
					(mintableSlotValue(armSlot) !== null ||
						expressionSlotValue(armSlot, graph, componentName, rowNames) !== null)),
		);
	});
}

/**
 * Whether what a row PROJECTS into its component is content the mint can rebuild.
 *
 * The projection is the owner's own markup rendered inside the row, in the row's
 * identity: every element it places takes the row's segment, so a record the
 * owner compiled for it is filed per row, served or minted. Admitted are elements,
 * text and attribute values the owner's reader answers, component parts that pass
 * the reach question the row's own child answers, and a nested @for whose rows
 * carry no record - its rows are rendered once, with the row, and never wired.
 * An @if is admitted when the row redraws it: the item decides it, or page state
 * does and its arms are drawn. A boundary to settle is still refused.
 */
function projectionIsMintable(
	input: RowMintInput,
	projectionChunkId: string,
	seen: Set<string>,
	rowNames: ReadonlyArray<string>,
	insideNestedRow = false,
): boolean {
	if (seen.has(projectionChunkId)) return false;
	seen.add(projectionChunkId);
	const chunk = input.chunks.find((candidate) => candidate.id === projectionChunkId);
	if (!chunk) return false;
	if (
		insideNestedRow &&
		chunk.hosts.some((host) => input.recordHostIds?.has(host.hostNodeId) ?? true)
	)
		return false;
	return chunk.slots.every((slot) => {
		if (mintableSlotValue(slot)) return true;
		if (
			(slot.kind === 'text' || slot.kind === 'attribute') &&
			slot.residue.kind === 'authored-expression'
		)
			return projectedExpressionStaysCurrent(input, chunk, slot, rowNames, insideNestedRow);
		if (slot.kind === 'repeat') {
			const nested = input.semanticGraph?.keyedRepeats.find(
				(candidate) => candidate.id === slot.repeatId,
			);
			const nestedNames = [...rowNames, ...rowBoundNames(nested)];
			return [slot.rowTemplateId, ...(slot.emptyTemplateId ? [slot.emptyTemplateId] : [])].every(
				(chunkId) => projectionIsMintable(input, chunkId, seen, nestedNames, true),
			);
		}
		// A part in a nested row would be one instance for every nested row.
		if (insideNestedRow) return false;
		if (slot.kind === 'branch' && input.drawnBranchIds?.has(slot.branchSiteId)) return true;
		if (slot.kind === 'branch')
			return !!chunk.componentName && rowOnlyContentIsMintable(input, slot, chunk.componentName, rowNames, seen);
		if (slot.kind !== 'child-component') return false;
		if (
			slot.projectionChunkId !== undefined &&
			!projectionIsMintable(input, slot.projectionChunkId, seen, rowNames)
		)
			return false;
		const edge = input.componentEdges.find(
			(candidate) => candidate.id === slot.componentEdgeId,
		);
		return edge !== undefined && childIsMintable(input, edge, slot.childTemplateId, new Set());
	});
}

// A projected expression is rebuilt with its row, so it stays current when it reads only the row, its row follows it or a live host keeps it.
function projectedExpressionStaysCurrent(
	input: RowMintInput,
	chunk: SemanticMarkupChunk,
	slot: SemanticMarkupSlot,
	rowNames: ReadonlyArray<string>,
	insideNestedRow: boolean,
): boolean {
	if (slotHostIsLive(input, chunk, slot)) return true;
	if (!input.semanticGraph || !chunk.componentName) return false;
	const value = expressionSlotValue(
		slot,
		input.semanticGraph,
		chunk.componentName,
		new Set(rowNames),
	);
	if (value !== null && slot.kind === 'text' && !insideNestedRow && chunk.kind === 'component-projection' && !slot.nativeExpression)
		return true;
	return value !== null && !('reads' in value && value.reads?.length);
}

function slotHostIsLive(
	input: Pick<RowMintInput, 'liveHostIds'>,
	chunk: SemanticMarkupChunk,
	slot: SemanticMarkupSlot,
): boolean {
	const hostPath =
		slot.coordinate.kind === 'comment-anchor'
			? slot.coordinate.path.slice(0, -1)
			: slot.coordinate.path;
	const host = chunk.hosts.find(
		(candidate) =>
			candidate.coordinate.path.length === hostPath.length &&
			candidate.coordinate.path.every((step, at) => step === hostPath[at]),
	);
	return !!host && !!input.liveHostIds?.has(host.hostNodeId);
}

/**
 * Where a row template would take this slot's value, or null for a slot no
 * template can fill.
 *
 * Two channels: a property of the repeated item, and a read of a graph node the
 * page already holds. What stays refused is a value only the render produces -
 * an authored expression, an element handle's id - which no record can name.
 */
export function mintableSlotValue(slot: SemanticMarkupSlot): ProtocolRowTemplateSlotValue | null {
	if (slot.kind !== 'text' && slot.kind !== 'attribute') return null;
	if (slot.residue.kind === 'repeat-item') return { itemPath: slot.residue.path };
	// A lowered style object has no value until its derive runs, after the row is built.
	if (isLoweredStyleObject(slot)) return null;
	return slot.residue.kind === 'graph-read'
		? { graphNodeId: slot.residue.graphNodeId, graphPath: slot.residue.path }
		: null;
}

/** A style object in a row, which only its synthetic computed turns into CSS text. */
export function isLoweredStyleObject(slot: SemanticMarkupSlot): boolean {
	return (
		slot.kind === 'attribute' &&
		slot.name === 'style' &&
		slot.residue.kind === 'graph-read' &&
		slot.residue.graphNodeId.startsWith(TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX)
	);
}

const readResidueNames = createResidueDependencyReader();

/**
 * An authored-expression slot the owning component's render-data reader answers,
 * with the graph nodes outside the row it reads. A read the page cannot follow -
 * an element handle, a name the analyzer cannot resolve - refuses the slot.
 */
export function expressionSlotValue(
	slot: SemanticMarkupSlot,
	graph: SemanticGraphArtifact,
	componentName: string,
	rowNames: ReadonlySet<string>,
): ProtocolRowTemplateSlotValue | null {
	if (slot.kind !== 'text' && slot.kind !== 'attribute') return null;
	if (slot.residue.kind !== 'authored-expression') return null;
	const source = slot.residue.source;
	const reads = authoredExpressionReads(source, graph, componentName, rowNames);
	if (!reads) return null;
	// Followed later, it would undo a choice the select has not told the state yet.
	if (slot.kind === 'attribute' && (slot.selectedOption || slot.optionValue)) return { source };
	return { source, ...(reads.length > 0 ? { reads } : {}) };
}

/**
 * The graph nodes outside the row an authored expression in `componentName` reads,
 * or null when it reads something the page cannot follow.
 */
export function authoredExpressionReads(
	source: string,
	graph: SemanticGraphArtifact,
	componentName: string,
	rowNames: ReadonlySet<string>,
): ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }> | null {
	const names = readResidueNames(source, 'expression');
	if (names.analysisFailed) return null;
	const bindings = graphBindingMap(graph, null, componentName);
	const aliases = semanticAliasMap(graph, null, componentName);
	const reads: Array<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }> = [];
	for (const name of names.names) {
		if (rowNames.has(name)) continue;
		const resolved = resolveGraphPath(name, bindings, aliases);
		const local = resolved
			? undefined
			: graph.rowLocalReads?.find(
					(entry) => entry.componentName === componentName && entry.name === name,
				);
		if (local) {
			if (local.unfollowed) return null;
			for (const read of local.reads)
				reads.push({ graphNodeId: read.graphNodeId, path: read.path });
			continue;
		}
		if (!resolved) {
			const instance = graph.sharedInstances.find(
				(candidate) =>
					candidate.localName === name &&
					(candidate.componentName ?? componentName) === componentName,
			);
			if (!instance) continue;
			const members = sharedInstanceMemberReads(graph, instance, source);
			if (!members) return null;
			reads.push(...members);
			continue;
		}
		// A prop read is routed to the parent's node by composition, which drops the template when it cannot.
		if (
			resolved.binding.kind !== 'state' &&
			resolved.binding.kind !== 'computed' &&
			resolved.binding.kind !== 'prop'
		)
			return null;
		if (resolved.binding.sharedDefinitionId !== undefined) return null;
		if (resolved.binding.kind === 'prop' && resolved.path.length === 0) {
			// A whole-props parameter: each member read follows its own prop.
			const members = memberReads(source, name);
			if (!members) return null;
			for (const member of members)
				reads.push({ graphNodeId: resolved.binding.id, path: [member] });
			continue;
		}
		reads.push({ graphNodeId: resolved.binding.id, path: resolved.path });
	}
	const distinct = reads.filter(
		(read, index) =>
			reads.findIndex(
				(other) =>
					other.graphNodeId === read.graphNodeId &&
					JSON.stringify(other.path) === JSON.stringify(read.path),
			) === index,
	);
	return distinct;
}

// A shared() instance's members are its definition's graph nodes; the row reader qualifies a widget's per root.
function sharedInstanceMemberReads(
	graph: SemanticGraphArtifact,
	instance: SemanticGraphArtifact['sharedInstances'][number],
	source: string,
): ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }> | null {
	const definition = graph.sharedDefinitions.find((candidate) => candidate.id === instance.definitionId);
	if (!definition) return null;
	const members = memberReads(source, instance.localName);
	if (!members) return null;
	const reads: Array<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }> = [];
	for (const member of members) {
		const property = definition.returnProperties?.findLast((candidate) => candidate.name === member);
		if (property?.kind !== 'graph') return null;
		reads.push({ graphNodeId: property.graphNodeId, path: property.path });
	}
	return reads;
}

// The members `name` is read through, or null when any use of it is not a plain `.member` read.
function memberReads(source: string, name: string): ReadonlySet<string> | null {
	const dependencies = readResidueNames(source, 'expression');
	if (dependencies.analysisFailed) return null;
	const members = dependencies.memberReads.get(name);
	return members === undefined ? new Set() : members;
}

/**
 * Whether one component the row reaches has a tree this module can answer for. A
 * nested @for, a render-chosen tag or a boundary is admitted: the row renders
 * whole in the browser, so its own fragment counts their nodes and its records
 * wire the nested rows and boundaries.
 *
 * A tree this module cannot reach is a refusal, never a pass. A child declared here is answered from this module's own chunks.
 * A child behind an import has no chunks here, so the answer comes from the
 * construct reach its module published PER COMPONENT - a fact about that
 * component's own tree, so a boundary in a sibling of it says nothing about this
 * row.
 */
function childIsMintable(
	input: ConstructReachInput,
	edge: SemanticComponentEdge,
	childTemplateId: string,
	seen: Set<string>,
	isWholeRow = false,
): boolean {
	if (edge.importSource !== undefined) {
		const entry = input.importedModuleInterfaces?.[edge.importSource]?.render.components.find(
			(candidate) => candidate.componentName === edge.childComponentName,
		);
		if (!entry) return false;
	}
	const reach = childConstructReach(input, edge, childTemplateId, seen);
	if (reach === 'unknown') return false;
	if (!isWholeRow || reach !== 'boundaries') return true;
	// A row whose child renders more than one element moves as its whole row range, @try anchors included.
	return (
		!childRootIsOneElement(input, edge, childTemplateId) ||
		!childRootBoundary(input, edge, childTemplateId, new Set())
	);
}

// A nested list's rows stand in front of what follows its anchor, so a patch counts those steps from the parent's end; lists on both sides leave no count.
export function stepsAfterNestedRows(
	chunk: SemanticMarkupChunk,
	path: ReadonlyArray<number>,
	text: boolean,
): number[] | null {
	// A component a row wraps renders its own nodes in place of its marker, as nested rows do.
	const anchors = chunk.slots.flatMap((slot) =>
		slot.kind === 'repeat' || slot.kind === 'child-component' ? [slot.coordinate.path] : [],
	);
	const fromEnd: number[] = [];
	for (let depth = 1; depth < path.length - (text ? 1 : 0); depth++) {
		const siblings = anchors.filter(
			(anchor) =>
				anchor.length === depth + 1 &&
				anchor.slice(0, depth).every((step, at) => step === path[at]),
		);
		const before = siblings.some((anchor) => anchor[depth]! < path[depth]!);
		if (before && siblings.some((anchor) => anchor[depth]! > path[depth]!)) return null;
		if (before) fromEnd.push(depth);
	}
	return fromEnd;
}

type Repeat = SemanticGraphArtifact['keyedRepeats'][number];

/** The props a row value follows once its row is on screen: [] when it never changes, null when state can change it. */
export function rowValueDecidedBy(
	graph: SemanticGraphArtifact,
	repeat: Repeat,
	value: ProtocolRowTemplateSlotValue,
): ReadonlyArray<string> | null {
	if ('itemPath' in value) return rowsDecidedBy(repeat, graph);
	if ('graphNodeId' in value) return propsDeciding(value.graphNodeId, value.graphPath, graph);
	const names = readResidueNames(value.source, 'expression');
	return (value.reads ?? []).reduce<ReadonlyArray<string> | null>(
		(props, read) => joinDeciders(props, propsDeciding(read.graphNodeId, read.path, graph)),
		rowBoundNames(repeat).some((name) => residueReferences(names, name))
			? rowsDecidedBy(repeat, graph)
			: [],
	);
}

// What the reader typed, opened, played or drew, and what takes the focus.
const USER_STATE_TAGS = new Set(['a', 'audio', 'button', 'canvas', 'details', 'iframe', 'input', 'select', 'textarea', 'video']);

/** Whether a row's own markup, an arm of its @if included, has an element that holds something a rebuilt row loses: what the reader or its own script did to it, or the focus. */
export function rowHoldsUserState(graph: SemanticGraphArtifact, chunkId: string): boolean {
	const chunk = graph.markup.chunks.find((candidate) => candidate.id === chunkId);
	return (
		!!chunk &&
		(chunk.hosts.some(
			(host) =>
				host.editable ||
				graph.markup.focusableHosts?.includes(host.hostNodeId) ||
				USER_STATE_TAGS.has(host.tagName) ||
				// A custom element.
				host.tagName.includes('-') ||
				[...graph.events, ...graph.behaviors].some(({ hostNodeId }) => hostNodeId === host.hostNodeId),
		) ||
			chunk.slots.some(
				(slot) =>
					slot.kind === 'branch' &&
					slot.armTemplateIds.some((armId) => rowHoldsUserState(graph, armId)),
			))
	);
}

/** The run of text holding this slot. */
export function textRunOf(
	graph: SemanticGraphArtifact,
	chunk: SemanticMarkupChunk,
	slot: SemanticMarkupSlot,
): SemanticTextRun | undefined {
	const parent = slot.coordinate.path.slice(0, -1);
	const index = slot.coordinate.path.at(-1)!;
	return graph.markup.rowTextRuns?.[chunk.id]?.find(
		(run) =>
			run.path.length === parent.length &&
			run.path.every((step, at) => step === parent[at]) &&
			(!run.beside || (index >= run.beside.index && index < run.beside.index + run.nodes)),
	);
}

/**
 * Whether a live row can find this text: nothing beside it brings text of its
 * own, and what follows it is a known number of elements to count back from.
 */
export function textRunIsPlaced(
	input: Pick<ConstructReachInput, 'chunks' | 'componentEdges' | 'importedModuleInterfaces'>,
	{ beside }: SemanticTextRun,
	// A plain row's @if stands between comments, so it counts as one step whatever it shows.
	countsBranches = false,
): boolean {
	return [beside?.before.at(-1), ...(beside?.after ?? [])].every((neighbor) => {
		if (neighbor === undefined || neighbor === 'element') return true;
		if (neighbor === 'branch') return countsBranches;
		if (neighbor === 'other') return false;
		const edge = input.componentEdges.find(
			(candidate) => candidate.id === neighbor.componentEdgeId,
		);
		return !!edge && childRootIsOneElement(input, edge, neighbor.childTemplateId);
	});
}

/** A row record's text that stands beside other nodes: the step to it is counted from its parent's end. */
export function isTextBesideNodes(slot: {
	readonly path: ReadonlyArray<number>;
	readonly fromEnd?: ReadonlyArray<number>;
}): boolean {
	return !!slot.fromEnd?.includes(slot.path.length - 1);
}

/** A row chunk's path once each of these runs is one text node. */
export function pathWithTextRuns(
	path: ReadonlyArray<number>,
	runs: ReadonlyArray<SemanticTextRun>,
): ReadonlyArray<number> {
	return path.map((step, depth) =>
		runs.reduce(
			(at, { beside, nodes, path: parent }) =>
				beside &&
				parent.length === depth &&
				parent.every((parentStep, index) => parentStep === path[index]) &&
				step >= beside.index + nodes
					? at - nodes + 1
					: at,
			step,
		),
	);
}

/** One value for a whole run of text, which a live row writes without touching the nodes beside it. */
export function textRunValue(
	graph: SemanticGraphArtifact,
	chunk: SemanticMarkupChunk,
	repeat: Repeat,
	run: SemanticTextRun,
): ProtocolRowTemplateSlotValue | null {
	return expressionSlotValue(
		{
			kind: 'text',
			residue: { kind: 'authored-expression', source: run.source },
		} as SemanticMarkupSlot,
		graph,
		chunk.componentName,
		new Set(rowBoundNames(repeat)),
	);
}

/** The chunk's markup with one marker where each of these runs stood. */
export function markupWithTextRuns(
	chunk: SemanticMarkupChunk,
	runs: ReadonlyArray<SemanticTextRun>,
): string {
	return chunk.statics
		.map((text, index) => {
			let kept = '';
			let from = 0;
			for (const { start, end } of runs) {
				if (end.staticIndex < index || start.staticIndex > index) continue;
				if (start.staticIndex === index) kept += text.slice(from, start.offset) + '<!---->';
				from = end.staticIndex === index ? end.offset : text.length;
			}
			return kept + text.slice(from);
		})
		.join('');
}

// A computed over computeds only, with no storage, async or shared() node, never changes in the browser.
export function constantInBrowser(
	graph: SemanticGraphArtifact,
	component: string,
	graphNodeId: string,
	seen = new Set<string>(),
): boolean {
	if (seen.has(graphNodeId)) return true;
	seen.add(graphNodeId);
	const binding = graph.graphBindings.find(
		(candidate) =>
			candidate.id === graphNodeId && (candidate.componentName ?? component) === component,
	);
	if (
		!binding ||
		binding.kind !== 'computed' ||
		binding.storage ||
		binding.async ||
		binding.asyncCapable ||
		binding.sharedDefinitionId !== undefined
	)
		return false;
	return (binding.dependencies ?? []).every((dependency) =>
		constantInBrowser(graph, component, dependency.graphNodeId, seen),
	);
}

export type EnclosingRowCollection = {
	readonly source: string;
	readonly componentName: string;
	readonly reads: ReadonlyArray<{
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

/**
 * A nested `@for` whose collection is an expression over the rows enclosing it and
 * the page's graph (`cards.filter((card) => card.lane === lane.key)`): the owning
 * component's render-data reader answers it per enclosing row, as it answers a row's
 * expression slots. Null for a collection the analysis already follows, a repeat
 * inside no other, or an expression reading something the page cannot follow.
 */
export function enclosingRowCollection(
	graph: SemanticGraphArtifact,
	repeatId: string,
): EnclosingRowCollection | null {
	const repeat = graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
	if (!repeat?.enclosingRepeatId || repeat.collectionGraphNodeId || repeat.enclosingItemPath)
		return null;
	const componentName = graph.markup.chunks.find(
		(chunk) => chunk.id === `repeat:${repeatId}:row`,
	)?.componentName;
	if (!componentName) return null;
	const rowNames = new Set<string>();
	for (
		let enclosing = graph.keyedRepeats.find(
			(candidate) => candidate.id === repeat.enclosingRepeatId,
		);
		enclosing;
		enclosing = graph.keyedRepeats.find(
			(candidate) => candidate.id === enclosing!.enclosingRepeatId,
		)
	)
		for (const name of rowBoundNames(enclosing)) rowNames.add(name);
	const reads = authoredExpressionReads(repeat.collectionSource, graph, componentName, rowNames);
	return reads ? { source: repeat.collectionSource, componentName, reads } : null;
}
