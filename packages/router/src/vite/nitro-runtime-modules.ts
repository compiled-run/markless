import { browserExternalId } from '@markless/bundler/rolldown';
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
	const standIns = new Map<string, string>();
	return {
		name: 'markless-router:target-runtime-modules',
		apply: 'build',
		configResolved(config) {
			const plugins: unknown = config.environments.nitro?.build.rolldownOptions.plugins;
			builtins = Array.isArray(plugins) ? (plugins as unknown[]).find(isNitroBuiltins) : undefined;
		},
		resolveId(source) {
			const environment = this.environment;
			if (environment.name === 'nitro' || !providedAtRunTime(source)) return;
			if (environment.config.consumer === 'server') return { id: source, external: true };
			// The build also asks where an import leads to learn which code is server code, so only an import kept in the graph is an error.
			const id = browserExternalId(source);
			standIns.set(id, source);
			return { id, moduleSideEffects: false };
		},
		load(id) {
			if (standIns.has(id)) return 'module.exports = {};';
		},
		buildEnd(error) {
			if (error) return;
			for (const [id, source] of standIns) {
				const info = this.getModuleInfo(id);
				const importer = info?.importers[0] ?? info?.dynamicImporters[0];
				if (importer === undefined) continue;
				this.error(
					`"${source}" is provided by the deploy target's server runtime, so browser code cannot import it (imported by ${importer}).\nFix: read it inside a \`computed(async () => ...)\` or an API route, which run before the page is shown; code that runs on a press fetches an API route.`,
				);
			}
		},
	};
}
