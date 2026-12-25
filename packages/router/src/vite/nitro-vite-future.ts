import type { Plugin } from 'vite';

type ResolveId = (
	this: unknown,
	source: string,
	importer: string | undefined,
	options: object,
) => unknown;

/**
 * Nitro's alias plugin copies the options Vite resolves a module with, `ssr` among them, which Vite's `future` flags
 * report as deprecated. It never uses `ssr`, so it gets the options without it.
 */
export function withoutDeprecatedSsrOption(plugins: Plugin[]): Plugin[] {
	return plugins.map((plugin) => {
		const { applyToEnvironment } = plugin;
		if (plugin.name !== 'nitro:init' || !applyToEnvironment) return plugin;
		return {
			...plugin,
			applyToEnvironment(environment) {
				const applied = applyToEnvironment.call(this, environment);
				return Array.isArray(applied) ? applied.map(withoutSsrOption) : applied;
			},
		};
	});
}

function withoutSsrOption<Entry>(entry: Entry): Entry {
	const plugin = entry as { name?: string; resolveId?: { handler: ResolveId } };
	if (plugin?.name !== 'nitro:env-aliases' || !plugin.resolveId) return entry;
	const { handler } = plugin.resolveId;
	return {
		...entry,
		resolveId: {
			...plugin.resolveId,
			handler(this: unknown, source: string, importer: string | undefined, options: object) {
				const { ssr: _ssr, ...kept } = Object.getOwnPropertyDescriptors(
					options,
				) as PropertyDescriptorMap;
				return handler.call(this, source, importer, Object.defineProperties({}, kept));
			},
		},
	};
}
