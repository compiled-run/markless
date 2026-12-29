import { resolve } from 'pathe';
import { type Logger, type Plugin, version } from 'vite';
import { nearestManifest } from '../optimized-deps.ts';

/** What to say about a Vite the package's peer range leaves out. */
export async function unsupportedVite(viteVersion: string): Promise<string | undefined> {
	const own = (await nearestManifest(resolve(import.meta.dirname)))?.manifest;
	const lowest = own?.peerDependencies?.vite?.slice(1);
	if (own?.version === undefined || lowest === undefined) return undefined;
	const [lowestMajor = 0, lowestMinor = 0] = lowest.split('.').map(Number);
	const [major = 0, minor = 0] = viteVersion.split('.').map(Number);
	if (major === lowestMajor && minor >= lowestMinor) return undefined;
	return `Markless ${own.version} needs Vite ${lowest} or newer, below ${lowestMajor + 1}. This app has ${viteVersion}. Run \`npm install -D vite@^${lowest}\`.`;
}

/** Warns on such a Vite: a package manager may install one and say little or nothing. */
export function supportedVite(viteVersion: string = version): Plugin {
	const check = async (logger: Logger) => {
		const problem = await unsupportedVite(viteVersion);
		if (problem) logger.warn(problem);
	};
	return {
		name: 'markless:supported-vite',
		// The client build's own process resolves the config again but runs neither hook, so this prints once.
		buildApp: { order: 'pre', handler: (builder) => check(builder.config.logger) },
		configureServer: (server) => check(server.config.logger),
	};
}
