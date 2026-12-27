import type { Plugin } from 'vite';

interface NitroBuiltins {
	readonly name: 'nitro:builtins';
	readonly resolveId: {
		readonly filter: { readonly id: RegExp };
		handler(id: string, importer: undefined, options: object): string | { readonly id: string };
	};
}

const isNitroBuiltins = (plugin: unknown): plugin is NitroBuiltins =>
	(plugin as { name?: unknown } | null | undefined)?.name === 'nitro:builtins';

// The deploy target's runtime modules (cloudflare:workers on Cloudflare) are those Nitro leaves under their own name in its own environment.
export function targetRuntimeModulesPlugin(): Plugin {
	let builtins: NitroBuiltins | undefined;
	const providedAtRunTime = (source: string) => {
		if (!builtins?.resolveId.filter.id.test(source)) return false;
		const resolved = builtins.resolveId.handler(source, undefined, {});
		return typeof resolved === 'object' && resolved.id === source;
	};
	return {
		name: 'markless-router:target-runtime-modules',
		apply: 'build',
		configResolved(config) {
			const plugins: unknown = config.environments.nitro?.build.rolldownOptions.plugins;
			builtins = Array.isArray(plugins) ? (plugins as unknown[]).find(isNitroBuiltins) : undefined;
		},
		resolveId(source, importer) {
			const environment = this.environment;
			if (environment.name === 'nitro' || !providedAtRunTime(source)) return;
			if (environment.config.consumer === 'server') return { id: source, external: true };
			this.error(
				`"${source}" is provided by the deploy target's server runtime, so browser code cannot import it${importer ? ` (imported by ${importer})` : ''}.\nFix: inside \`if (import.meta.env.SSR)\`, load the code that imports it with \`await import(...)\`; in the browser half, fetch an API route that calls it.`,
			);
		},
	};
}
