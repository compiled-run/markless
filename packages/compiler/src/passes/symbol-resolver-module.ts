import { ASYNC_PROTOCOL_VERSION, protocolInstancePath, protocolInstanceQualifies } from '@markless/serializer';
import { MARKLESS_SYMBOL_UNKNOWN } from '@markless/web/fns/symbol-unknown';
import type { SymbolResolverModuleInput, SymbolResolverModuleManifest } from '../artifacts.ts';
import { memberStep } from '../artifact-helpers/names.ts';
import { decodeBoundRow, factorBoundRows, type JsonBoundRow } from './bound-row-table.ts';

const SMALL_SYMBOL_SWITCH_LIMIT = 3;

export function createSymbolResolverModuleManifest(
	input: SymbolResolverModuleInput,
): SymbolResolverModuleManifest {
	const moduleUrls: string[] = [];
	const exportNames: string[] = [];
	const moduleIndexes = new Map<string, number>();
	const exportIndexes = new Map<string, number>();
	const symbols: Record<string, readonly [moduleIndex: number, exportIndex: number]> = {};

	for (const symbol of input.symbols) {
		const moduleIndex = tableIndex(moduleIndexes, moduleUrls, symbol.chunk);
		const exportIndex = tableIndex(exportIndexes, exportNames, symbol.exportName);
		symbols[symbol.id] = [moduleIndex, exportIndex];
	}

	return [
		ASYNC_PROTOCOL_VERSION,
		input.buildId ?? null,
		input.resolverId ?? null,
		moduleUrls,
		exportNames,
		symbols,
	];
}

export function emitSymbolResolverModule(input: SymbolResolverModuleInput): string {
	const manifest = createSymbolResolverModuleManifest(input);
	const shape = boundResolverShape(input);
	if (!shape) {
		return input.symbols.length > 0 && input.symbols.length <= SMALL_SYMBOL_SWITCH_LIMIT
			? emitSmallSymbolResolverModule(input)
			: emitTableSymbolResolverModule(manifest, input.literalImports);
	}
	const shared = input.helpersModuleId;
	return [
		...(shared
			? [
					`import { ${boundResolverHelperNames(shape).join(', ')} } from ${JSON.stringify(shared)};`,
					'',
				]
			: boundResolverImports(shape)),
		'export const symbolManifest = ',
		JSON.stringify(shippedManifest(manifest, input.literalImports)),
		';',
		'',
		input.literalImports
			? literalModuleLoads(manifest)
			: 'const moduleUrls = symbolManifest[3];',
		'const exportNames = symbolManifest[4];',
		'const symbolRows = symbolManifest[5];',
		...boundRowLookup(input.boundSymbols ?? [], !shared),
		...(shared ? [] : ['const callbackRoute = "callback-route";']),
		'',
		...emitLoadSymbolFunction(input.literalImports === true, true),
		'',
		'async function loadBoundSymbol(bound) {',
		shape.scopesInstances
			? '	const base = instanceScopedBase(await loadSymbol(bound.baseSymbolId), bound);'
			: '	const base = await loadSymbol(bound.baseSymbolId);',
		...(shape.callsBack
			? [
					`	return marklessCallsBack(bound, (context, pending) => createCaptureContext(context, bound, pending), (context, capture) => base({ ...context, ${shape.importedCaptureRows ? 'graph: createBoundGraph(context, bound, capture), ' : ''}capture }));`,
				]
			: shape.importedCaptureRows
			? [
					'\treturn async (context) => {',
					'\t\tconst capture = createCaptureContext(context, bound);',
					'\t\treturn base({ ...context, graph: createBoundGraph(context, bound, capture), capture });',
					'\t};',
				]
			: ['	return (context) => base({ ...context, capture: createCaptureContext(context, bound) });']),
		'}',
		'',
		...(shared ? [] : boundResolverHelperLines(shape)),
	].join('\n');
}

/** The module a resolver names as `helpersModuleId`: the bound-row code all resolvers of one helpers variant share. */
export function emitSymbolResolverHelpersModule(input: SymbolResolverModuleInput): string {
	const shape = boundResolverShape(input);
	if (!shape) throw new Error('A resolver that binds no symbol has no bound-row helpers.');
	return [
		...boundResolverImports(shape),
		'const callbackRoute = "callback-route";',
		`const decodeBoundRow = ${decodeBoundRow.toString()};`,
		'',
		...boundResolverHelperLines(shape),
		`export { ${boundResolverHelperNames(shape).join(', ')} };`,
		'',
	].join('\n');
}

/** Names the bound-row helpers `input` needs; resolvers with the same variant can share one helpers module. */
export function symbolResolverHelpersVariant(input: SymbolResolverModuleInput): string | undefined {
	const shape = boundResolverShape(input);
	return shape && Object.values(shape).map(Number).join('');
}

type BoundResolverShape = {
	readonly scopesInstances: boolean;
	readonly scopesWidgetGraphs: boolean;
	readonly rowed: boolean;
	readonly keyedCallbackRows: boolean;
	readonly keyedRowLocals: boolean;
	readonly callbackRowItems: boolean;
	readonly callbackWriters: boolean;
	readonly callbackCallers: boolean;
	readonly routesCallbackSlots: boolean;
	readonly readsRowValues: boolean;
	readonly importedCaptureRows: boolean;
	readonly callsBack: boolean;
	readonly scopesHostHandles: boolean;
	readonly placesRowHandles: boolean;
	readonly placesOwnRowHandles: boolean;
	readonly placesRowValues: boolean;
};

function boundResolverShape(input: SymbolResolverModuleInput): BoundResolverShape | undefined {
	if ((input.boundSymbols?.length ?? 0) === 0) return undefined;
	const scopesInstances = (input.boundSymbols ?? []).some((row) => row.instancePath);
	// Which space an id belongs to is a runtime reading, not a prefix: a shared id
	// belongs to its widget root, a storage id to the page. Only a resolver that
	// binds a symbol reaching such an id imports that rule; the rest stay
	// self-contained on the plain instance prefix.
	const scopesWidgetGraphs =
		scopesInstances &&
		(input.symbols.some((symbol) => symbol.captureSymbol?.touchesPageSpaceGraph) ||
			(input.boundSymbols ?? []).some((row) => row.touchesPageSpaceGraph) ||
			(input.boundSymbols ?? []).some((row) =>
				row.captureSlots.some(
					(slot) =>
						slot.route.kind === 'graph-reference' &&
						protocolInstanceQualifies(slot.route.graphNodeId) === false,
				),
			));
	// A slot route reads its answering symbol id out of the graph, so only a page
	// whose parts actually escape a widget callback carries the extra branch.
	const rowed = scopesInstances && (input.boundSymbols ?? []).some((row) => row.rowPieces);
	const keyedCallbackRows = (input.boundSymbols ?? []).some((row) =>
		row.captureSlots.some(
			(slot) => slot.route.kind === 'callback-route' && slot.route.callbackRowPieces !== undefined,
		),
	);
	const keyedRowLocals = (input.boundSymbols ?? []).some((row) =>
		row.captureSlots.some((slot) => slot.route.kind === 'row-local' && slot.route.rows),
	);
	const callbackRoute = (field: 'rowItems' | 'writerPieces') =>
		rowed &&
		(input.boundSymbols ?? []).some((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'callback-route' && slot.route[field] !== undefined),
		);
	const callbackRowItems = callbackRoute('rowItems');
	const callbackWriters = callbackRoute('writerPieces');
	const callbackCallers = (input.boundSymbols ?? []).some((row) =>
		row.captureSlots.some((slot) => slot.route.kind === 'callback-route' && slot.route.callerEdges !== undefined),
	);
	const routesCallbackSlots = (input.boundSymbols ?? []).some((row) =>
		row.captureSlots.some((slot) => slot.route.kind === 'callback-slot-route'),
	);
	return {
		scopesInstances,
		scopesWidgetGraphs,
		rowed,
		keyedCallbackRows,
		keyedRowLocals,
		callbackRowItems,
		callbackWriters,
		callbackCallers,
		routesCallbackSlots,
		readsRowValues: (input.boundSymbols ?? []).some((row) =>
			row.captureSlots.some((slot) => slot.route.kind === 'callback-route' && slot.route.value),
		),
		importedCaptureRows: input.importedCaptureRows === true,
		callsBack: (input.boundSymbols ?? []).some((row) =>
			row.captureSlots.some((slot) => isCallbackRoute(slot.route.kind)),
		),
		scopesHostHandles: (input.boundSymbols ?? []).some((row) => row.hostPath),
		placesRowHandles: (input.boundSymbols ?? []).some((row) => row.rowPieces && row.readsElementHandle),
		placesOwnRowHandles: (input.boundSymbols ?? []).some(
			(row) => row.rowPieces && row.readsElementHandle === 'own',
		),
		placesRowValues: (input.boundSymbols ?? []).some(readsValueInRow),
	};
}

// Reads a node of a component in the row, where element ids spell another path than instance ids do.
function readsValueInRow(row: NonNullable<SymbolResolverModuleInput['boundSymbols']>[number]): boolean {
	const pieces = row.rowPieces ?? [];
	const inRow = pieces.findIndex(([, , rows]) => rows > 0);
	if (inRow < 0 || !pieces.some(([host, instance]) => host !== instance)) return false;
	const below = pieces.slice(inRow + 1).reduce((length, [, instance]) => length + instance.length, 0);
	const rowComponent = (row.instancePath ?? '').slice(0, below ? -below : undefined);
	return row.captureSlots.some(
		({ route }) =>
			route.kind === 'graph-reference' &&
			protocolInstanceQualifies(route.graphNodeId) !== false &&
			protocolInstancePath(route.graphNodeId).startsWith(rowComponent),
	);
}

const isCallbackRoute = (kind: string) => kind === 'callback-route' || kind === 'callback-slot-route';

function boundResolverHelperNames(shape: BoundResolverShape): string[] {
	return [
		'decodeBoundRow',
		...(shape.scopesInstances ? ['instanceScopedBase'] : []),
		...(shape.importedCaptureRows ? ['createBoundGraph'] : []),
		...(shape.callsBack ? ['marklessCallsBack'] : []),
		'createCaptureContext',
		'runGeneratedSymbolChunkInitializers',
		'createUnknownSymbolError',
	];
}

function boundResolverImports({
	scopesWidgetGraphs,
	routesCallbackSlots,
	readsRowValues,
	rowed,
	keyedRowLocals,
	callbackRowItems,
	callbackWriters,
	callbackCallers,
	keyedCallbackRows,
	scopesHostHandles,
	placesRowHandles,
	placesOwnRowHandles,
	callsBack,
}: BoundResolverShape): string[] {
	const rowHandleImports = [
		...(placesOwnRowHandles ? ['marklessRowBoundHostScope'] : []),
		...(placesRowHandles && scopesWidgetGraphs && (scopesHostHandles || placesOwnRowHandles) ? ['marklessRowBoundHandleId'] : []),
	];
	return [
		...(scopesWidgetGraphs
			? [
					`import { marklessComposedGraphNodeId, marklessGraphWidgetRegistry, marklessWidgetHandleId } from '@markless/web/fns/instance-scope';`,
					'',
				]
			: []),
		...(callsBack
			? [`import { marklessCallsBack, marklessTrackCallback } from '@markless/web/fns/callback-calls';`, '']
			: []),
		...(routesCallbackSlots
			? [`import { marklessCallbackSlotTarget, marklessInvokeCallbackSlot } from '@markless/web/fns/callback-slot';`, '']
			: []),
		...(readsRowValues
			? [`import { marklessRowValue } from '@markless/web/fns/row-value';`, '']
			: []),
		...(callbackCallers
			? [`import { marklessWriterRowGraph } from '@markless/web/fns/row-bound-path';`, '']
			: []),
		...(rowed
			? [
					`import { marklessRowBoundId, marklessRowBoundGraphNodeId, marklessRowBoundPath${keyedRowLocals ? ', marklessRowLocal' : ''}${keyedCallbackRows ? ', marklessRowBoundCallbackGraph' : ''}${callbackRowItems ? ', marklessRowItems' : ''}${callbackWriters ? ', marklessRowWriterGraph' : ''} } from '@markless/web/fns/row-bound-path';`,
					...(rowHandleImports.length > 0
						? [`import { ${rowHandleImports.join(', ')} } from '@markless/web/fns/row-bound-handle';`]
						: []),
					'',
				]
			: []),
	];
}

function boundResolverHelperLines({
	scopesInstances,
	scopesWidgetGraphs,
	rowed,
	keyedCallbackRows,
	keyedRowLocals,
	callbackRowItems,
	callbackWriters,
	callbackCallers,
	routesCallbackSlots,
	readsRowValues,
	importedCaptureRows,
	callsBack,
	scopesHostHandles,
	placesRowHandles,
	placesOwnRowHandles,
	placesRowValues,
}: BoundResolverShape): string[] {
	const caller = callbackRowItems ? 'caller' : 'context';
	return [
		...(scopesInstances ? instanceScopeLines(scopesWidgetGraphs, rowed, scopesHostHandles, placesRowHandles, placesOwnRowHandles) : []),
		...(importedCaptureRows ? boundGraphLines() : []),
		`function createCaptureContext(context, bound${callsBack ? ', pending' : ''}) {`,
		'	const slots = {};',
		'	for (const slot of bound.captureSlots) slots[slot.slotId] = slot;',
		// The composer's instance path rides the callback id, so the callback runs on the page graph; this scope would qualify it twice.
		...(callsBack
			? [
					'	const target = (route) => {',
					...(routesCallbackSlots
						? [
								'		if (route.kind === "callback-slot-route") return marklessCallbackSlotTarget(context, route.graphNodeId, bound.instancePath);',
							]
						: []),
					...(callbackRowItems
						? ['		const caller = route.rowItems ? { ...context, locals: { ...context.locals, ...marklessRowItems(bound, context.graph, route) } } : context;']
						: []),
					...(rowed && keyedCallbackRows
						? [
								`		if (route.callbackRowPieces !== undefined) return [(context.graph?.marklessInstancePath || "") + route.callbackSymbolId, { ...${caller}, graph: marklessRowBoundCallbackGraph(bound, context.graph, route.callbackRowPieces) }];`,
							]
						: []),
					`		return [${rowed ? 'marklessRowBoundId(bound, context.graph, route.callbackSymbolId)' : '(context.graph?.marklessInstancePath || "") + route.callbackSymbolId'}, { ...${caller}, graph: ${callbackCallers ? 'route.callerEdges ? marklessWriterRowGraph(context.graph, route.callerEdges) : ' : ''}${callbackWriters ? 'route.writerPieces === undefined ? context.graph?.marklessPageGraph ?? context.graph : marklessRowWriterGraph(bound, context.graph, route.writerPieces)' : 'context.graph?.marklessPageGraph ?? context.graph'} }];`,
					'	};',
				]
			: []),
		'	const capture = {',
		'		read(slotId) {',
		'			const slot = requiredCaptureSlot(slots, slotId);',
		'			const route = slot.route;',
		'			if (route.kind === "compiler-known-constant") return (slot.path ?? []).reduce((value, key) => value == null ? value : value[key], route.value);',
		// A consumer's element() handle passed as a prop routes to the handle's
		// graph node, and the graph holds no DOM node: the page's handle registry
		// is the only place the live element lives.
		'			if (route.kind === "graph-reference") {',
		'				const handle = elementHandleRoute(context, route);',
		`				return handle ? handle.value : context.graph.read(${placesRowValues ? 'marklessRowBoundId(bound, { marklessRowHostPath: context.graph.marklessRowHostPath }, route.graphNodeId)' : 'route.graphNodeId'}, route.path ?? []);`,
		'			}',
		// A prop the root forwarded from its own props: the root's props are the page-space `prop:props` cell.
		'			if (route.kind === "passthrough-route") return context.graph.read("prop:props", [route.propName, ...(route.path ?? []), ...(slot.path ?? [])]);',
		`			if (route.kind === "row-local") return route.path.reduce((value, key) => value == null ? value : value[key], ${rowed && keyedRowLocals ? 'route.rows ? marklessRowLocal(bound, context.graph, route) : ' : ''}context.locals?.[route.itemName]);`,
		// A prop the child's module could only read as a value may be filled with a callback here.
		...(readsRowValues ? ['			if (route.kind === callbackRoute && route.value) return marklessRowValue(capture.invoke(slotId, []), route.value);'] : []),
		'			if (route.kind === callbackRoute || route.kind === "callback-slot-route") return (...args) => capture.invoke(slotId, args);',
		'			throw new Error(`Capture slot ${slotId} is a callback route`);',
		'		},',
		...(callsBack ? ['		target,'] : []),
		'		invoke(slotId, args) {',
		'			const route = requiredCaptureSlot(slots, slotId).route;',
		// Two different things reach this fold, and only one of them is legitimate.
		// A valueless constant means the edge genuinely passed no callback for an
		// optional/guarded call site, so the call no-ops like `?.()`. A constant
		// that carries a VALUE means the claim never bound to a callback at all —
		// capture analysis refuses that build (`MARKLESS_CAPTURE_OPAQUE_PROP`), so
		// reaching it here proves the gate was bypassed and silently no-oping would
		// hide it. Assert instead of folding.
		'			if (route.kind === "compiler-known-constant") {',
		'				if (route.value === undefined) return undefined;',
		'				throw createUnbindableCaptureSlotError(slotId, route);',
		'			}',
		// The widget root wrote the answering symbol id into the slot's node, and the
		// part's own instance resolves that node the way it resolves its other reads.
		// The row's instance path is what a root answering its OWN slot needs: its
		// handler spells the node module-level, and the node is on its instance.
		...(routesCallbackSlots
			? [
					'			if (route.kind === "callback-slot-route") return marklessTrackCallback(pending, marklessInvokeCallbackSlot(context, route.graphNodeId, args, bound.instancePath));',
				]
			: []),
		'			if (route.kind !== callbackRoute) throw new Error(`Capture slot ${slotId} is not a callback route`);',
		...(callsBack
			? [
					'			if (typeof context.invokeSymbol !== "function") throw new Error("Bound callback invocation is unavailable");',
					'			const [id, to] = target(route);',
					'			return marklessTrackCallback(pending, context.invokeSymbol(id, { ...to, args }));',
				]
			: []),
		'		},',
		'	};',
		'	return capture;',
		'}',
		'',
		// The resolver stays self-contained (it is loaded from a data: URL in some
		// hosts), so the handle read is emitted rather than imported.
		'function elementHandleRoute(context, route) {',
		'	if (typeof context.getElementHandle !== "function") return undefined;',
		'	const element = context.getElementHandle(route.graphNodeId);',
		'	if (element === undefined || element === null) return undefined;',
		'	let receiver = element;',
		'	let value = element;',
		'	for (const key of route.path ?? []) {',
		'		if (value === undefined || value === null) return { value: undefined };',
		'		receiver = value;',
		'		value = value[key];',
		'	}',
		'	return { value: typeof value === "function" ? value.bind(receiver) : value };',
		'}',
		'',
		'function requiredCaptureSlot(slots, slotId) {',
		'	const slot = slots[slotId];',
		'	if (!slot) throw new Error(`Unknown capture slot ${slotId}`);',
		'	return slot;',
		'}',
		'',
		'function createUnbindableCaptureSlotError(slotId, route) {',
		'	return Object.assign(',
		'		new Error(`Capture slot ${slotId} invokes a value that is not a callback, so the build gate that refuses unbindable capture claims was bypassed.`),',
		'		{ code: "MARKLESS_CAPTURE_SLOT_UNBINDABLE", phase: "resume", slotId: String(slotId), value: route.value },',
		'	);',
		'}',
		'',
		'function runGeneratedSymbolChunkInitializers(mod) {',
		'	for (const name of Reflect.ownKeys(mod)) {',
		'		if (typeof name !== "string" || !name.startsWith("init__virtual_markless_symbol")) continue;',
		'		const init = mod[name];',
		'		if (typeof init === "function") init();',
		'	}',
		'}',
		'',
		'function createUnknownSymbolError(id) {',
		'	return Object.assign(new Error(`Unknown async symbol ${id}`), {',
		`		code: "${MARKLESS_SYMBOL_UNKNOWN}",`,
		'		phase: "resume",',
		'		symbolId: String(id),',
		`		docsUrl: "https://markless.dev/errors/${MARKLESS_SYMBOL_UNKNOWN}",`,
		'	});',
		'}',
		'',
	];
}

// Imported child modules were compiled before their parent edges were known, so
// their symbol code still reads the legacy prop graph cell. Bound rows carry the
// parent-proven routes; this graph makes those reads edge-specific at load time.
function boundGraphLines(): string[] {
	return [
		'function createBoundGraph(context, bound, capture) {',
		'\tconst legacySlots = new Map(bound.captureSlots.flatMap((slot) => slot.legacyGraphRead ? [[JSON.stringify([slot.legacyGraphRead.graphNodeId, slot.legacyGraphRead.path ?? []]), slot]] : []));',
		'\treturn {',
		'\t\t...context.graph,',
		'\t\tread(graphNodeId, path = []) {',
		'\t\t\tconst slot = legacySlots.get(JSON.stringify([graphNodeId, path]));',
		'\t\t\tif (!slot) return context.graph.read(graphNodeId, path);',
		'\t\t\treturn capture.read(slot.slotId);',
		'\t\t},',
		'\t};',
		'}',
	];
}

// A composed child's graph nodes were merged into the page graph under the
// instance path of the edges it was composed through, but its own symbol still
// spells child-local ids. The parent's capture routes and the prop reads the
// capture adapter intercepts stay in page space.
function instanceScopeLines(widgetAware: boolean, rowed: boolean, hostScoped: boolean, placesRowHandles: boolean, placesOwnRowHandles: boolean): string[] {
	// Which registry answers "does a widget own this id" is a property of the graph
	// being dispatched on, so the emitted closure hands its own graph over rather
	// than letting the runtime fall back to the per-dispatch `active` pointer. That
	// pointer is re-aimed per entry, so two containers whose async symbol bodies
	// interleave would otherwise read each other's rendered widgets.
	const scoped = (graphNodeId: string, registry: string) =>
		widgetAware ? `scoped(${graphNodeId}, ${registry})` : `scoped(${graphNodeId})`;
	const scopedRead = (graphNodeId: string, registry: string) =>
		widgetAware
			? `scopedRead(${graphNodeId}, readPath, ${registry})`
			: `scopedRead(${graphNodeId}, readPath)`;
	const handleScope = `${hostScoped ? ' ?? bound.hostPath' : ''}${placesOwnRowHandles ? ' ?? marklessRowBoundHostScope(bound, context.graph)' : ''}`;
	const passesScope = placesRowHandles || handleScope !== '';
	let handleId = 'handleIdOrName';
	if (widgetAware) {
		const registry = 'marklessGraphWidgetRegistry(context.graph)';
		if (!placesRowHandles) handleId = `marklessWidgetHandleId(handleIdOrName, path, ${registry})`;
		else if (handleScope) handleId = `marklessRowBoundHandleId(handleIdOrName, path, rowedPath, ${registry})`;
		// A handle that brings its place comes from a callback written elsewhere, and is not this part's to place.
		else handleId = `ownScope ? handleIdOrName : marklessRowBoundGraphNodeId(handleIdOrName, path, rowedPath, ${registry})`;
	}
	return [
		...(rowed
			? [
					// A keyed row learns its row from the dispatching record, so its own nodes are placed per dispatch.
					'function instanceScopedBase(base, bound) {',
					'	if (!bound.rowPieces) return pathScopedBase(base, bound, bound.instancePath, bound.instancePath);',
					'	return (context) => pathScopedBase(base, bound, bound.instancePath, marklessRowBoundPath(bound, context.graph))(context);',
					'}',
					'',
					'function pathScopedBase(base, bound, path, rowedPath) {',
				]
			: [
					'function instanceScopedBase(base, bound) {',
					'	const path = bound.instancePath;',
				]),
		'	if (!path) return base;',
		'	const pageSpace = new Set(bound.captureSlots.flatMap((slot) => slot.legacyGraphRead ? [slot.legacyGraphRead.graphNodeId] : []));',
		// A prop read no capture slot answers is this instance's own prop cell, never the page's.
		'	const captured = new Set(bound.captureSlots.flatMap((slot) => slot.legacyGraphRead ? [JSON.stringify([slot.legacyGraphRead.graphNodeId, slot.legacyGraphRead.path ?? []])] : []));',
		// A `shared:`/`storage:` id belongs to the page, and a subtree-scoped one to
		// its widget root, not to the edge this row was bound through. The runtime
		// owns that reading; restating it here would put the write on a graph the
		// part's own records never read.
		widgetAware
			? `	const own = (graphNodeId, registry) => ${rowed ? 'marklessRowBoundGraphNodeId(graphNodeId, path, rowedPath, registry)' : 'marklessComposedGraphNodeId(graphNodeId, path, registry)'};`
			: `	const own = (graphNodeId) => ${rowed ? 'marklessRowBoundGraphNodeId(graphNodeId, path, rowedPath)' : 'path + graphNodeId'};`,
		`	const scoped = (graphNodeId, registry) => pageSpace.has(graphNodeId) ? graphNodeId : own(graphNodeId, registry);`,
		`	const scopedRead = (graphNodeId, readPath, registry) => pageSpace.has(graphNodeId) && captured.has(JSON.stringify([graphNodeId, readPath ?? []])) ? graphNodeId : own(graphNodeId, registry);`,
		'	const scopeGraph = (graph) => {',
		// A graph-less context still has an answer: the runtime hands back the
		// `active` pointer, which is what an older payload's resolver read anyway.
		...(widgetAware ? ['		const registry = marklessGraphWidgetRegistry(graph);'] : []),
		// Reads chain one adapter into the next, so the id a read really lands on is
		// every adapter's answer applied in turn - not this one's. A dispatch that
		// resolves a symbol id OUT of the graph needs that whole answer, so the
		// wrapper carries the composed qualifier alongside its own path and the page
		// graph it qualifies against.
		'		const outerQualify = graph.marklessQualifyGraphNodeId;',
		`		const qualify = (graphNodeId) => { const scopedId = ${scoped('graphNodeId', 'registry')}; return typeof outerQualify === "function" ? outerQualify(scopedId) : scopedId; };`,
		`		const wrapped = { ...graph, marklessInstancePath: path, marklessPageGraph: graph.marklessPageGraph ?? graph, marklessQualifyGraphNodeId: qualify, read: (graphNodeId, readPath) => graph.read(${scopedRead('graphNodeId', 'registry')}, readPath) };`,
		'		for (const name of ["write", "update", "call", "delete", "subscribe"]) {',
		'			const method = graph[name];',
		`			if (typeof method === "function") wrapped[name] = (record) => method.call(graph, { ...record, graphNodeId: ${scoped('record.graphNodeId', 'registry')} });`,
		'		}',
		'		return wrapped;',
		'	};',
		'	return (context) => base({',
		'		...context,',
		'		graph: scopeGraph(context.graph),',
		`		...(context.read ? { read: (graphNodeId, readPath) => context.graph.read(${scopedRead('graphNodeId', 'marklessGraphWidgetRegistry(context.graph)')}, readPath) } : {}),`,
		// A subtree-scoped element() handle is spelled module-level in this symbol
		// exactly as its graph nodes are, so it takes the SAME instance path - the
		// bound edge's, which names the rendered widget even when the dispatching
		// part binds no handle of its own.
		...(widgetAware || handleScope
			? [
					'		...(typeof context.getElementHandle === "function"',
					`			? { getElementHandle: (handleIdOrName${passesScope ? ', ownScope' : ''}) => context.getElementHandle(${handleId}${passesScope ? `, ownScope${handleScope}` : ''}) }`,
					'			: {}),',
				]
			: []),
		'	});',
		'}',
		'',
	];
}

const OMITTED_EMPTY_BOUND_ROW_FIELDS = new Set([
	'ancestry',
	'path',
	'branchScopeIds',
	'keyedRepeatScopeIds',
]);

function boundRowLookup(
	rows: SymbolResolverModuleInput['boundSymbols'],
	inlineDecoder: boolean,
): string[] {
	const serialized = serializeBoundRows(rows);
	const tables = factorBoundRows(Object.values(JSON.parse(serialized)) as JsonBoundRow[]);
	if (!tables)
		return [`const boundRows = ${serialized};`, 'const boundRow = (id) => boundRows[id];'];
	return [
		`const boundRowTables = ${JSON.stringify(tables)};`,
		'const boundRowCache = new Map();',
		...(inlineDecoder ? [`const decodeBoundRow = ${decodeBoundRow.toString()};`] : []),
		'const boundRow = (id) => decodeBoundRow(boundRowTables, boundRowCache, id);',
	];
}

function serializeBoundRows(rows: SymbolResolverModuleInput['boundSymbols']): string {
	const serializedRows = (rows ?? []).map((row) => [
		row.id,
		{
			...row,
			touchesPageSpaceGraph: undefined,
			readsElementHandle: undefined,
			ancestry: row.ancestry.map(({ componentEdgeId: _componentEdgeId, ...entry }) => entry),
			captureSlots: row.captureSlots.map((slot) =>
				slot.route.kind === 'callback-route' && slot.route.composerPath
					? {
							...slot,
							route: {
								...slot.route,
								callbackSymbolId:
									slot.route.composerPath + slot.route.callbackSymbolId,
								composerPath: undefined,
							},
						}
					: slot,
			),
		},
	]);
	// A row-local route reads its item along `path`, so an empty one stays.
	return JSON.stringify(
		Object.fromEntries(serializedRows),
		function (this: { readonly kind?: unknown }, key: string, value: unknown) {
			return Array.isArray(value) &&
				value.length === 0 &&
				OMITTED_EMPTY_BOUND_ROW_FIELDS.has(key) &&
				this.kind !== 'row-local'
				? undefined
				: value;
		},
	);
}

function emitTableSymbolResolverModule(
	manifest: SymbolResolverModuleManifest,
	literalImports = false,
): string {
	return [
		'export const symbolManifest = ',
		JSON.stringify(shippedManifest(manifest, literalImports)),
		';',
		'',
		literalImports ? literalModuleLoads(manifest) : 'const moduleUrls = symbolManifest[3];',
		'const exportNames = symbolManifest[4];',
		'const symbolRows = symbolManifest[5];',
		'',
		...emitLoadSymbolFunction(literalImports, false),
		'',
		'function runGeneratedSymbolChunkInitializers(mod) {',
		'\tfor (const name of Reflect.ownKeys(mod)) {',
		'\t\tif (typeof name !== "string" || !name.startsWith("init__virtual_markless_symbol")) continue;',
		'\t\tconst init = mod[name];',
		'\t\tif (typeof init === "function") init();',
		'\t}',
		'}',
		'',
		'function createUnknownSymbolError(id) {',
		'\treturn Object.assign(new Error(`Unknown async symbol ${id}`), {',
		`\t\tcode: "${MARKLESS_SYMBOL_UNKNOWN}",`,
		'\t\tphase: "resume",',
		'\t\tsymbolId: String(id),',
		`\t\tdocsUrl: "https://markless.dev/errors/${MARKLESS_SYMBOL_UNKNOWN}",`,
		'\t});',
		'}',
		'',
	].join('\n');
}

// A packed load already on the page answers in the caller's task, as a direct symbol load does.
function emitLoadSymbolFunction(literalImports: boolean, bound: boolean): string[] {
	const head = [
		literalImports ? 'export function loadSymbol(id) {' : 'export async function loadSymbol(id) {',
		...(bound ? ['\tconst bound = boundRow(id);', '\tif (bound) return loadBoundSymbol(bound);'] : []),
		'\tconst row = symbolRows[id];',
	];
	if (!literalImports)
		return [
			...head,
			'\tif (!row) throw createUnknownSymbolError(id);',
			'\treturn import(/* @vite-ignore */ moduleUrls[row[0]])',
			'\t\t.then((mod) => {',
			'\t\t\trunGeneratedSymbolChunkInitializers(mod);',
			'\t\t\treturn mod[exportNames[row[1]]];',
			'\t\t});',
			'}',
		];
	return [
		`import { marklessWhenLoaded } from '@markless/web/fns/resident-load';`,
		...head,
		'\tif (!row) return Promise.reject(createUnknownSymbolError(id));',
		'\treturn marklessWhenLoaded(moduleLoads[id](), (mod) => {',
		'\t\trunGeneratedSymbolChunkInitializers(mod);',
		'\t\treturn mod[exportNames[row[1]]];',
		'\t});',
		'}',
	];
}

// Literal loads name each module in its own import(), so the URL list and each row's index into it are dead.
function shippedManifest(
	manifest: SymbolResolverModuleManifest,
	literalImports: boolean | undefined,
): SymbolResolverModuleManifest {
	if (!literalImports) return manifest;
	const [protocolVersion, buildId, resolverId, , exportNames, symbols] = manifest;
	const rows = Object.fromEntries(
		Object.entries(symbols).map(([id, [, exportIndex]]) => [id, [0, exportIndex] as const]),
	);
	return [protocolVersion, buildId, resolverId, [], exportNames, rows];
}

function literalModuleLoads(manifest: SymbolResolverModuleManifest): string {
	return `const moduleLoads = {${Object.entries(manifest[5])
		.map(
			([id, row]) =>
				`${JSON.stringify(id)}:()=>import(${JSON.stringify(manifest[3][row[0]])})`,
		)
		.join(',')}};`;
}

function emitSmallSymbolResolverModule(input: SymbolResolverModuleInput): string {
	const symbolBranches = input.symbols.flatMap((symbol) => [
		`	if (id === ${JSON.stringify(symbol.id)}) return import(${input.bundlerVisibleImports ? '' : '/* @vite-ignore */ '}${JSON.stringify(symbol.chunk)})`,
		`		.then((mod) => { mod.init__virtual_markless_symbol?.(); return mod${memberStep(symbol.exportName)}; });`,
	]);

	return [
		'export async function loadSymbol(id) {',
		...symbolBranches,
		'	throw new Error(`Unknown async symbol ${id}`);',
		'}',
		'',
	].join('\n');
}

function tableIndex(indexes: Map<string, number>, values: string[], value: string): number {
	const existing = indexes.get(value);
	if (existing !== undefined) return existing;

	const index = values.length;
	indexes.set(value, index);
	values.push(value);
	return index;
}
