import {
	projectionNotRenderedError,
	renderSsrData,
	withProjectionSpan,
	type SsrDataReadContext,
	type SsrDataResidue,
	type SsrDataRow,
	type SsrDataSlot,
	type SsrDataStructure,
} from '../ssr-data/renderer.ts';
import type { ProtocolStatePayload } from '@markless/serializer';
import {
	marklessSsrAttachSnapshots,
	marklessComposeState,
	marklessSsrComposeView,
	marklessSsrSpreadProps,
	type MarklessSsrComposedChild,
} from '../fns/ssr.ts';
import { ASYNC_PROTOCOL_VERSION } from '@markless/serializer';
import {
	marklessEnclosingWidgetGraphNodeId,
	marklessInstancePath,
	marklessRowFreeSymbolId,
	marklessRowSegment,
	marklessWithEnclosingWidgetRoots,
} from '../fns/instance-scope.ts';
import { marklessThen, type Awaitable } from '../ssr-data/awaitable.ts';
export { marklessNoteMintedRow } from './evaluator.ts';
import { marklessRosterSeedPass, sharedSeedPass } from './shared-seed-slot.ts';
import {
	childEdgeSurface,
	evaluatePrerenderDataComponent,
	marklessBoundGraphValues,
	readPath,
	edgeRoutes,
	type PrerenderBoundComposer,
	type PrerenderDataDefinition,
	type PrerenderDataSurface,
	type PrerenderLoadSymbol,
	type PrerenderRead,
	type PrerenderRenderData,
	type SsrComposableChildOutput,
	type SsrComposableView,
} from './evaluator.ts';

declare const __MARKLESS_WIDGETS__: boolean;
declare const __MARKLESS_ROW_PROP_VALUES__: boolean;
declare const __MARKLESS_RELAYED_CALLBACKS__: boolean;

export type RepeatRowComponentRender = {
	readonly html: string;
	readonly state: ProtocolStatePayload;
	readonly view: import('@markless/serializer').ProtocolViewPayload;
};

// The graph-node grammar for a shared() instance, restating public-render's
// spelling for the reason INSTANCE_PATH in fns/instance-scope restates its own.
const SHARED_INSTANCE_NODE = /^(?:shared|storage):/;

/**
 * The page's own shared instances, read live for a row born after the page was.
 *
 * A minted row renders without the live graph because its own cells do not exist
 * in it yet, but an app-scoped `shared()` instance is not the row's - it is state
 * the page has been writing since load. Left to its compile-time factory the row
 * paints from an empty queue and joins the DOM wrong, with a follow-up refresh to
 * correct it. A subtree-scoped id is instance-prefixed in page space, so only a
 * app-scoped instance answers here; what the graph lacks keeps its factory.
 * The components inside this one read the same seeds, so theirs are added here.
 */
function liveSharedInstanceSeeds(
	surface: PrerenderDataSurface,
	componentName: string,
	read: PrerenderRead,
	seeded: ReadonlyMap<string, unknown> | undefined,
): ReadonlyMap<string, unknown> | undefined {
	let merged: Map<string, unknown> | undefined;
	const add = (graphNodeId: string) => {
		if (seeded?.has(graphNodeId) || merged?.has(graphNodeId)) return;
		const live = read(graphNodeId, []);
		if (live !== undefined) (merged ??= new Map(seeded ?? [])).set(graphNodeId, live);
	};
	for (const { graphNodeId } of surface.components[componentName]?.initialValues ?? [])
		if (SHARED_INSTANCE_NODE.test(graphNodeId)) add(graphNodeId);
	const seen = new Set<PrerenderDataDefinition>();
	const addInside = (within: PrerenderDataSurface | undefined, name: string): void => {
		const definition = within?.components[name];
		if (!definition || seen.has(definition)) return;
		seen.add(definition);
		for (const graphNodeId of definition.pageCellIds ?? []) add(graphNodeId);
		for (const edge of definition.edges ?? []) addInside(childEdgeSurface(within!, edge), edge.childComponentName);
	};
	addInside(surface, componentName);
	return merged ?? seeded;
}

/**
 * One component edge, rendered for one keyed `@for` row, in page space.
 *
 * This is the same per-row work `renderChild` does - row segment, props off the
 * item, the seed pass, then composition - carved out for a client that has to
 * build a row the server never sent. The row's records are produced here rather
 * than shipped: a component row is one instance per rendered row, so markup
 * could never finish it.
 *
 * The child is evaluated WITHOUT the live graph on purpose. A minted row's cells
 * do not exist in it yet, so reading through it would answer `undefined` for
 * every one of them; the compile-time initial values are what the server's own
 * first render of that row would have used. Values the OWNER holds still cross
 * as props, read live.
 */
export type RepeatRowComponentInput = {
	readonly surface: PrerenderDataSurface;
	readonly ownerComponentName: string;
	/** Absent when `rowChunkId` names the owner's row markup to render whole. */
	readonly componentEdgeId?: string;
	readonly rowChunkId?: string;
	readonly itemPropName?: string;
	readonly item: unknown;
	readonly rowKey: unknown;
	readonly rowIndex: number;
	/** What the row's values that read page state too held when it was drawn, by source; absent, each is worked out now. */
	readonly propValues?: ReadonlyMap<string, unknown>;
	/** Set for a row of a nested list: its own repeat as the module spells it, and the row around it. */
	readonly rowPlace?: Pick<SsrDataRow, 'repeatId' | 'repeatOuter'>;
	/** The segments of the rows around a nested list's row, which lead its own as in the served page. */
	readonly rowPath?: string;
	readonly loadSymbol: PrerenderLoadSymbol;
	readonly read: PrerenderRead;
	readonly idPrefix?: string;
	readonly elementIdScope?: string;
	readonly symbolPrefix?: string;
	/** What stands above an owner another component placed, for symbols the row's edge bound. */
	readonly composer?: PrerenderBoundComposer;
	/**
	 * The live page's widget instances this row is being minted inside, by the
	 * definition id its parts spell. Without them a part reading a widget rooted
	 * outside the row resolves to a fresh instance of its own.
	 */
	readonly enclosingWidgetRoots?: ReadonlyMap<string, string>;
	/**
	 * The live instance path the repeat host stands at. It rides the row's own
	 * segment, because a key is only unique WITHIN one rendered repeat: two
	 * instances of one widget can each mint a row called `file-1`, and ids that
	 * said only `r:file-1:` would be one row to every reader on the page.
	 */
	readonly enclosingInstancePath?: string;
	/** The owner's records for the elements the row projects, which composition files per row. */
	readonly projectedView?: (
		view: import('@markless/serializer').ProtocolViewPayload,
		chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
		chunkId: string | undefined,
		structure: SsrDataStructure,
		idPrefix: string,
	) => import('@markless/serializer').ProtocolViewPayload | undefined;
};

export function renderRepeatRowComponent(
	given: RepeatRowComponentInput,
): Awaitable<RepeatRowComponentRender> {
	const input: RepeatRowComponentInput = {
		...given,
		// The resume loader spells what a symbol reads from the page; this render, like the server's, from the symbol's own file.
		loadSymbol: (symbolId) =>
			marklessThen(given.loadSymbol(symbolId) as Awaitable<{ readonly marklessScopedBase?: unknown } | undefined>, (loaded) => loaded?.marklessScopedBase ?? loaded),
	};
	// A refusal still answers as a rejection, so only a warm render skips the wait.
	try {
		if (!input.enclosingWidgetRoots?.size) return renderRowComponentEdge(input);
		const load =
			(typeof __MARKLESS_WIDGETS__ === 'undefined' || __MARKLESS_WIDGETS__) && !standsIn && input.surface.components[input.ownerComponentName]?.standsIn;
		// Loaded before the roots are held for this row, so nothing drawn meanwhile meets them.
		if (load) return load().then((loaded) => ((standsIn = loaded), renderRepeatRowComponent(given)));
		// The row's graph ids compose behind the owner's symbol prefix (an island
		// segment, a composed child's edge), so the held segment carries it too.
		return marklessWithEnclosingWidgetRoots(
			marklessInstancePath((input.symbolPrefix ?? '') + rowSegmentOf(input)),
			input.enclosingWidgetRoots,
			() => renderRowComponentEdge(input),
		);
	} catch (error) {
		return Promise.reject(error);
	}
}

export function rowSegmentOf(input: {
	readonly rowKey: unknown;
	readonly enclosingInstancePath?: string;
	readonly rowPath?: string;
}): string {
	return (
		(input.rowPath ?? '') +
		marklessRowSegment((input.enclosingInstancePath ?? '') + String(input.rowKey))
	);
}

// Kept once loaded, so a later row is drawn without waiting.
let standsIn: typeof import('../fns/stands-in.ts') | undefined;

function renderRowComponentEdge(
	input: RepeatRowComponentInput,
): Awaitable<RepeatRowComponentRender> {
	const definition = input.surface.components[input.ownerComponentName];
	if (!definition)
		throw new Error(`MARKLESS_PRERENDER_DATA_COMPONENT_MISSING: ${input.ownerComponentName}`);
	const ownerIdPrefix = input.idPrefix ?? '',
		ownerSymbolPrefix = input.symbolPrefix ?? '',
		rowSegment = rowSegmentOf(input),
		// The seed pass asks for a widget's nodes by the bare id the module spells,
		// which names no instance at all; the enclosing root is what turns it into
		// the live widget's node rather than a page-space one nothing ever wrote.
		enclosingRoots = input.enclosingWidgetRoots,
		read: PrerenderRead = enclosingRoots?.size
			? (graphNodeId, path) =>
					input.read(marklessEnclosingWidgetGraphNodeId(graphNodeId, enclosingRoots), path)
			: input.read;
	// A component further down reads the row component's props by its place in the module.
	const composer: PrerenderBoundComposer = {
		symbolPrefix: ownerSymbolPrefix,
		module: { rootPrefix: ownerSymbolPrefix, instanceReads: new Map([[ownerSymbolPrefix, read]]) },
		...input.composer,
		read,
	};
	const readDecision = (source: string | undefined, context: SsrDataReadContext | undefined) => {
		if (
			(typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) &&
			input.propValues?.has(source!) &&
			(!context || context.repeatItem === input.item)
		)
			return input.propValues.get(source!);
		return source &&
		definition.readResidue?.(
			{ kind: 'authored-expression', source },
			{
				repeatItem: context?.repeatItem ?? input.item,
				repeatIndex: context?.repeatIndex ?? input.rowIndex,
				repeatId: context ? context.repeatId : input.rowPlace?.repeatId,
				repeatOuter: context ? context.repeatOuter : input.rowPlace?.repeatOuter,
				read,
				idPrefix: ownerIdPrefix,
			},
		);
	};
	const ownerChunks = input.surface.renderData.chunks.filter(
		(chunk) => chunk.componentName === input.ownerComponentName,
	);
	const rowEdgeChildProps = (
		forEdge: NonNullable<PrerenderDataDefinition['edges']>[number],
		context: SsrDataReadContext | undefined,
		itemPropName: string | undefined,
	): { readonly props: Record<string, unknown>; readonly callbacks: Record<string, string> } => {
		const childProps: Record<string, unknown> = {};
		const callbacks: Record<string, string> = {};
		for (const prop of forEdge.props) {
			if (prop.name === itemPropName) {
				childProps[prop.name] = input.item;
			} else if (prop.kind === 'spread' && prop.graphNodeId) {
				Object.assign(
					childProps,
					marklessSsrSpreadProps(read(prop.graphNodeId, prop.path ?? []), prop.excludeNames),
				);
			} else if (prop.kind === 'graph-reference' && prop.graphNodeId) {
				childProps[prop.name] = read(prop.graphNodeId, prop.path ?? []);
			} else if (
				prop.kind === 'element-handle-id' &&
				prop.graphNodeId &&
				definition.readResidue
			) {
				childProps[prop.name] = definition.readResidue(
					{ kind: 'element-handle-id', handleGraphNodeId: prop.graphNodeId },
					{ read, idPrefix: ownerIdPrefix, elementIdScope: input.elementIdScope },
				);
			} else if (prop.kind === 'absent') {
				childProps[prop.name] = undefined;
			} else if (prop.kind === 'serializable' && 'value' in prop) {
				childProps[prop.name] = prop.value;
			} else if (prop.kind === 'callback') {
				const symbolId = forEdge.boundSymbols?.[prop.name] ?? prop.symbolId;
				if (
					symbolId &&
					((typeof __MARKLESS_RELAYED_CALLBACKS__ !== 'undefined' &&
						!__MARKLESS_RELAYED_CALLBACKS__) ||
						!prop.relays ||
						read('prop:props', ['__marklessSsrCallbacks', prop.relays]))
				)
					callbacks[prop.name] = ownerSymbolPrefix + symbolId;
			} else if (prop.source !== undefined && definition.readResidue) {
				childProps[prop.name] = readDecision(prop.source, context);
			} else {
				throw new Error(`MARKLESS_PRERENDER_PROP_UNDERIVABLE: ${prop.name}`);
			}
		}
		if (Object.keys(callbacks).length > 0) childProps.__marklessSsrCallbacks = callbacks;
		return { props: childProps, callbacks };
	};
	const projected: Array<MarklessSsrComposedChild> = [];
	const projectedOutputs: Array<Awaited<ReturnType<typeof evaluatePrerenderDataComponent>>> = [];
	// A part placed in the row renders in the row's identity and composes beside the row's own child.
	const renderPart = (
		slot: Extract<SsrDataSlot, { readonly kind: 'child-component' }>,
		context: SsrDataReadContext,
	) => {
		const projectedEdge = (definition.edges ?? []).find(
			(candidate) => candidate.id === slot.componentEdgeId,
		);
		if (!projectedEdge)
			throw new Error(`MARKLESS_PRERENDER_CHILD_MISSING: ${slot.componentEdgeId}`);
		const partSurface = childEdgeSurface(input.surface, projectedEdge);
		if (!partSurface)
			throw new Error(
				`MARKLESS_PRERENDER_DATA_COMPONENT_MISSING: ${projectedEdge.childComponentName}`,
			);
		const part = rowEdgeChildProps(projectedEdge, context, undefined);
		const partSeeds = liveSharedInstanceSeeds(
			partSurface,
			projectedEdge.childComponentName,
			read,
			context.sharedSeeds,
		);
		return marklessThen(
			evaluatePrerenderDataComponent({
				surface: partSurface,
				componentName: projectedEdge.childComponentName,
				props:
					context.projectionHtml === undefined
						? part.props
						: { ...part.props, children: context.projectionHtml },
				idPrefix: ownerIdPrefix + rowSegment + projectedEdge.hostPrefix,
				elementIdScope: input.elementIdScope,
				symbolPrefix: ownerSymbolPrefix + rowSegment + projectedEdge.symbolPrefix,
				boundSymbols: projectedEdge.boundSymbols,
				composer,
				...(partSurface === input.surface && { module: composer.module }),
				graphProps: edgeRoutes(definition, projectedEdge, read),
				loadSymbol: input.loadSymbol,
				graph: undefined,
				requireHtml: true,
				...(partSeeds ? { sharedSeeds: partSeeds } : {}),
				boundGraphValues: marklessBoundGraphValues(
					undefined,
					partSurface,
					projectedEdge.props,
					read,
				),
			}),
			(partOutput) => {
				projectedOutputs.push(partOutput);
				projected.push({
					output: partOutput as SsrComposableChildOutput,
					hostPrefix: rowSegment + projectedEdge.hostPrefix,
					symbolPrefix: ownerSymbolPrefix + rowSegment + projectedEdge.symbolPrefix,
					graphProps: edgeRoutes(definition, projectedEdge, read),
					boundSymbols: projectedEdge.boundSymbols ?? {},
					callbackProps: part.callbacks,
					childrenWidgetRoot: sharedSeedPass()?.childrenWidgetRoot?.(
						partSurface,
						projectedEdge.childComponentName,
					),
					widgetFallbacks: sharedSeedPass()?.widgetFallbacks?.(
						partSurface,
						projectedEdge.childComponentName,
					),
				});
				return partOutput;
			},
		);
	};
	const seedPart = (
		slot: Extract<SsrDataSlot, { readonly kind: 'child-component' }>,
		context: SsrDataReadContext,
	) =>
		marklessRosterSeedPass(context.sharedSeeds, () =>
			sharedSeedPass()?.(
				{
					surface: input.surface,
					instancePath: ownerSymbolPrefix,
					loadSymbol: input.loadSymbol,
					symbolPrefix: marklessRowFreeSymbolId(ownerSymbolPrefix, ownerSymbolPrefix),
					rowSegment,
					readEdgeProp: (prop) => readDecision(prop.source, context),
				},
				definition,
				slot,
				read,
				context.sharedSeeds,
			),
		);
	const readRow = (residue: SsrDataResidue, context: SsrDataReadContext) => {
		if (residue.kind === 'repeat-item') return readPath(context.repeatItem, residue.path);
		if (residue.kind === 'graph-read') return read(residue.graphNodeId, residue.path);
		if (
			(typeof __MARKLESS_ROW_PROP_VALUES__ === 'undefined' || __MARKLESS_ROW_PROP_VALUES__) &&
			residue.kind === 'authored-expression' &&
			input.propValues?.has(residue.source) &&
			context.repeatItem === input.item
		)
			return input.propValues.get(residue.source);
		if (definition.readResidue)
			return definition.readResidue(residue, {
				repeatItem: context.repeatItem,
				repeatIndex: context.repeatIndex,
				repeatId: context.repeatId,
				repeatOuter: context.repeatOuter,
				read,
				idPrefix: ownerIdPrefix,
				elementIdScope: input.elementIdScope,
			});
		throw new Error('MARKLESS_PRERENDER_RESIDUE_MISSING');
	};
	const selectBranchArm: RowChunkScope['selectBranchArm'] = (slot, context) => {
		const branch = (definition.branches ?? []).find(
			(candidate) => candidate.branchSiteId === slot.branchSiteId,
		);
		const value = readDecision(branch?.armIndexSource ?? branch?.testSource, context);
		if (!branch?.armTests) return value ? 0 : 1;
		const match = branch.armTests.findIndex(
			(candidate) => candidate !== null && Object.is(candidate, value),
		);
		return match >= 0 ? match : branch.armTests.indexOf(null);
	};
	// The row's own draw meets no widget root above it, so what those roots hand down is read off the live page.
	const around =
		(typeof __MARKLESS_WIDGETS__ === 'undefined' || __MARKLESS_WIDGETS__) && definition.standsIn
			? standsIn?.rowStandsIn(input, rowSegment, read, readDecision)
			: undefined;
	const rowChunkId =
		input.rowChunkId ?? definition.selectOptions?.rowChunkId(ownerChunks, input.componentEdgeId);
	if (rowChunkId)
		return renderRowChunk(input, rowChunkId, {
			definition,
			ownerChunks,
			ownerIdPrefix,
			rowSegment,
			readRow,
			selectBranchArm,
			seedPart,
			renderPart,
			projected,
			projectedOutputs,
			sharedSeeds: around,
		});
	const edge = (definition.edges ?? []).find(
		(candidate) => candidate.id === input.componentEdgeId,
	);
	if (!edge) throw new Error(`MARKLESS_PRERENDER_CHILD_MISSING: ${input.componentEdgeId}`);
	const hostPrefix = rowSegment + edge.hostPrefix,
		symbolPrefix = rowSegment + edge.symbolPrefix;
	// The projection chunk is a fact of the owner's own markup, so the row record
	// names the edge and this render reads the chunk off the surface.
	const projectionChunkId = ownerChunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) =>
			slot.kind === 'child-component' &&
			slot.componentEdgeId === input.componentEdgeId &&
			slot.projectionChunkId
				? [slot.projectionChunkId]
				: [],
		),
	)[0];
	const { props: childProps, callbacks } = rowEdgeChildProps(
		edge,
		undefined,
		input.itemPropName,
	);
	const childSurface = childEdgeSurface(input.surface, edge);
	if (!childSurface)
		throw new Error(`MARKLESS_PRERENDER_DATA_COMPONENT_MISSING: ${edge.childComponentName}`);
	return marklessThen(
		sharedSeedPass()?.(
			{
				surface: input.surface,
				instancePath: ownerSymbolPrefix,
				loadSymbol: input.loadSymbol,
				symbolPrefix: marklessRowFreeSymbolId(ownerSymbolPrefix, ownerSymbolPrefix),
				rowSegment,
				readEdgeProp: (prop) => readDecision(prop.source, undefined),
			},
			definition,
			{ componentEdgeId: edge.id, ...(projectionChunkId ? { projectionChunkId } : {}) },
			read,
			around,
		),
		(sharedSeeds) => {
			// The projected children are the OWNER's markup rendered inside this row, so
			// they render here - in the row's identity - and compose beside the row's own
			// child exactly as the served path composes them.
			const projecting = projectionChunkId
				? renderSsrData({
						renderData: {
							...input.surface.renderData,
							root: {
								componentName: input.ownerComponentName,
								templateId: projectionChunkId,
							},
							chunks: ownerChunks,
							branches: definition.branches ?? [],
							boundaries: definition.boundaries ?? [],
						},
						idPrefix: ownerIdPrefix,
						projectionSegment: definition.rowHosts?.segment,
						attributeName: definition.attributeName,
						selectOptions: definition.selectOptions,
						...(sharedSeeds ? { sharedSeeds } : {}),
						rootContext: {
							item: input.item,
							index: input.rowIndex,
							key: input.rowKey,
							...input.rowPlace,
							hostSegment: rowSegment,
						},
						read: readRow,
						seedChild: seedPart,
						renderChild: renderPart,
						selectBranchArm,
					})
				: undefined;
			const renderRowChild = (children?: string) =>
				evaluatePrerenderDataComponent({
					surface: childSurface,
					componentName: edge.childComponentName,
					props: children === undefined ? childProps : { ...childProps, children },
					idPrefix: ownerIdPrefix + hostPrefix,
					elementIdScope: input.elementIdScope,
					symbolPrefix: ownerSymbolPrefix + symbolPrefix,
					boundSymbols: edge.boundSymbols,
					composer,
					...(childSurface === input.surface && { module: composer.module }),
					graphProps: edgeRoutes(definition, edge, read),
					loadSymbol: input.loadSymbol,
					graph: undefined,
					requireHtml: true,
					sharedSeeds: liveSharedInstanceSeeds(
						childSurface,
						edge.childComponentName,
						read,
						sharedSeeds,
					),
					boundGraphValues: marklessBoundGraphValues(undefined, childSurface, edge.props, read),
				});
			return marklessThen(projecting, (projection) =>
				marklessThen(
					projection
						? marklessThen(
								withProjectionSpan(projection.structureTokens, (mark) =>
									renderRowChild(mark + projection.html),
								),
								(placed) => {
									if (!placed.consumed)
										throw projectionNotRenderedError(edge.childComponentName, edge.id);
									return placed.result;
								},
							)
						: renderRowChild(),
					(output) => {
					// No asyncBoundaryId here or on a part: the @try around the row is outside this render, so its @if records stay the row's own.
					const child: MarklessSsrComposedChild = {
						output: output as SsrComposableChildOutput,
						hostPrefix,
						// Host ids take the owner's prefix through composition's own
						// argument; symbol ids have no such channel and take it here.
						symbolPrefix: ownerSymbolPrefix + symbolPrefix,
						graphProps: edgeRoutes(definition, edge, read),
						boundSymbols: edge.boundSymbols ?? {},
						callbackProps: callbacks,
						childrenWidgetRoot: sharedSeedPass()?.childrenWidgetRoot?.(
							childSurface,
							edge.childComponentName,
						),
						widgetFallbacks: sharedSeedPass()?.widgetFallbacks?.(
							childSurface,
							edge.childComponentName,
						),
					};
					// Projected first, the order the served path pushes them in: the projection
					// renders before the component it is written into.
					const children = [...projected, child];
					// The row chunk is nothing but this edge, so the child's own structure IS the row's.
					return composeOwnerRow(definition, input, ownerChunks, projectionChunkId, output, children, [...projectedOutputs, output], []);
					},
				),
			);
		},
	);
}

type RowChunkScope = {
	readonly definition: PrerenderDataDefinition;
	readonly ownerChunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>;
	readonly ownerIdPrefix: string;
	readonly rowSegment: string;
	readonly sharedSeeds: ReadonlyMap<string, unknown> | undefined;
	readonly readRow: (residue: SsrDataResidue, context: SsrDataReadContext) => unknown;
	readonly selectBranchArm: NonNullable<Parameters<typeof renderSsrData>[0]['selectBranchArm']>;
	readonly seedPart: NonNullable<Parameters<typeof renderSsrData>[0]['seedChild']>;
	readonly renderPart: NonNullable<Parameters<typeof renderSsrData>[0]['renderChild']>;
	readonly projected: Array<MarklessSsrComposedChild>;
	readonly projectedOutputs: ReadonlyArray<{ readonly state?: ProtocolStatePayload }>;
};

// The owner's whole row chunk, rendered the way the served page rendered it: the
// compiler admits only rows whose arm choice and values come from the row itself.
function renderRowChunk(
	input: RepeatRowComponentInput,
	rowChunkId: string,
	scope: RowChunkScope,
): Awaitable<RepeatRowComponentRender> {
	const { definition } = scope;
	return marklessThen(
		renderSsrData({
			renderData: {
				...input.surface.renderData,
				root: { componentName: input.ownerComponentName, templateId: rowChunkId },
				chunks: scope.ownerChunks,
				branches: definition.branches ?? [],
				boundaries: definition.boundaries ?? [],
			},
			idPrefix: scope.ownerIdPrefix,
			projectionSegment: definition.rowHosts?.segment,
			sharedSeeds: scope.sharedSeeds,
			rowSegment: () => scope.rowSegment,
			attributeName: definition.attributeName,
			selectOptions: definition.selectOptions,
			rootContext: { item: input.item, index: input.rowIndex, key: input.rowKey, ...input.rowPlace },
			read: scope.readRow,
			seedChild: scope.seedPart,
			renderChild: scope.renderPart,
			selectBranchArm: scope.selectBranchArm,
		}),
		// The owner's @try records, named by the row each one renders in.
		(rendered) =>
			composeOwnerRow(definition, input, scope.ownerChunks, rowChunkId, rendered, scope.projected, scope.projectedOutputs, definition.view.asyncBoundaries),
	);
}

/** View composition first, then state, the order composition requires. */
function composeOwnerRow(
	definition: PrerenderDataDefinition,
	input: RepeatRowComponentInput,
	chunks: ReadonlyArray<PrerenderRenderData['chunks'][number]>,
	chunkId: string | undefined,
	{ html, structure }: { readonly html: string; readonly structure?: SsrDataStructure },
	children: ReadonlyArray<MarklessSsrComposedChild>,
	outputs: RowChunkScope['projectedOutputs'],
	asyncBoundaries: import('@markless/serializer').ProtocolViewPayload['asyncBoundaries'],
): RepeatRowComponentRender {
	const idPrefix = input.idPrefix ?? '';
	const asyncSnapshots = outputs.flatMap((composed) =>
		(composed.state?.computed ?? []).flatMap((computed) =>
			computed.async && computed.snapshot
				? [{ graphNodeId: computed.graphNodeId, snapshot: computed.snapshot }]
				: [],
		),
	);
	const { view } = marklessSsrComposeView(
		structure!,
		{
			...((definition.rowSpreads ?? input.projectedView)?.(
				definition.view,
				chunks,
				chunkId,
				structure!,
				idPrefix,
				input,
			) ?? emptyRowView()),
			asyncBoundaries,
		} as SsrComposableView,
		definition.rowHosts?.follow?.(children) ?? children,
		asyncSnapshots,
		idPrefix,
	);
	return {
		html,
		state: marklessSsrAttachSnapshots(marklessComposeState(emptyRowState(), children), asyncSnapshots),
		view,
	};
}

function emptyRowState(): ProtocolStatePayload {
	return { version: ASYNC_PROTOCOL_VERSION, cells: [], computed: [] };
}

function emptyRowView(): import('@markless/serializer').ProtocolViewPayload {
	return {
		version: ASYNC_PROTOCOL_VERSION,
		locators: [],
		events: [],
		domUpdates: [],
		behaviors: [],
		elementHandles: [],
		asyncBoundaries: [],
	};
}

