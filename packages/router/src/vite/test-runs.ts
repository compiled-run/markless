import type { Plugin, PluginOption, UserConfig } from 'vite';

function plainPlugins(plugins: unknown): Plugin[] {
	return ([plugins] as unknown[])
		.flat(Infinity as 1)
		.filter(
			(plugin): plugin is Plugin =>
				typeof plugin === 'object' &&
				plugin !== null &&
				typeof (plugin as { name?: unknown }).name === 'string',
		);
}

// Vitest adds its own `vitest:` plugins to the config it runs tests from; a dev server or build that a test starts has none.
export function runsVitest(config: UserConfig): boolean {
	return plainPlugins(config.plugins).some((plugin) => plugin.name.startsWith('vitest:'));
}

/** The plugin, left out of the config Vitest runs tests from and applied as before everywhere else. */
export function outsideVitest(plugin: Plugin): Plugin {
	const { apply } = plugin;
	return {
		...plugin,
		apply: (config, env) =>
			!runsVitest(config) &&
			(apply === undefined ||
				(typeof apply === 'function' ? apply(config, env) : apply === env.command)),
	};
}

/** Nitro's plugins, each left out of a test run so no server starts and no app plugin loads. */
export function nitroOutsideVitest(plugins: PluginOption): Plugin[] {
	return plainPlugins(plugins).map(outsideVitest);
}
