import { basename, dirname, join } from 'pathe';

/** The one folder beside a client output where Markless writes files for tooling: `.output/markless` for `.output/public`. Never served. */
export const MARKLESS_TOOLING_DIR = 'markless';

/** Generated type declarations, such as the router's route types, inside the tooling folder. */
export const MARKLESS_TYPES_DIR = 'types';

/** Build facts and reports, such as `byte-attribution.json`, inside the tooling folder. */
export const MARKLESS_BUILD_FACTS_DIR = 'build';

/** The tooling folder for a client output. */
export function marklessToolingDir(clientOutDir: string): string {
	return join(dirname(clientOutDir), MARKLESS_TOOLING_DIR);
}

/** Where build-time hand-off files for a client output live: beside it, never inside the directory a host serves. */
export function marklessBuildManifestDir(clientOutDir: string): string {
	return join(marklessToolingDir(clientOutDir), MARKLESS_BUILD_FACTS_DIR);
}

/** Where Markless 0.x before this layout wrote build facts; a build removes it so an upgraded `.output` keeps one tooling folder. */
export function legacyBuildManifestDir(clientOutDir: string): string {
	return join(dirname(clientOutDir), '.markless', basename(clientOutDir));
}
