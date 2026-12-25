import { createIdResolver, type Plugin } from 'vite';
import { CALL_REACH_RESOLVE } from '../hooks/call-reach.ts';

/**
 * Answers, in dev, a resolve that only asks where an import leads. Vite's own answer would queue a package for the
 * browser's pre-bundle and name its bundled copy, though the import may never reach the browser.
 */
export function callReachResolver(): Plugin {
	let resolve: ReturnType<typeof createIdResolver>;
	return {
		name: 'markless:call-reach-resolver',
		enforce: 'pre',
		apply: 'serve',
		configResolved(config) {
			resolve = createIdResolver(config);
		},
		async resolveId(source, importer, options) {
			if (!options.custom?.[CALL_REACH_RESOLVE] || this.environment.mode !== 'dev') return null;
			if (!this.environment.depsOptimizer) return null;
			return (await resolve(this.environment, source, importer)) ?? null;
		},
	};
}
