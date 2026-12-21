import type {
	BrowserRunSite,
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceComponentAt,
	ModuleGraphInterfaceServerRead,
	PlannedSymbol,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	ServerModuleReachArtifact,
	ServerReadAfterSave,
	SymbolResolverPlan,
} from '../artifacts.ts';
import type { AnyNode } from '../ast/nodes.ts';
import { getComponentFunction } from '../ast/tsrx.ts';
import { importedEdgeComponent } from './link/component-target.ts';
import { createSymbolSourceSemanticsReader } from './capture-semantics.ts';
import {
	collectImports,
	frameworkApiSources,
	valueModuleImports,
} from './semantic-graph/imports.ts';
import { moduleSemantics } from './semantic-graph/shared-ast.ts';
import { SERVER_ONLY_PROPS_PASS_ID } from './server-only-props.ts';

export type ServerModuleReachInput = {
	readonly filename: string;
	readonly source: string;
	readonly serverModuleImports?: readonly string[];
	readonly additionalFrameworkApiSources?: readonly string[];
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	readonly semanticGraph: SemanticGraphArtifact;
	readonly symbolResolver: SymbolResolverPlan;
};

const NONE: ServerModuleReachArtifact = {
	passId: SERVER_ONLY_PROPS_PASS_ID,
	drawnInBrowser: true,
	beforeShownSymbolIds: [],
	browserRunSites: [],
};

/**
 * Sorts the code that reaches a server module import into what runs only before the page is shown and
 * what can run in the browser after the page wakes, from the analyzer's bindings and references.
 */
export function planServerModuleReach(input: ServerModuleReachInput): ServerModuleReachArtifact {
	const page = pageReach(input);
	const own = ownServerReach(input, page.handler);
	const handler = page.handler;
	const readsAfterSave: ServerReadAfterSave[] = handler
		? page.reads.map((read) => ({ read, runsWhen: savedOnPage(handler) }))
		: [];
	const published = publishedComponents(input, page, own?.conditionalReads ?? []);
	if (!own && readsAfterSave.length === 0 && published.length === 0) return NONE;
	return {
		...(own?.artifact ?? NONE),
		...(readsAfterSave.length > 0 ? { readsAfterSave } : {}),
		...(published.length > 0 ? { components: published } : {}),
	};
}

type OwnServerReach = {
	readonly artifact: ServerModuleReachArtifact;
	// Left out of the browser only while no handler shares the page.
	readonly conditionalReads: ReadonlyArray<ModuleGraphInterfaceServerRead>;
};

function ownServerReach(
	input: ServerModuleReachInput,
	pageHandler: ModuleGraphInterfaceComponentAt | undefined,
): OwnServerReach | undefined {
	const serverSources = new Set(input.serverModuleImports ?? []);
	if (serverSources.size === 0) return undefined;
	const sourceOfLocal = new Map(
		valueModuleImports(input.semanticGraph.moduleImports).flatMap((moduleImport) =>
			serverSources.has(moduleImport.source)
				? [[moduleImport.localName, moduleImport.source] as const]
				: [],
		),
	);
	if (sourceOfLocal.size === 0) return undefined;

	const module = moduleSemantics(input.source, input.filename);
	const statementOf = (start: number, end: number) =>
		module.program.body.find((statement) => statement.start <= start && end <= statement.end);
	// The server imports a module-scope name reaches through the module-scope code its declaration reads.
	const reached = new Map<string, ReadonlySet<string>>();
	const reachOf = (name: string, visiting = new Set<string>()): ReadonlySet<string> => {
		const imported = sourceOfLocal.get(name);
		if (imported !== undefined) return new Set([imported]);
		const known = reached.get(name);
		if (known) return known;
		if (visiting.has(name)) return new Set();
		visiting.add(name);
		const declared = module.rootScope.find(name);
		const sources = new Set<string>();
		const declaration = declared?.declarations[0];
		const statement = declaration && statementOf(declaration.start, declaration.end);
		if (declared && declared.scope === module.rootScope && statement && !declared.import)
			for (const source of readsWithin(statement, visiting)) sources.add(source);
		reached.set(name, sources);
		return sources;
	};
	const readsWithin = (
		range: { readonly start: number; readonly end: number },
		visiting = new Set<string>(),
	): ReadonlySet<string> => {
		const sources = new Set<string>();
		for (const reference of module.references) {
			const binding = reference.binding;
			if (
				!binding ||
				binding.scope !== module.rootScope ||
				reference.inTypePosition ||
				reference.node.start < range.start ||
				reference.node.end > range.end
			)
				continue;
			for (const source of reachOf(binding.name, visiting)) sources.add(source);
		}
		return sources;
	};

	const drawnInBrowser = !module.program.body.some(
		(statement) =>
			getComponentFunction(statement as unknown as AnyNode) !== null &&
			readsWithin(statement).size > 0,
	);

	const semantics = createSymbolSourceSemanticsReader();
	const nameOf = new Map(
		input.semanticGraph.graphBindings.map((binding) => [binding.id, binding.name] as const),
	);
	const stateCalls = new Set(
		[
			...collectImports(
				module.program.body as unknown as AnyNode[],
				frameworkApiSources(input.additionalFrameworkApiSources),
			),
		].flatMap(([local, api]) => (api === 'state' ? [local] : [])),
	);
	// A sync computed's value is worked out where it is read, so any read but a state() initial value runs it again.
	const readsOf = (name: string) =>
		module.references.filter(
			(reference) =>
				reference.name === name &&
				!reference.inTypePosition &&
				reference.binding?.scope !== module.rootScope,
		);
	const onlyCopiedIntoState = (name: string) => {
		const reads = readsOf(name);
		// A computed the compiler made for markup (no authored name to read) is read wherever that markup redraws.
		return (
			reads.length > 0 &&
			reads.every((reference) =>
				[...(module.ancestors(reference.node) as Iterable<AnyNode>)].some((ancestor) => {
					const callee =
						ancestor.type === 'CallExpression'
							? (ancestor.callee as AnyNode | undefined)
							: undefined;
					return (
						callee?.type === 'Identifier' &&
						callee.start !== reference.node.start &&
						stateCalls.has(callee.name as string)
					);
				}),
			)
		);
	};
	const beforeShownSymbolIds: string[] = [];
	const browserRunSites: BrowserRunSite[] = [];
	const conditionalReads: ModuleGraphInterfaceServerRead[] = [];
	for (const symbol of input.symbolResolver.symbols) {
		const source = 'source' in symbol ? symbol.source : undefined;
		if (typeof source !== 'string' || !source) continue;
		const importSources = new Set<string>();
		for (const name of semantics.read(source).freeNames)
			for (const reached of reachOf(name)) importSources.add(reached);
		if (importSources.size === 0) continue;
		const runsWhen =
			symbol.kind === 'sync-computed-derive' &&
			!(symbol.dependencies?.length ?? 0) &&
			!onlyCopiedIntoState(symbol.name)
				? 'the browser works out its value again wherever code that runs after the page wakes reads it (markup it redraws, a handler, another computed)'
				: browserRunCause(symbol, pageHandler, nameOf);
		if (runsWhen === undefined) {
			beforeShownSymbolIds.push(symbol.id);
			if (symbol.kind === 'async-computed-runner' && !(symbol.dependencies?.length ?? 0))
				conditionalReads.push({
					...componentAt(input, componentOfGraphNode(input, symbol.graphNodeId)),
					what: describeSymbol(symbol),
					importSources: [...importSources],
				});
		} else
			browserRunSites.push({
				symbolId: symbol.id,
				kind: symbol.kind,
				what:
					symbol.kind === 'sync-computed-derive' && readsOf(symbol.name).length === 0
						? `the markup value \`${shortSource(symbol.source)}\``
						: describeSymbol(symbol),
				runsWhen,
				importSources: [...importSources],
			});
	}
	return {
		artifact: {
			passId: SERVER_ONLY_PROPS_PASS_ID,
			drawnInBrowser,
			beforeShownSymbolIds,
			browserRunSites,
		},
		conditionalReads,
	};
}

type PageReach = {
	readonly ownHandler: ModuleGraphInterfaceComponentAt | undefined;
	// Of this module, else of a component from another file it renders.
	readonly handler: ModuleGraphInterfaceComponentAt | undefined;
	readonly reads: ReadonlyArray<ModuleGraphInterfaceServerRead>;
};

// The refresh after a save covers every container on the page, so handlers and reads of rendered files count.
function pageReach(input: ServerModuleReachInput): PageReach {
	const ownHandler = ownPageHandler(input);
	let handler = ownHandler;
	const reads: ModuleGraphInterfaceServerRead[] = [];
	const seen = new Set<string>();
	for (const edge of input.semanticGraph.componentEdges) {
		if (!edge.importSource) continue;
		const child = importedEdgeComponent(
			edge,
			input.importedModuleInterfaces?.[edge.importSource],
		);
		handler ??= child?.pageHandler;
		for (const read of child?.serverReadsBeforeShown ?? []) {
			const key = `${read.file}\0${read.componentName}\0${read.what}`;
			if (seen.has(key)) continue;
			seen.add(key);
			reads.push(read);
		}
	}
	return { ownHandler, handler, reads };
}

function ownPageHandler(
	input: ServerModuleReachInput,
): ModuleGraphInterfaceComponentAt | undefined {
	const symbol = input.symbolResolver.symbols.find(runsOnPageEvent);
	if (!symbol) return undefined;
	const graph = input.semanticGraph;
	const componentName =
		symbol.kind === 'callback-prop'
			? graph.componentEdges.find((edge) => edge.id === symbol.componentEdgeId)
					?.parentComponentName
			: 'hostNodeId' in symbol
				? graph.markup.chunks.find((chunk) =>
						chunk.hosts.some((host) => host.hostNodeId === symbol.hostNodeId),
					)?.componentName
				: undefined;
	return componentAt(input, componentName);
}

function componentOfGraphNode(
	input: ServerModuleReachInput,
	graphNodeId: string,
): string | undefined {
	return input.semanticGraph.graphBindings.find((binding) => binding.id === graphNodeId)
		?.componentName;
}

function componentAt(
	input: ServerModuleReachInput,
	componentName: string | undefined,
): ModuleGraphInterfaceComponentAt {
	return {
		componentName: componentName ?? input.semanticGraph.components[0]?.name ?? 'default',
		file: input.semanticGraph.moduleId || input.filename,
	};
}

// Each component's page facts for a module that renders it: the handler it brings to a page, or the server reads it leaves out of the browser.
function publishedComponents(
	input: ServerModuleReachInput,
	page: PageReach,
	ownReads: OwnServerReach['conditionalReads'],
): NonNullable<ServerModuleReachArtifact['components']> {
	const graph = input.semanticGraph;
	const childFacts = (edge: SemanticComponentEdge) =>
		edge.importSource
			? importedEdgeComponent(edge, input.importedModuleInterfaces?.[edge.importSource])
			: undefined;
	return graph.components.flatMap(
		(component): NonNullable<ServerModuleReachArtifact['components']> => {
			const rendered = renderedComponents(graph, component.name);
			const renderedEdges = graph.componentEdges.filter((edge) =>
				rendered.has(edge.parentComponentName),
			);
			if (page.handler) {
				const handler =
					page.ownHandler ??
					renderedEdges.map((edge) => childFacts(edge)?.pageHandler).find(Boolean);
				return handler ? [{ componentName: component.name, pageHandler: handler }] : [];
			}
			const reads = [
				...ownReads.filter((read) => rendered.has(read.componentName)),
				...renderedEdges.flatMap((edge) => childFacts(edge)?.serverReadsBeforeShown ?? []),
			];
			return reads.length > 0
				? [{ componentName: component.name, serverReadsBeforeShown: reads }]
				: [];
		},
	);
}

// `name` and every component of this module it renders, itself or through another one.
function renderedComponents(graph: SemanticGraphArtifact, name: string): ReadonlySet<string> {
	const found = new Set([name]);
	for (let grew = true; grew;) {
		grew = false;
		for (const edge of graph.componentEdges)
			if (
				!edge.importSource &&
				found.has(edge.parentComponentName) &&
				!found.has(edge.childComponentName)
			) {
				found.add(edge.childComponentName);
				grew = true;
			}
	}
	return found;
}

function savedOnPage(handler: ModuleGraphInterfaceComponentAt): string {
	return `it runs again in the browser after a handler on the page saves (refresh after a save), and \`${handler.componentName}\` (${handler.file}) has a handler`;
}

function runsOnPageEvent(symbol: PlannedSymbol): boolean {
	return (
		symbol.kind === 'event-handler' ||
		symbol.kind === 'callback-prop' ||
		symbol.kind === 'behavior'
	);
}

// What makes the symbol run in the browser after the page wakes; undefined when nothing can.
function browserRunCause(
	symbol: PlannedSymbol,
	pageHandler: ModuleGraphInterfaceComponentAt | undefined,
	nameOf: ReadonlyMap<string, string>,
): string | undefined {
	if (symbol.kind === 'state-initializer') return undefined;
	if (symbol.kind === 'sync-computed-derive' || symbol.kind === 'async-computed-runner') {
		const inputs = [
			...new Set(
				(symbol.dependencies ?? []).map(
					(dependency) => nameOf.get(dependency.graphNodeId) ?? dependency.source,
				),
			),
		];
		if (inputs.length > 0)
			return `it runs again in the browser when ${inputs.map((name) => `\`${name}\``).join(', ')} change${inputs.length > 1 ? '' : 's'}`;
		// An async value re-asks after a handler's save (refresh after a save), so a page with handlers runs it again.
		if (symbol.kind === 'async-computed-runner' && pageHandler) return savedOnPage(pageHandler);
		return undefined;
	}
	if (symbol.kind === 'event-handler')
		return `it runs in the browser when the \`${symbol.eventName}\` event fires`;
	if (symbol.kind === 'callback-prop')
		return `it runs in the browser when a child calls its \`${symbol.propName}\` prop`;
	if (symbol.kind === 'behavior') return 'it runs in the browser when its element is attached';
	return 'it runs in the browser after the page wakes';
}

function shortSource(source: string): string {
	return source.length > 80 ? `${source.slice(0, 77)}...` : source;
}

function describeSymbol(symbol: PlannedSymbol): string {
	const shown = shortSource(
		'source' in symbol && typeof symbol.source === 'string' ? symbol.source : '',
	);
	if (symbol.kind === 'sync-computed-derive')
		return `the computed "${symbol.name}" (\`${shown}\`)`;
	if (symbol.kind === 'async-computed-runner')
		return `the async computed "${symbol.name}" (\`${shown}\`)`;
	if (symbol.kind === 'event-handler') return `the \`${symbol.eventName}\` handler \`${shown}\``;
	if (symbol.kind === 'callback-prop') return `the \`${symbol.propName}\` callback \`${shown}\``;
	if (symbol.kind === 'behavior') return `the attach behavior \`${shown}\``;
	return `browser code \`${shown}\``;
}
