import type { PublicRenderModuleInput } from '../../artifacts.ts';
import { asyncComputedGraphNodeIds } from '../../artifact-helpers/graph-paths.ts';
import { definitionPlace } from './authored-place.ts';
import { stripAuthoredExpression } from './authored-strip.ts';
import { resolveBoundaryRunners, TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX } from './boundary-runner.ts';

// SSR still needs authored runner functions; HTML itself is emitted from
// renderData chunks in ssr-module.ts.
export function collectSsrAsyncRunners(
	input: PublicRenderModuleInput,
): ReadonlyMap<
	string,
	{
		readonly graphNodeId: string;
		readonly name: string;
		readonly source: string;
		readonly derived: ReadonlyArray<{ readonly graphNodeId: string; readonly source: string }>;
	}
> {
	const definitions = collectSsrAsyncRunnerDefinitions(input);
	const runnersByGraphNode = new Map(
		input.symbolResolver.symbols.flatMap((symbol) => {
			if (symbol.kind !== 'async-computed-runner' && symbol.kind !== 'sync-computed-derive')
				return [];
			const definition = definitions.get(symbol.graphNodeId);
			return definition
				? [[symbol.graphNodeId, { name: symbol.name, source: definition.source }] as const]
				: [];
		}),
	);
	const byBoundary = new Map<
		string,
		{
			readonly graphNodeId: string;
			readonly name: string;
			readonly source: string;
			readonly derived: ReadonlyArray<{ readonly graphNodeId: string; readonly source: string }>;
		}
	>();
	const boundaryRunners = resolveBoundaryRunners(input.semanticGraph);
	for (const boundary of input.protocolView.asyncBoundaries) {
		const resolution = boundaryRunners.get(boundary.id);
		const read = resolution?.authored;
		const runner = read ? runnersByGraphNode.get(read.graphNodeId) : undefined;
		const derived = (resolution?.derivedGraphNodeIds ?? []).flatMap((graphNodeId) => {
			const definition = definitions.get(graphNodeId);
			return definition ? [{ graphNodeId, source: definition.source }] : [];
		});
		if (read && runner)
			byBoundary.set(boundary.id, { graphNodeId: read.graphNodeId, ...runner, derived });
	}
	return byBoundary;
}

export function collectSsrAsyncRunnerDefinitions(
	input: PublicRenderModuleInput,
): ReadonlyMap<
	string,
	{
		readonly source: string;
		/** Reads the values the browser keys this async value on, in record order. */
		readonly key?: string;
		readonly dependencies: ReadonlyArray<string>;
		readonly async: boolean;
	}
> {
	const asyncCapableSyncIds = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.kind === 'computed' && binding.async !== true && binding.asyncCapable === true
				? [binding.id]
				: [],
		),
	);
	const registeredGraphNodeIds = new Set(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'async-computed-runner' ||
			(symbol.kind === 'sync-computed-derive' && asyncCapableSyncIds.has(symbol.graphNodeId))
				? [symbol.graphNodeId]
				: [],
		),
	);
	const computedByGraphNode = new Map(
		input.protocolState.computed.map((computed) => [computed.graphNodeId, computed]),
	);
	// A shared() instance has no render-body local, so its fields are read from the render's state map.
	const sharedGraphNodeIds = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.sharedDefinitionId !== undefined ? [binding.id] : [],
		),
	);
	const asyncComputedIds = asyncComputedGraphNodeIds(input.semanticGraph);
	return new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'async-computed-runner' ||
			(symbol.kind === 'sync-computed-derive' && asyncCapableSyncIds.has(symbol.graphNodeId))
				? [
						[
							symbol.graphNodeId,
							{
								source: ssrAsyncRunnerSource(
										symbol,
										registeredGraphNodeIds,
										input,
										sharedGraphNodeIds,
										asyncComputedIds,
									),
								dependencies: (
									computedByGraphNode.get(symbol.graphNodeId)?.dependencies ?? []
								)
									.map((dependency) => dependency.graphNodeId)
									.filter((graphNodeId) =>
										registeredGraphNodeIds.has(graphNodeId),
									),
								async: symbol.kind === 'async-computed-runner',
								...(symbol.kind === 'async-computed-runner' && {
									key: ssrAsyncKeySource(
										symbol,
										computedByGraphNode.get(symbol.graphNodeId)?.dependencies ?? [],
										registeredGraphNodeIds,
										sharedGraphNodeIds,
									),
								}),
							},
						] as const,
					]
				: [],
		),
	);
}

// The browser keys an async value on its record's dependencies; the server reads the same values through the locals its runner closes over.
function ssrAsyncKeySource(
	symbol: Extract<
		PublicRenderModuleInput['symbolResolver']['symbols'][number],
		{ readonly kind: 'async-computed-runner' }
	>,
	recordDependencies: ReadonlyArray<{ readonly graphNodeId: string; readonly path?: ReadonlyArray<string> }>,
	registeredGraphNodeIds: ReadonlySet<string>,
	stateGraphNodeIds: ReadonlySet<string>,
): string | undefined {
	if (recordDependencies.length === 0) return undefined;
	const reads: string[] = [];
	for (const { graphNodeId, path = [] } of recordDependencies) {
		if (registeredGraphNodeIds.has(graphNodeId)) {
			reads.push(`marklessRun.read(${JSON.stringify(graphNodeId)},${JSON.stringify(path)})`);
			continue;
		}
		if (stateGraphNodeIds.has(graphNodeId)) {
			reads.push(
				`marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(graphNodeId)}),${JSON.stringify(path)})`,
			);
			continue;
		}
		const dependency = (symbol.dependencies ?? []).find(
			(candidate) =>
				candidate.graphNodeId === graphNodeId &&
				candidate.path.length === path.length &&
				candidate.path.every((segment, index) => segment === path[index]),
		);
		if (!dependency) return undefined;
		const { name, members } = dependency.local;
		reads.push(name + members.map((member) => `?.[${JSON.stringify(member)}]`).join(''));
	}
	// The browser's key shape (web async-plane.ts): one value as itself unless it is an object, else the list.
	return reads.length > 1 ? `(marklessRun)=>[${reads.join(',')}]` : `(marklessRun)=>{const marklessKey=${reads[0]};return Object(marklessKey)===marklessKey?[marklessKey]:marklessKey}`;
}

// The author's code stands inside these functions, so the one name they add is the framework's: a plain `read` hid a helper called that.
function ssrAsyncRunnerSource(
	symbol: Extract<
		PublicRenderModuleInput['symbolResolver']['symbols'][number],
		{ readonly kind: 'async-computed-runner' | 'sync-computed-derive' }
	>,
	registeredGraphNodeIds: ReadonlySet<string>,
	input: PublicRenderModuleInput,
	stateGraphNodeIds: ReadonlySet<string> = new Set(),
	asyncComputedIds: ReadonlySet<string> = new Set(),
): string {
	// One local per read root. A dependency whose node sits BELOW that root (a
	// shared instance's `allChecked` resolves to the computed itself) contributes
	// a member of the local instead of replacing it.
	const roots = new Map<string, { root: string | null; members: Map<string, string> }>();
	for (const dependency of symbol.dependencies ?? []) {
		const registered = registeredGraphNodeIds.has(dependency.graphNodeId);
		if (!registered && !stateGraphNodeIds.has(dependency.graphNodeId)) continue;
		const { name, members: sourceMembers } = dependency.local;
		const entry = roots.get(name) ?? { root: null, members: new Map<string, string>() };
		roots.set(name, entry);
		const read = (path: ReadonlyArray<string>) =>
			registered
				? `marklessRun.read(${JSON.stringify(dependency.graphNodeId)},${JSON.stringify(path)})`
				: `marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(dependency.graphNodeId)}),${JSON.stringify(path)})`;
		// An async computed's read starts at its snapshot's `value`, which no authored member names.
		const snapshotSegments =
			asyncComputedIds.has(dependency.graphNodeId) && dependency.path[0] === 'value' ? 1 : 0;
		if (dependency.path.length - snapshotSegments >= sourceMembers.length) {
			entry.root ??= read(dependency.path.slice(0, dependency.path.length - sourceMembers.length));
			continue;
		}
		const member = sourceMembers[0];
		if (!member || entry.members.has(member)) continue;
		// The authored expression reads the member's own fields itself, so the member is the whole value.
		const readsFields = dependency.path
			.slice(snapshotSegments)
			.every((field, at) => field === sourceMembers[at + 1]);
		entry.members.set(
			member,
			read(readsFields ? dependency.path.slice(0, snapshotSegments) : dependency.path),
		);
	}
	const declarations = [...roots].flatMap(([name, entry]) => {
		const members = [...entry.members].map(([key, read]) => `${JSON.stringify(key)}:${read}`);
		if (members.length === 0) return entry.root ? [`const ${name}=${entry.root};`] : [];
		const spread = entry.root ? [`...${entry.root}`] : [];
		return [`const ${name}={${[...spread, ...members].join(',')}};`];
	});
	const authored = stripAuthoredExpression(symbol.source, {
		filename: input.source.filename,
		what: 'a computed runner carried into the SSR module',
		...definitionPlace(input, symbol.graphNodeId),
	});
	if (symbol.kind === 'sync-computed-derive') {
		return `(marklessRun)=>{${declarations.join('')}return (${authored})()}`;
	}
	if (declarations.length === 0) return authored;
	return `(marklessRun)=>{${declarations.join('')}return (${authored})({key:marklessRun.key,signal:marklessRun.signal,read:marklessRun.read})}`;
}

// A shared() computed lives in the factory, so SSR has no render-body local to
// re-read: it derives the value from the factory's seeded state nodes instead.
export function collectSsrSharedComputedSources(
	input: PublicRenderModuleInput,
): ReadonlyMap<string, string> {
	const sharedGraphNodeIds = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.sharedDefinitionId !== undefined ? [binding.id] : [],
		),
	);
	if (sharedGraphNodeIds.size === 0) return new Map();

	return new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'sync-computed-derive' && sharedGraphNodeIds.has(symbol.graphNodeId)
				? ([
						[
							symbol.graphNodeId,
							ssrAsyncRunnerSource(symbol, sharedGraphNodeIds, input),
						],
					] as const)
				: [],
		),
	);
}

export { TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX };

/**
 * A recombined template expression that reads a shared() instance has no
 * render-body local either: the instance is not a binding, so SSR derives the
 * value from the factory's seeded state nodes exactly as a shared computed does.
 */
export function collectSsrTemplateComputedSources(
	input: PublicRenderModuleInput,
): ReadonlyMap<string, string> {
	const sharedGraphNodeIds = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.sharedDefinitionId !== undefined ? [binding.id] : [],
		),
	);
	if (sharedGraphNodeIds.size === 0) return new Map();

	return new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'sync-computed-derive' &&
			symbol.graphNodeId.startsWith(TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX) &&
			(symbol.dependencies ?? []).some((dependency) =>
				sharedGraphNodeIds.has(dependency.graphNodeId),
			)
				? ([
						[
							symbol.graphNodeId,
							ssrAsyncRunnerSource(symbol, sharedGraphNodeIds, input),
						],
					] as const)
				: [],
		),
	);
}
