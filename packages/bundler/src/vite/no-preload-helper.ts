import { type Plugin, version } from 'vite';

type Environment = Parameters<NonNullable<Plugin['applyToEnvironment']>>[0];

// The plugin through which Vite wraps each dynamic import in its preload helper, and the helper's module.
const HELPER_WRITER = 'native:import-analysis-build';
const HELPER_MODULE = '\0vite/preload-helper';

/**
 * Keeps Vite's preload helper out of client builds. Vite has no setting for it, and writes none for a server, so
 * the one plugin that writes it is told that every environment is a server.
 */
export function noPreloadHelper(viteVersion: string = version): Plugin {
	return {
		name: 'markless:no-preload-helper',
		apply: 'build',
		applyToEnvironment: (environment) =>
			environment.config.consumer === 'client' && !environment.config.build.lib,
		configResolved(config) {
			// A library build gets no helper from Vite.
			if (config.build.lib) return;
			const writer = config.plugins.find((plugin) => plugin.name === HELPER_WRITER);
			const applies = writer?.applyToEnvironment;
			if (!writer || !applies)
				throw new Error(
					`Markless cannot build with Vite ${viteVersion}: this Vite has no plugin named "${HELPER_WRITER}", through which Markless keeps Vite's own wrapper off dynamic imports. Install a Vite version this Markless version supports.`,
				);
			writer.applyToEnvironment = (environment) => applies.call(writer, asServer(environment));
		},
		buildEnd(error) {
			if (error) return;
			for (const id of this.getModuleIds())
				if (id.startsWith(HELPER_MODULE))
					this.error(
						`Markless cannot build with Vite ${viteVersion}: it still wrapped the app's dynamic imports in its preload helper, and buttons in the built app could do nothing. Install a Vite version this Markless version supports.`,
					);
		},
	};
}

function asServer(environment: Environment): Environment {
	const config: Environment['config'] = Object.create(environment.config, {
		consumer: { value: 'server' },
	});
	return Object.create(environment, { config: { value: config } });
}
