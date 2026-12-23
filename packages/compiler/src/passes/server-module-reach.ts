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
import type { AnyNode } from '../ast/nodes.ts';
import { getComponentFunction } from '../ast/tsrx.ts';
import { createSymbolSourceSemanticsReader } from './capture-semantics.ts';
import {
	collectImports,
	frameworkApiSources,
	valueModuleImports,
} from './semantic-graph/imports.ts';
import { moduleSemantics } from './semantic-graph/shared-ast.ts';
import { serverKnownValue, untracedRead } from './server-known-values.ts';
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

type AsyncRunner = Extract<PlannedSymbol, { readonly kind: 'async-computed-runner' }>;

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
	const serverSources = new Set(input.serverModuleImports ?? []);
	if (serverSources.size === 0) return NONE;
	const sourceOfLocal = new Map(
		valueModuleImports(input.semanticGraph.moduleImports).flatMap((moduleImport) =>
			serverSources.has(moduleImport.source)
				? [[moduleImport.localName, moduleImport.source] as const]
				: [],
		),
	);
	if (sourceOfLocal.size === 0) return NONE;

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
	const beforeShownSymbolIds: string[] = [];
	const pageReloads: PageReload[] = [];
	const browserRunSites: BrowserRunSite[] = [];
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
					symbol.kind === 'sync-computed-derive' && readsOf(symbol.name).length === 0
						? `the markup value \`${shortSource(symbol.source)}\``
						: describeSymbol(symbol),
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
