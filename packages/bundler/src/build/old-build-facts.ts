// Deleting a file is the one step here no bundler API offers, so it needs the host's file system.
import { rm, rmdir } from 'node:fs/promises';
import { dirname } from 'pathe';
import { legacyBuildManifestDir } from '../output-layout.ts';
import { BUILD_FACTS, marklessBuildManifestPath } from './build-manifests.ts';

/** Removes facts an earlier build left that this one does not write, so no reader takes them for current. */
export async function removeStaleBuildFacts(
	clientOutDir: string,
	facts: ReadonlyMap<string, string>,
): Promise<void> {
	await Promise.all(
		BUILD_FACTS.filter((fact) => !facts.has(fact)).map((fact) =>
			rm(marklessBuildManifestPath(clientOutDir, fact), { force: true }),
		),
	);
}

/** Removes the build facts folder earlier versions wrote, for outputs no host empties before a build (Nitro empties `.output` itself). */
export async function removeLegacyBuildManifestDir(clientOutDir: string): Promise<void> {
	const legacy = legacyBuildManifestDir(clientOutDir);
	await rm(legacy, { recursive: true, force: true });
	await rmdir(dirname(legacy)).catch(() => undefined);
}
