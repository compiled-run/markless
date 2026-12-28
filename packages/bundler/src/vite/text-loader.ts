import { type BuildEnvironment, DevEnvironment } from 'vite';
import type { TextLoader } from '../module-sources.ts';

/** Runs the load hooks of a build's own plugins outside its module graph: what they load never becomes part of the build. */
export async function buildTextLoader(environment: BuildEnvironment): Promise<TextLoader> {
	const { name } = environment;
	const config = environment.getTopLevelConfig();
	const options = config.environments[name]!;
	const loader = new DevEnvironment(
		name,
		{
			...config,
			environments: {
				[name]: {
					...options,
					isBundled: false,
					optimizeDeps: { ...options.optimizeDeps, noDiscovery: true, include: [] },
					// Load hooks alone: every other hook has already run for the build itself.
					plugins: environment.plugins.flatMap((plugin) =>
						plugin.load
							? [{ name: plugin.name, enforce: plugin.enforce, load: plugin.load }]
							: [],
					),
				},
			},
		},
		{ hot: false },
	);
	await loader.init();
	return loader.pluginContainer;
}
