import type { Plugin } from 'vite';

type External = string | RegExp;

// The deploy target's runtime modules (cloudflare:workers on Cloudflare) are the externals Nitro's preset gives its own environment.
export function targetRuntimeModulesPlugin(): Plugin {
	let provided: readonly External[] = [];
	const providedAtRunTime = (source: string) =>
		provided.some((entry) =>
			typeof entry === 'string' ? entry === source : entry.test(source),
		);
	return {
		name: 'markless-router:target-runtime-modules',
		apply: 'build',
		configResolved(config) {
			const external = config.environments.nitro?.build.rolldownOptions.external;
			const entries = Array.isArray(external) ? external : external ? [external] : [];
			provided = entries.filter(
				(entry): entry is External => typeof entry === 'string' || entry instanceof RegExp,
			);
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
