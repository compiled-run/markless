import { normalize } from 'pathe';
import { withoutLeadingSlash } from 'ufo';
import { PACKED_MODULES } from '@markless/web/packed-modules';
import type {
	BundleGraphAdder,
	PreloadGraphEntriesAdder,
	MarklessBuildMetadata,
	MarklessBundle,
	MarklessBundleGraph,
} from '../types.ts';

type BundleGraphRecord = Partial<MarklessBundle>;

const MINIMUM_CONNECTION_BYTES_PER_SECOND = (300 * 1024) / 8;
const SLOW_BUNDLE_TOTAL = MINIMUM_CONNECTION_BYTES_PER_SECOND * 0.5;
const SMALL_BUNDLE_TOTAL = 1000;

export function convertManifestToBundleGraph(
	manifest: MarklessBuildMetadata,
	bundleGraphAdders?: Set<BundleGraphAdder>,
): MarklessBundleGraph {
	const graph = bundleGraphRecords(manifest, bundleGraphAdders);
	const staticDependencies = reducedStaticDependencies(graph);

	const nodes = Object.keys(graph)
		.sort()
		.map((name) => {
			const bundle = graph[name];
			const dynamicImports = (bundle?.dynamicImports ?? [])
				.map((dep) => [dep, dynamicImportMarker(bundle, graph[dep])] as const)
				.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
			const deps: Array<string | number> = [...staticDependencies.get(name)!].sort();
			let lastMarker: number | undefined;
			for (const [dep, marker] of dynamicImports) {
				if (marker !== lastMarker) {
					deps.push(marker);
					lastMarker = marker;
				}
				deps.push(dep);
			}
			return [name, deps] as const;
		});
	const indexes = new Map<string, number>();
	let index = 0;
	for (const [name, deps] of nodes) {
		indexes.set(name, index);
		index += 1 + deps.length;
	}
	return nodes.flatMap(([name, deps]) => [
		name,
		...deps.map((dep) => {
			if (typeof dep === 'number') {
				return dep;
			}

			return indexes.get(dep)!;
		}),
	]);
}

export function reducedStaticDependencies(
	graph: Record<string, BundleGraphRecord>,
	onClosure?: (name: string) => void,
) {
	const dependencies = new Map(
		Object.entries(graph).map(([name, bundle]) => [name, new Set(bundle.imports)] as const),
	);
	const incoming = new Map([...dependencies.keys()].map((name) => [name, 0]));
	for (const imports of dependencies.values()) {
		for (const name of imports) incoming.set(name, incoming.get(name)! + 1);
	}
	const queue = [...incoming.keys()].filter((name) => incoming.get(name) === 0);
	for (let index = 0; index < queue.length; index++) {
		for (const name of dependencies.get(queue[index]!)!) {
			const remaining = incoming.get(name)! - 1;
			incoming.set(name, remaining);
			if (remaining === 0) queue.push(name);
		}
	}
	// Cyclic ESM is valid; retain its edges instead of applying DAG-only reduction.
	if (queue.length !== dependencies.size) return dependencies;
	const position = new Map(queue.map((name, index) => [name, index]));
	const words = Math.ceil(queue.length / 32);
	const reachable: Uint32Array[] = [];
	for (let index = queue.length - 1; index >= 0; index--) {
		const name = queue[index]!;
		const imports = dependencies.get(name)!;
		const reach = new Uint32Array(words);
		for (const dep of imports) {
			const depReach = reachable[position.get(dep)!]!;
			for (let word = 0; word < words; word++) reach[word]! |= depReach[word]!;
		}
		onClosure?.(name);
		const kept = new Set<string>();
		for (const dep of imports) {
			const bit = position.get(dep)!;
			if ((reach[bit >>> 5]! & (1 << (bit & 31))) === 0) kept.add(dep);
		}
		for (const dep of imports) {
			const bit = position.get(dep)!;
			reach[bit >>> 5]! |= 1 << (bit & 31);
		}
		reachable[index] = reach;
		dependencies.set(name, kept);
	}
	return dependencies;
}

export function createPreloadGraphAdder(addEntries: PreloadGraphEntriesAdder): BundleGraphAdder {
	return (manifest) =>
		addEntries({
			manifest,
			hasBundle: (bundleName) => !!manifest.bundles[bundleName],
			bundlesForOrigins: (origins) => bundlesForOrigins(manifest, origins),
		});
}

function bundlesForOrigins(manifest: MarklessBuildMetadata, origins: readonly string[]) {
	const normalizedOrigins = new Set(origins.map(normalizeManifestOrigin));
	const bundles: string[] = [];
	for (const [bundleName, bundle] of Object.entries(manifest.bundles)) {
		if (
			bundle.origins?.some((origin) => normalizedOrigins.has(normalizeManifestOrigin(origin)))
		) {
			bundles.push(bundleName);
		}
	}
	return bundles.sort();
}

function bundleGraphRecords(
	manifest: MarklessBuildMetadata,
	bundleGraphAdders?: Set<BundleGraphAdder>,
) {
	const graph: Record<string, BundleGraphRecord> = { ...manifest.bundles };
	const runtimeBundles = runtimeBundleNamesByModuleId(manifest);
	for (const module of manifest.modules) {
		const runtimeModuleIdsBySymbolId = new Map(
			(module.runtimeDemandMap?.symbols ?? []).map((symbol) => [
				symbol.symbolId,
				symbol.runtimeModuleIds,
			]),
		);
		for (const symbol of module.symbols) {
			if (!symbol.fileName) continue;
			const bundle = manifest.bundles[symbol.fileName];
			const imports = [
				...(bundle?.imports ?? []),
				...(module.resolver.fileName ? [module.resolver.fileName] : []),
			];
			const runtimeDemandBundles = (
				runtimeModuleIdsBySymbolId.get(symbol.symbolId) ?? []
			).flatMap((id) => runtimeBundles.get(id) ?? []);
			const symbolBundle: BundleGraphRecord = {
				size: 0,
				total: 0,
				dynamicImports: [...new Set([symbol.fileName, ...runtimeDemandBundles])],
			};
			if (imports.length > 0) {
				symbolBundle.imports = imports;
			}
			graph[symbol.symbolId] = symbolBundle;
		}
	}
	for (const [bundleName, bundle] of Object.entries(graph)) {
		for (const symbolId of bundle.symbols ?? []) {
			if (symbolId === bundleName) continue;
			const symbolBundle = graph[symbolId] ?? { size: 0, total: 0 };
			graph[symbolId] = appendDynamicImport(symbolBundle, bundleName);
		}
	}
	if (bundleGraphAdders) {
		const combined = { ...manifest, bundles: graph as MarklessBuildMetadata['bundles'] };
		for (const add of bundleGraphAdders) {
			Object.assign(graph, add(combined));
		}
	}

	for (const bundleName of Object.keys(graph)) {
		const bundle = graph[bundleName];
		if (!bundle) continue;

		graph[bundleName] = {
			...bundle,
			imports: bundle.imports?.filter((dep) => graph[dep]) ?? [],
			dynamicImports: bundle.dynamicImports?.filter((dep) => graph[dep]) ?? [],
		};
	}
	const used = new Set<string>();
	for (const bundle of Object.values(graph)) {
		for (const dep of bundle.imports ?? []) used.add(dep);
		for (const dep of bundle.dynamicImports ?? []) used.add(dep);
	}
	for (const [bundleName, bundle] of Object.entries(graph)) {
		if (!used.has(bundleName) && !bundle.imports?.length && !bundle.dynamicImports?.length) {
			delete graph[bundleName];
		}
	}
	return graph;
}

function appendDynamicImport(bundle: BundleGraphRecord, dependency: string): BundleGraphRecord {
	if (bundle.dynamicImports?.includes(dependency)) return bundle;
	return {
		...bundle,
		dynamicImports: [...(bundle.dynamicImports ?? []), dependency],
	};
}

function runtimeBundleNamesByModuleId(
	manifest: MarklessBuildMetadata,
): ReadonlyMap<string, string[]> {
	const entries = new Map<string, string[]>();
	for (const [bundleName, bundle] of Object.entries(manifest.bundles)) {
		for (const origin of bundle.origins ?? []) {
			for (const runtimeModuleId of runtimeModuleIdsOf(origin))
				entries.set(runtimeModuleId, [...(entries.get(runtimeModuleId) ?? []), bundleName]);
		}
	}
	for (const [id, names] of entries) entries.set(id, names.sort());
	return entries;
}

/** The runtime modules a file holds, by the ids the compiler's demand maps name: one per source file, or what a published file packs. */
export function runtimeModuleIdsOf(origin: string): ReadonlyArray<string> {
	const path = normalizeManifestOrigin(origin);
	for (const name of ['web', 'core'] as const) {
		const source = pathAfter(path, `packages/${name}/src/`);
		if (source?.endsWith('.ts')) return [`${name}/${source.slice(0, -'.ts'.length)}`];
		const published = pathAfter(path, `@markless/${name}/dist/`);
		if (!published?.endsWith('.js')) continue;
		// Core publishes each entry under its source path; web also shares files between entries, which its own table names.
		const held =
			name === 'core'
				? [published.slice(0, -'.js'.length)]
				: (PACKED_MODULES[published] ?? []);
		return held.map((module) => `${name}/${module}`);
	}
	return [];
}

function pathAfter(path: string, marker: string): string | undefined {
	const index = path.lastIndexOf(marker);
	return index === -1 ? undefined : path.slice(index + marker.length);
}

function dynamicImportMarker(
	bundle: BundleGraphRecord | undefined,
	dependency: BundleGraphRecord | undefined,
) {
	let probability = 0.5;
	if (hasRelatedOrigin(bundle, dependency)) probability += 0.25;
	if ((dependency?.total ?? 0) > SLOW_BUNDLE_TOTAL) {
		if (probability > 0.5) {
			probability += 0.02;
		} else {
			probability -= 0.02;
		}
	}
	if ((dependency?.total ?? 0) < SMALL_BUNDLE_TOTAL) probability += 0.15;
	probability = Math.min(probability, 0.99);
	return -Math.round(probability * 10);
}

function hasRelatedOrigin(
	bundle: BundleGraphRecord | undefined,
	dependency: BundleGraphRecord | undefined,
) {
	return !!bundle?.origins?.some((origin) =>
		dependency?.origins?.some((depOrigin) => depOrigin.startsWith(origin)),
	);
}

function normalizeManifestOrigin(origin: string) {
	return withoutLeadingSlash(normalize(origin));
}

// A module only `this.load` reached ships in no chunk, and which ones it reached depends on compile order.
export function entryReachableModuleIds(context: {
	getModuleIds(): Iterable<string>;
	getModuleInfo(id: string): {
		readonly isEntry: boolean;
		readonly importedIds: readonly string[];
		readonly dynamicallyImportedIds: readonly string[];
	} | null;
}): string[] {
	const ids = [...context.getModuleIds()];
	const reached = new Set<string>();
	const pending = ids.filter((id) => context.getModuleInfo(id)?.isEntry);
	for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
		if (reached.has(id)) continue;
		reached.add(id);
		const info = context.getModuleInfo(id);
		if (info) pending.push(...info.importedIds, ...info.dynamicallyImportedIds);
	}
	return ids.filter((id) => reached.has(id));
}
