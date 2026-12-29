import type {
	SemanticGraphAlias,
	SemanticGraphArtifact,
	SemanticGraphBinding,
} from '../artifacts.ts';
import { leadingName, memberStep, NAME } from './names.ts';

const asyncSnapshotKeys = new Set(['status', 'version', 'key', 'error', 'value']);

// The graph path a markup read names; `a?.b` and `a!.b` read `a.b`.
export function templateReadPath(read: {
	readonly source: string;
	readonly pathSource?: string;
}): string {
	return read.pathSource ?? read.source;
}

export function resolveGraphPath(
	source: string,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	aliases: ReadonlyMap<string, SemanticGraphAlias> = new Map(),
): ResolvedGraphPath | null {
	const segments = splitStaticGraphPath(source);
	return resolveGraphSegments(segments, bindings, aliases, new Set(), undefined);
}

export type ResolvedGraphPath = {
	readonly binding: SemanticGraphBinding;
	readonly path: ReadonlyArray<string>;
	readonly bindingId?: string;
	readonly componentId?: string;
	readonly componentName?: string;
	readonly declarationSpan?: SemanticGraphBinding['sourceSpan'];
};

export function graphBindingMap(
	graph: Pick<SemanticGraphArtifact, 'graphBindings'>,
	sharedDefinitionId?: string | null,
	componentName?: string | null,
): ReadonlyMap<string, SemanticGraphBinding> {
	const bindings = new Map<string, SemanticGraphBinding>();

	for (const binding of graph.graphBindings) {
		if (!isInGraphScope(binding.sharedDefinitionId, sharedDefinitionId)) continue;
		if (
			componentName !== undefined &&
			binding.componentName !== undefined &&
			binding.componentName !== componentName
		) {
			continue;
		}
		// An unscoped lookup reaches every store in the module; the reader's own name still wins.
		if (
			sharedDefinitionId === undefined &&
			binding.sharedDefinitionId !== undefined &&
			bindings.has(binding.name) &&
			bindings.get(binding.name)!.sharedDefinitionId === undefined
		)
			continue;
		bindings.set(binding.name, binding);
	}

	return bindings;
}

// Sync and template contexts read an async computed through its boundary-guarded
// snapshot value. This includes a bare read: the graph root is snapshot metadata,
// never the authored result.
export function runtimeGraphReadPath(
	binding: SemanticGraphBinding,
	path: ReadonlyArray<string>,
): ReadonlyArray<string> {
	return binding.kind === 'computed' && binding.async === true
		? asyncComputedReadPath(path)
		: path;
}

// `x.value` / `x.status` are resolved-value fields; the runtime unwraps only non-meta heads itself.
export function asyncComputedReadPath(path: ReadonlyArray<string>): ReadonlyArray<string> {
	return path.length === 0 || asyncSnapshotKeys.has(path[0]) ? ['value', ...path] : path;
}

export function asyncComputedGraphNodeIds(
	graph: Pick<SemanticGraphArtifact, 'graphBindings'> | undefined,
): ReadonlySet<string> {
	return new Set(
		(graph?.graphBindings ?? []).flatMap((binding) =>
			binding.kind === 'computed' && binding.async === true ? [binding.id] : [],
		),
	);
}

/**
 * Whether a value is a loaded one or can be worked out from one, as far as this file knows: what a prop or a helper
 * from another file brings is decided there, so it counts.
 */
export function mayComeFromLoadedValue(
	graph: Pick<SemanticGraphArtifact, 'graphBindings'> | undefined,
	graphNodeId: string,
	seen: ReadonlySet<string> = new Set(),
): boolean {
	const binding = graph?.graphBindings.find(({ id }) => id === graphNodeId);
	if (!binding || binding.kind === 'prop') return true;
	if (binding.kind !== 'computed') return false;
	if (binding.async || binding.asyncCapable || !binding.dependencies) return true;
	const within = new Set(seen).add(graphNodeId);
	return binding.dependencies.some(
		(read) => !within.has(read.graphNodeId) && mayComeFromLoadedValue(graph, read.graphNodeId, within),
	);
}

// The one path browser code reads a graph node under: an async computed's is its snapshot's value.
export function browserReadPath(
	graphNodeId: string,
	path: ReadonlyArray<string>,
	asyncComputedIds: ReadonlySet<string>,
): ReadonlyArray<string> {
	return asyncComputedIds.has(graphNodeId) ? asyncComputedReadPath(path) : path;
}

// Render data keeps a test's authored path; the browser reads an async computed's snapshot value.
export function browserGraphReads<Read extends { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>(
	reads: ReadonlyArray<Read>,
	asyncComputedIds: ReadonlySet<string>,
): ReadonlyArray<Read> {
	return reads.map((read) => ({ ...read, path: browserReadPath(read.graphNodeId, read.path, asyncComputedIds) }));
}

// A computed runner needs the upstream resolved object before its authored
// member access runs; reading the snapshot root would make `upstream.member`
// inspect metadata instead.
export function runtimeGraphDependencyPath(
	binding: SemanticGraphBinding,
	path: ReadonlyArray<string>,
): ReadonlyArray<string> {
	return binding.kind === 'computed' && binding.async === true ? ['value', ...path] : path;
}

export function semanticAliasMap(
	graph: Pick<SemanticGraphArtifact, 'aliases'>,
	sharedDefinitionId?: string | null,
	componentName?: string | null,
): ReadonlyMap<string, SemanticGraphAlias> {
	const aliases = new Map<string, SemanticGraphAlias>();

	for (const alias of graph.aliases) {
		if (!isInGraphScope(alias.sharedDefinitionId, sharedDefinitionId)) continue;
		// A store's local names nothing in a component.
		if (sharedDefinitionId === undefined && typeof componentName === 'string' && alias.sharedDefinitionId !== undefined)
			continue;
		if (
			componentName !== undefined &&
			alias.componentName !== undefined &&
			alias.componentName !== componentName
		) {
			continue;
		}
		aliases.set(alias.name, alias);
	}

	return aliases;
}

/** What a component's name stands for when it names a part of an async value, as `entry` in `const entry = loaded.entry` does; the rest of a pattern is no part. */
export function asyncPartNamed(
	graph: Pick<SemanticGraphArtifact, 'aliases' | 'graphBindings'>,
	name: string,
	componentName: string,
): ResolvedGraphPath | undefined {
	const aliases = semanticAliasMap(graph, null, componentName);
	for (let at: string | undefined = name; at && aliases.has(at); at = splitStaticGraphPath(aliases.get(at)!.target)[0])
		if (aliases.get(at)!.excludedPaths) return undefined;
	const part = aliases.has(name)
		? resolveGraphPath(name, graphBindingMap(graph, null, componentName), aliases)
		: null;
	return part?.binding.kind === 'computed' && part.binding.asyncCapable === true ? part : undefined;
}

function isInGraphScope(
	valueSharedDefinitionId: string | undefined,
	requestedSharedDefinitionId: string | null | undefined,
): boolean {
	if (requestedSharedDefinitionId === undefined) return true;
	if (requestedSharedDefinitionId === null) return valueSharedDefinitionId === undefined;

	return valueSharedDefinitionId === requestedSharedDefinitionId;
}

export function graphPathSource(
	binding: SemanticGraphBinding,
	path: ReadonlyArray<string>,
): string {
	return path.reduce(graphMemberSource, binding.name);
}

export function uniqueBy<T>(values: T[], keyOf: (value: T) => string): T[] {
	const seen = new Set<string>();
	const unique: T[] = [];

	for (const value of values) {
		const key = keyOf(value);
		if (seen.has(key)) continue;

		seen.add(key);
		unique.push(value);
	}

	return unique;
}

function resolveGraphSegments(
	segments: ReadonlyArray<string>,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
	visitedAliases: Set<string>,
	owner: Omit<ResolvedGraphPath, 'binding' | 'path'> | undefined,
): ResolvedGraphPath | null {
	if (segments.length === 0) return null;

	const alias = aliases.get(segments[0]);
	if (alias) {
		if (visitedAliases.has(alias.name)) return null;
		if (aliasExcludesPath(alias, segments.slice(1))) return null;

		visitedAliases.add(alias.name);
		return resolveGraphSegments(
			[...splitStaticGraphPath(alias.target), ...segments.slice(1)],
			bindings,
			aliases,
			visitedAliases,
			owner ?? {
				bindingId: alias.bindingId,
				componentId: alias.componentId,
				componentName: alias.componentName,
				declarationSpan: alias.sourceSpan,
			},
		);
	}

	const binding = bindings.get(segments[0]);
	if (!binding) return null;

	return {
		binding,
		path: segments.slice(1),
		bindingId: owner?.bindingId ?? binding.bindingId,
		componentId: owner?.componentId ?? binding.componentId,
		componentName: owner?.componentName ?? binding.componentName,
		declarationSpan: owner?.declarationSpan ?? binding.sourceSpan,
	};
}

function aliasExcludesPath(alias: SemanticGraphAlias, path: ReadonlyArray<string>): boolean {
	if (path.length === 0) return false;

	return (alias.excludedPaths ?? []).some((excludedPath) => {
		if (excludedPath.length > path.length) return false;

		return excludedPath.every((segment, index) => segment === path[index]);
	});
}

const QUOTED_MEMBER = /^\[\s*(?:'([^'\\]*)'|"([^"\\]*)")\s*\]/;
const INDEX_MEMBER = /^\[\s*(\d+)\s*\]/;
const DOTTED_MEMBER = new RegExp(`^\\.\\s*(${NAME}|\\d+)`, 'u');

// The source form of one member step: dotted when it can be, quoted otherwise, so
// `splitStaticGraphPath` reads a hyphenated key such as `aria-label` back intact.
export function graphMemberSource(base: string, key: string): string {
	return /^\d+$/.test(key) ? `${base}.${key}` : `${base}${memberStep(key)}`;
}

// Graph/member path parsing for compiler artifacts, not filesystem or URL path handling.
// Fails closed: anything but names, indexes and quoted keys (a call, an operator)
// was never a static path, and a partial split would read a key no object has.
export function splitStaticGraphPath(source: string): string[] {
	let rest = source.trim();
	const head = leadingName(rest);
	if (!head) return [];
	const segments = [head];
	rest = rest.slice(head.length).trimStart();
	while (rest.length > 0) {
		const quoted = QUOTED_MEMBER.exec(rest);
		const step = quoted ?? INDEX_MEMBER.exec(rest) ?? DOTTED_MEMBER.exec(rest);
		if (!step) return [];
		const segment = quoted ? (quoted[1] ?? quoted[2]!) : step[1]!;
		if (segment.length === 0) return [];
		segments.push(segment);
		rest = rest.slice(step[0].length).trimStart();
	}
	return segments;
}

export function valueAtPath(value: unknown, path: ReadonlyArray<string>): unknown {
	return path.reduce<unknown>(
		(current, key) =>
			(typeof current === 'object' || typeof current === 'function') && current !== null ? (Reflect.get(current, key) as unknown) : undefined,
		value,
	);
}
