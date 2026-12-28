import { basename, join } from 'pathe';
import { marklessBuildManifestDir } from '../output-layout.ts';
import { writeFiles } from './folder-files.ts';
import {
	MARKLESS_BUILD_METADATA_FILES,
	MARKLESS_COMPILED_RECORDS,
	MARKLESS_PUBLIC_BUILD_METADATA_FILES,
} from './chunking.ts';
import { MARKLESS_IMPORT_MAP_ASSET } from './content-hash-names.ts';

export { marklessBuildManifestDir };

/** Where a build metadata file such as `build/bundle-graph.json` lands for a client output. */
export function marklessBuildManifestPath(clientOutDir: string, metadataFile: string): string {
	return join(marklessBuildManifestDir(clientOutDir), buildFactFileName(metadataFile));
}

/** The chunk import map a packed client build hands to the server that renders its documents. */
export function marklessImportMapPath(clientOutDir: string): string {
	return marklessBuildManifestPath(clientOutDir, MARKLESS_IMPORT_MAP_ASSET);
}

function buildFactFileName(fact: string): string {
	return fact === MARKLESS_IMPORT_MAP_ASSET ? 'import-map.json' : basename(fact);
}

const BUILD_FACTS: readonly string[] = [
	...MARKLESS_BUILD_METADATA_FILES,
	MARKLESS_IMPORT_MAP_ASSET,
];

export type BuildFactAsset = {
	readonly type: 'asset';
	readonly fileName: string;
	readonly source: string;
};

/** One client build's facts by asset name, held out of the output a host serves. */
export type BuildFacts = {
	/** Keeps a fact; true when the client output must carry it too. */
	keep(asset: BuildFactAsset): boolean;
	/** Keeps the facts other plugins emitted into `bundle` and takes out the ones a host must not serve. */
	takeFrom(bundle: Record<string, unknown>): void;
	readonly sources: ReadonlyMap<string, string>;
};

export function createBuildFacts(options: { readonly executionLogActive: boolean }): BuildFacts {
	const served: ReadonlySet<string> = new Set(
		options.executionLogActive ? MARKLESS_PUBLIC_BUILD_METADATA_FILES : [],
	);
	const sources = new Map<string, string>();
	const keep = ({ fileName, source }: BuildFactAsset) => {
		sources.set(fileName, source);
		return served.has(fileName);
	};
	return {
		sources,
		keep,
		takeFrom(bundle) {
			for (const fact of BUILD_FACTS) {
				const asset = bundle[fact] as
					| { readonly type: string; readonly source?: string | Uint8Array }
					| undefined;
				if (asset?.type !== 'asset' || asset.source === undefined) continue;
				const source =
					typeof asset.source === 'string'
						? asset.source
						: new TextDecoder().decode(asset.source);
				if (!keep({ type: 'asset', fileName: fact, source })) delete bundle[fact];
			}
		},
	};
}

/** The facts the environments built after the client read; the rest need not stay in memory once written. */
export function factsForLaterEnvironments(
	facts: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
	const records = facts.get(MARKLESS_COMPILED_RECORDS);
	return new Map(records === undefined ? [] : [[MARKLESS_COMPILED_RECORDS, records]]);
}

/** `bundle` with the facts taken out of it, for the checks that read every file a client build made. */
export function bundleWithBuildFacts(
	bundle: Readonly<Record<string, unknown>>,
	facts: ReadonlyMap<string, string>,
): Record<string, unknown> {
	const complete: Record<string, unknown> = { ...bundle };
	for (const [fileName, source] of facts)
		complete[fileName] = { type: 'asset', fileName, source } satisfies BuildFactAsset;
	return complete;
}

/** `facts` with an empty text for each one this build has none of, so writing them leaves nothing an earlier build wrote. */
export function withAbsentFactsEmpty(
	facts: ReadonlyMap<string, string>,
): ReadonlyMap<string, string> {
	return new Map([...BUILD_FACTS.map((fact) => [fact, ''] as const), ...facts]);
}

/** Writes the facts beside the client output. Rolldown refuses a file outside its output folder, so they get a write of their own. */
export async function writeBuildFacts(
	clientOutDir: string,
	facts: ReadonlyMap<string, string>,
): Promise<void> {
	await writeFiles(
		marklessBuildManifestDir(clientOutDir),
		new Map([...facts].map(([fact, source]) => [buildFactFileName(fact), source])),
	);
}
