import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import type {
	BrowserRunSite,
	PageAddressProp,
	PageReload,
	PlannedSymbol,
	SemanticGraphArtifact,
	SemanticGraphInput,
	SemanticGraphDependency,
	ServerModuleReachArtifact,
	SymbolResolverPlan,
} from '../artifacts.ts';
import { getComponentFunction } from '../ast/tsrx.ts';
import { createSymbolSourceSemanticsReader } from './capture-semantics.ts';
import {
	collectImports,
	frameworkApiSources,
	valueModuleImports,
} from './semantic-graph/imports.ts';
import { moduleSemantics, type ModuleSemantics } from './semantic-graph/shared-ast.ts';
import { scopeAt, serverKnownValue, untracedRead } from './server-known-values.ts';
import { SERVER_ONLY_PROPS_PASS_ID } from './server-only-props.ts';

export type ServerModuleReachInput = {
	readonly filename: string;
	readonly source: string;
	readonly serverModuleImports?: readonly string[];
	readonly additionalFrameworkApiSources?: readonly string[];
	/** The host's props that hold the page address; passed only for a module the host renders as a page and nothing imports. */
	readonly pageAddressProps?: readonly PageAddressProp[];
	readonly childServerReads?: SemanticGraphInput['childServerReads'];
	readonly semanticGraph: SemanticGraphArtifact;
	readonly symbolResolver: SymbolResolverPlan;
};

type Binding = ModuleSemantics['bindings'][number];
type Range = { readonly start: number; readonly end: number };
type AsyncRunner =Extract<PlannedSymbol, { readonly kind: 'async-computed-runner' }>;

const NONE: ServerModuleReachArtifact = {
	passId: SERVER_ONLY_PROPS_PASS_ID,
	drawnInBrowser: true,
	beforeShownSymbolIds: [],
	pageReloads: [],
	browserRunSites: [],
};

/**
 * Sorts the code that reaches a server module import into what runs only before the page is shown and
 * what can run in the browser after the page wakes, from the analyzer's bindings and references.
 */
export function planServerModuleReach(input: ServerModuleReachInput): ServerModuleReachArtifact {
	// A shared() value of another file: that file's own compile saw which server module it reads.
	const askedElsewhere = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) => (binding.asksPage ? [binding.id] : [])),
	);
	const importedReloads = input.symbolResolver.symbols.flatMap((symbol): PageReload[] =>
		symbol.kind === 'async-computed-runner' && askedElsewhere.has(symbol.graphNodeId)
			? [{ symbolId: symbol.id, graphNodeId: symbol.graphNodeId }]
			: [],
	);
	const nothingHere = importedReloads.length > 0 ? { ...NONE, pageReloads: importedReloads } : NONE;
	const serverSources = new Set(input.serverModuleImports ?? []);
	if (serverSources.size === 0) return nothingHere;
	const sourceOfLocal = new Map(
		valueModuleImports(input.semanticGraph.moduleImports).flatMap((moduleImport) =>
			serverSources.has(moduleImport.source)
				? [[moduleImport.localName, moduleImport.source] as const]
				: [],
		),
	);
	if (sourceOfLocal.size === 0) return nothingHere;

	const module = moduleSemantics(input.source, input.filename);
	const moduleNamesIn = (range: Range): ReadonlyArray<Binding> =>
		module.references.flatMap((reference) =>
			reference.binding?.scope === module.rootScope &&
			!reference.inTypePosition &&
			reference.node.start >= range.start &&
			reference.node.end <= range.end
				? [reference.binding]
				: [],
		);
	// The module-scope names the code behind one name reads: every statement declaring it and every value assigned to it.
	const namesBehind = new Map<Binding, ReadonlyArray<Binding>>();
	const readsOfBinding = (binding: Binding): ReadonlyArray<Binding> => {
		const known = namesBehind.get(binding);
		if (known) return known;
		const ranges = [
			...module.program.body.filter((statement) =>
				binding.declarations.some((name) => statement.start <= name.start && name.end <= statement.end),
			),
			...binding.references.flatMap((reference) => (reference.isWrite ? assignedValue(module, reference) : [])),
		];
		const names = [...new Set(ranges.flatMap(moduleNamesIn))];
		namesBehind.set(binding, names);
		return names;
	};
	// The server imports module-scope code reaches from these names, however its functions call each other.
	const serverSourcesOf = (names: Iterable<Binding>): ReadonlySet<string> => {
		const sources = new Set<string>();
		const seen = new Set(names);
		for (const binding of seen) {
			const imported = binding.import && sourceOfLocal.get(binding.name);
			if (imported) sources.add(imported);
			else if (!binding.import) for (const next of readsOfBinding(binding)) seen.add(next);
		}
		return sources;
	};
	const readsWithin = (range: Range) => serverSourcesOf(moduleNamesIn(range));

	const drawnInBrowser = !module.program.body.some(
		(statement) =>
			getComponentFunction(statement) !== null && readsWithin(statement).size > 0,
	);

	const semantics = createSymbolSourceSemanticsReader();
	const nameOf = new Map(
		input.semanticGraph.graphBindings.map((binding) => [binding.id, binding.name] as const),
	);
	const stateCalls = new Set(
		[
			...collectImports(
				module.program.body,
				frameworkApiSources(input.additionalFrameworkApiSources),
			),
		].flatMap(([local, api]) => (api === 'state' ? [local] : [])),
	);
	// A sync computed's value is worked out where it is read, so any read but a state() initial value runs it again.
	const writtenAt = new Map(input.semanticGraph.graphBindings.map((binding) => [binding.id, binding.writtenAt] as const));
	const readsOf = (graphNodeId: string) => {
		const offset = writtenAt.get(graphNodeId);
		const node = offset === undefined ? null : module.nodeAt(offset);
		const binding = node && module.bindingOf(node);
		return binding?.declarations.some((name) => name.start === offset)
			? binding.references.filter((reference) => !reference.inTypePosition)
			: [];
	};
	const onlyCopiedIntoState = (graphNodeId: string) => {
		const reads = readsOf(graphNodeId);
		// A computed the compiler made for markup (no authored name to read) is read wherever that markup redraws.
		return (
			reads.length > 0 &&
			reads.every((reference) =>
				[...module.ancestors(reference.node)].some(
					(ancestor) =>
						ancestor.type === 'CallExpression' &&
						ancestor.callee.type === 'Identifier' &&
						ancestor.callee.start !== reference.node.start &&
						stateCalls.has(ancestor.callee.name),
				),
			)
		);
	};
	const followsAddress = pageAddressReader(input);
	const refusals = new Map(input.childServerReads?.refused.map((read) => [read.graphNodeId, read.reason]));
	// The props a runner depends on when its component's callers alone decide every input that is not the page address.
	const propsNeeded = (symbol: AsyncRunner): PageReload['needs'] => {
		const componentName = input.semanticGraph.graphBindings.find(({ id }) => id === symbol.graphNodeId)?.componentName;
		if (!input.childServerReads || refusals.has(symbol.graphNodeId) || componentName === undefined) return undefined;
		// The router alone renders a page nothing imports, so no caller vouches for its other props.
		const page = input.semanticGraph.components.find(({ name }) => name === componentName);
		if (input.pageAddressProps?.some(({ exportName }) => exportName === page?.exportName)) return undefined;
		const props = new Set<string>();
		for (const dependency of symbol.dependencies ?? []) {
			const known = serverKnownValue(input.semanticGraph, dependency.graphNodeId, dependency.path, false);
			if (known.kind !== 'known' || known.computed.some((computed) => untracedRead(computed, module, semantics)))
				return undefined;
			for (const prop of known.props) props.add(prop);
		}
		return props.size > 0 ? { componentName, props: [...props] } : undefined;
	};
	const computedIds = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) => (binding.kind === 'computed' ? [binding.id] : [])),
	);
	const beforeShownSymbolIds: string[] = [];
	const pageReloads = [...importedReloads];
	const browserRunSites: BrowserRunSite[] = [];
	for (const symbol of input.symbolResolver.symbols) {
		const source = 'source' in symbol ? symbol.source : undefined;
		if (typeof source !== 'string' || !source) continue;
		if (importedReloads.some((reload) => reload.symbolId === symbol.id)) continue;
		// Showing a prop or a state copies a stored value; only a computed has code behind it.
		if (symbol.kind === 'dom-update' && !computedIds.has(symbol.graphNodeId)) continue;
		const span = 'sourceSpan' in symbol ? symbol.sourceSpan : undefined;
		const scope =
			scopeAt(module, span?.start ?? ('graphNodeId' in symbol ? writtenAt.get(symbol.graphNodeId) : undefined)) ??
			module.rootScope;
		const fileNames =
			symbol.kind === 'event-handler' || symbol.kind === 'callback-prop' ? (symbol.fileNames ?? []) : [];
		const importSources = serverSourcesOf(
			[...semantics.read(source).freeNames].flatMap((name) => {
				const ofFile = fileNames.find(({ spelling }) => spelling === name);
				const binding = ofFile ? module.rootScope.lookup(ofFile.name) : scope.lookup(name);
				return binding?.scope === module.rootScope ? [binding] : [];
			}),
		);
		if (importSources.size === 0) continue;
		const runsWhen =
			symbol.kind === 'sync-computed-derive' &&
			!(symbol.dependencies?.length ?? 0) &&
			!onlyCopiedIntoState(symbol.graphNodeId)
				? 'the browser works out its value again wherever code that runs after the page wakes reads it (markup it redraws, a handler, another computed)'
				: browserRunCause(
						symbol,
						nameOf,
						symbol.kind === 'async-computed-runner' ? followsAddress : undefined,
					);
		// After a save the page asks its own address for this value, so the browser never runs it (refresh after a save).
		const needs =
			runsWhen !== undefined && symbol.kind === 'async-computed-runner' ? propsNeeded(symbol) : undefined;
		const refusal = symbol.kind === 'async-computed-runner' ? refusals.get(symbol.graphNodeId) : undefined;
		if ((runsWhen === undefined || needs) && symbol.kind === 'async-computed-runner')
			pageReloads.push({ symbolId: symbol.id, graphNodeId: symbol.graphNodeId, ...(needs && { needs }) });
		else if (runsWhen === undefined) beforeShownSymbolIds.push(symbol.id);
		else
			browserRunSites.push({
				symbolId: symbol.id,
				kind: symbol.kind,
				what:
					symbol.kind === 'sync-computed-derive' && readsOf(symbol.graphNodeId).length === 0
						? `the markup value \`${shortSource(symbol.source)}\``
						: describeSymbol(symbol, fileNames.length > 0 && span ? input.source.slice(span.start, span.end) : undefined),
				runsWhen: refusal ? `${runsWhen}, and ${refusal}` : runsWhen,
				importSources: [...importSources],
			});
	}
	return {
		passId: SERVER_ONLY_PROPS_PASS_ID,
		drawnInBrowser,
		beforeShownSymbolIds,
		pageReloads,
		browserRunSites,
	};
}

// The value one write gives its name; none for a write that only counts up or down.
function assignedValue(module: ModuleSemantics, write: Binding['references'][number]): Range[] {
	for (const ancestor of module.ancestors(write.node)) {
		if (ancestor.type === 'AssignmentExpression' || ancestor.type === 'ForOfStatement' || ancestor.type === 'ForInStatement')
			return [ancestor.right];
	}
	return [];
}

// What makes the symbol run in the browser after the page wakes; undefined when nothing can.
function browserRunCause(
	symbol: PlannedSymbol,
	nameOf: ReadonlyMap<string, string>,
	// An async value whose input is the page address asks that address again, so the input never runs it in the browser.
	followsAddress?: (dependency: SemanticGraphDependency) => boolean,
): string | undefined {
	if (symbol.kind === 'state-initializer') return undefined;
	if (symbol.kind === 'sync-computed-derive' || symbol.kind === 'async-computed-runner') {
		const inputs = [
			...new Set(
				(symbol.dependencies ?? [])
					.filter((dependency) => !followsAddress?.(dependency))
					.map(
						(dependency) =>
							(dependency.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID
								? dependency.path[0]
								: undefined) ??
							nameOf.get(dependency.graphNodeId) ??
							dependency.source,
					),
			),
		];
		if (inputs.length > 0)
			return `it runs again in the browser when ${inputs.map((name) => `\`${name}\``).join(', ')} change${inputs.length > 1 ? '' : 's'}`;
		return undefined;
	}
	if (symbol.kind === 'event-handler')
		return `it runs in the browser when the \`${symbol.eventName}\` event fires`;
	if (symbol.kind === 'callback-prop')
		return `it runs in the browser when a child calls its \`${symbol.propName}\` prop`;
	if (symbol.kind === 'behavior') return 'it runs in the browser when its element is attached';
	return 'it runs in the browser after the page wakes';
}

/**
 * Whether a dependency of the page component holds only the page's address: one of the host's address props, or a
 * sync computed over nothing else. Anything else the browser can change, so it is not.
 */
function pageAddressReader(
	input: ServerModuleReachInput,
): (dependency: SemanticGraphDependency) => boolean {
	const graph = input.semanticGraph;
	const addressPropsOf = new Map<string, Set<string>>();
	for (const prop of input.pageAddressProps ?? [])
		for (const component of graph.components)
			if (component.exportName === prop.exportName)
				addressPropsOf.set(component.name, (addressPropsOf.get(component.name) ?? new Set()).add(prop.propName));
	if (addressPropsOf.size === 0) return () => false;
	const bindingOf = new Map(graph.graphBindings.map((binding) => [binding.id, binding] as const));
	const follows = (dependency: SemanticGraphDependency, seen: Set<string>): boolean => {
		const binding = bindingOf.get(dependency.graphNodeId);
		if (!binding || binding.sharedDefinitionId !== undefined) return false;
		if (binding.kind === 'prop') {
			const propName =
				dependency.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID
					? dependency.path[0]
					: dependency.graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length);
			return propName !== undefined && addressPropsOf.get(binding.componentName ?? '')?.has(propName) === true;
		}
		if (binding.kind !== 'computed' || binding.async || binding.asyncCapable || binding.storage)
			return false;
		if (seen.has(binding.id)) return true;
		seen.add(binding.id);
		const inputs = binding.dependencies ?? [];
		return inputs.length > 0 && inputs.every((next) => follows(next, seen));
	};
	return (dependency) => follows(dependency, new Set());
}

function shortSource(source: string): string {
	return source.length > 80 ? `${source.slice(0, 77)}...` : source;
}

function describeSymbol(symbol: PlannedSymbol, written?: string): string {
	const shown = shortSource(
		written ?? ('source' in symbol && typeof symbol.source === 'string' ? symbol.source : ''),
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
