import { analyzeModule, clientDeadBranches } from '@markless/compiler';
import { RolldownMagicString } from 'rolldown';
import type { Plugin } from 'vite';
import { isAppModule } from '../build/byte-attribution.ts';

/**
 * With source maps on, a browser build's map shows each app file as the browser runs it: the branches the build drops,
 * such as an `import.meta.env.SSR` server half, are blanked, so their source is not published beside the chunk.
 */
export function browserSourceMaps(): Plugin {
	return {
		name: 'markless:browser-source-maps',
		apply: 'build',
		enforce: 'pre',
		applyToEnvironment(environment) {
			return environment.config.consumer === 'client' && !!environment.config.build.sourcemap;
		},
		transform: {
			// First in the chain: the map's sourcesContent comes from the first map a module's transforms return.
			order: 'pre',
			filter: { code: /\bimport\.meta\.env\b/ },
			handler(code, id) {
				if (!isAppModule(id, this.environment.config.root)) return null;
				const module = analyzeModule(code, { path: id.split('?', 1)[0] });
				if (module.diagnostics.some((diagnostic) => diagnostic.severity === 'error')) return null;
				const dead = clientDeadBranches(module.program as never);
				if (dead.length === 0) return null;
				const shown = code.split('');
				for (const { start = 0, end = 0 } of dead)
					for (let at = start; at < end; at++) if (shown[at] !== '\n') shown[at] = ' ';
				const map = new RolldownMagicString(code).generateMap({ hires: true, source: id });
				return { code, map: { ...JSON.parse(map.toString()), sourcesContent: [shown.join('')] } };
			},
		},
	};
}
