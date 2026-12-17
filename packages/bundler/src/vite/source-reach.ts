// Writes build/source-reach.json: the client build records what reaches the browser, each server build then adds what its API routes and render reach.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import type { Plugin, ResolvedConfig } from 'vite';
import { dirname, relative, resolve } from 'pathe';
import { MARKLESS_SOURCE_REACH } from '../build/chunking.ts';
import {
	type ReachGraph,
	type SourceReach,
	SOURCE_REACH_VERSION,
	browserReachRecord,
	environmentReach,
	withServerReach,
} from '../build/source-reach.ts';
import { marklessBuildManifestPath } from '../build/build-manifests.ts';
import { moduleSourceFile, normalizeVirtualId } from '../virtual-ids.ts';
import { isNodeBuiltinSpecifier } from './browser-node-guard.ts';
import type { MarklessTransformManifest } from '../types.ts';

type ModuleGraphContext = {
	getModuleIds(): IterableIterator<string>;
	getModuleInfo(id: string): {
		readonly isEntry: boolean;
		readonly importedIds: readonly string[];
		readonly dynamicallyImportedIds: readonly string[];
	} | null;
};

type Chunk = {
	readonly type: 'chunk';
	readonly modules: Readonly<Record<string, { readonly renderedLength: number }>>;
};

export function sourceReachRecord(options: {
	readonly clientEnvironment: string;
	readonly symbolManifests: () => Iterable<MarklessTransformManifest>;
}): Plugin & {
	api: { declareRequestHandlers(isRequestHandler: (file: string) => boolean): void };
} {
	let isRequestHandler: (file: string) => boolean = () => false;
	let config: ResolvedConfig | undefined;
	let serverReach: ReturnType<typeof environmentReach> | undefined;
	const clientOutDir = () => {
		const outDir = config?.environments[options.clientEnvironment]?.build.outDir;
		return config && outDir ? resolve(config.root, outDir) : undefined;
	};
	const graphOf = (
		context: ModuleGraphContext,
		bundle: Record<string, unknown>,
		labels: ReadonlyMap<string, string>,
	): ReachGraph => {
		const root = config!.root;
		const emitted = new Set<string>();
		// A module tree-shaking emptied stays in `moduleIds`; only rendered code reaches the page.
		for (const output of Object.values(bundle))
			if ((output as Chunk).type === 'chunk')
				for (const [id, module] of Object.entries((output as Chunk).modules))
					if (module.renderedLength > 0) emitted.add(id);
		const appModules = new Map<string, { file: string; carriesCode: boolean } | undefined>();
		return {
			ids: [...context.getModuleIds()],
			imports(id) {
				const info = context.getModuleInfo(id);
				return info ? [...info.importedIds, ...info.dynamicallyImportedIds] : [];
			},
			isEntry: (id) => context.getModuleInfo(id)?.isEntry === true,
			appModule(id) {
				if (appModules.has(id)) return appModules.get(id);
				const source = moduleSourceFile(id, root);
				const file = source && relative(root, source.file);
				const app =
					source &&
					file &&
					!file.startsWith('..') &&
					!file.split('/').includes('node_modules')
						? { file, carriesCode: source.carriesCode }
						: undefined;
				appModules.set(id, app);
				return app;
			},
			isEmitted: (id) => emitted.has(id),
			label: (id) => labels.get(normalizeVirtualId(id)),
		};
	};
	return {
		name: 'markless:source-reach',
		apply: 'build',
		sharedDuringBuild: true,
		api: {
			declareRequestHandlers(declared) {
				isRequestHandler = declared;
			},
		},
		configResolved(resolved) {
			config = resolved;
		},
		generateBundle(_output, bundle) {
			if (!config) return;
			if (this.environment.config.consumer === 'client') {
				const labels = symbolLabels(options.symbolManifests());
				this.emitFile({
					type: 'asset',
					fileName: MARKLESS_SOURCE_REACH,
					source: JSON.stringify(
						browserReachRecord(environmentReach(graphOf(this, bundle, labels))),
						null,
						'\t',
					),
				});
				return;
			}
			serverReach = environmentReach({
				...graphOf(this, bundle, new Map()),
				needsServer: isNodeBuiltinSpecifier,
			});
		},
		async writeBundle() {
			const outDir = clientOutDir();
			if (this.environment.config.consumer === 'client' || !serverReach || !outDir) return;
			const file = marklessBuildManifestPath(outDir, MARKLESS_SOURCE_REACH);
			const root = config!.root;
			const record = withServerReach(await readRecord(file), serverReach, (relativeFile) =>
				isRequestHandler(resolve(root, relativeFile)),
			);
			serverReach = undefined;
			await mkdir(dirname(file), { recursive: true });
			await writeFile(file, JSON.stringify(record, null, '\t'));
		},
	};
}

async function readRecord(file: string): Promise<SourceReach | undefined> {
	try {
		const record = JSON.parse(await readFile(file, 'utf8')) as SourceReach;
		return record.version === SOURCE_REACH_VERSION ? record : undefined;
	} catch {
		return undefined;
	}
}

function symbolLabels(manifests: Iterable<MarklessTransformManifest>): Map<string, string> {
	const labels = new Map<string, Set<string>>();
	for (const manifest of manifests)
		for (const symbol of manifest.symbols) {
			if (!symbol.label) continue;
			const id = normalizeVirtualId(symbol.virtualModuleId);
			labels.set(id, (labels.get(id) ?? new Set()).add(symbol.label));
		}
	return new Map([...labels].map(([id, names]) => [id, [...names].sort().join(', ')]));
}
