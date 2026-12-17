import type { Plugin, ResolvedConfig } from 'vite';
import { COORDINATORS_ID, type CoordinatorsState } from './coordinators.ts';
import { cloudflareCoordinatorTarget } from './nitro-cloudflare.ts';

/** The coordinator that holds every page's changes connection on a host whose instances share no memory. */
export const CHANGES_COORDINATOR = 'changes';
const CHANGES_RELAY_ID = 'virtual:markless-router/changes-relay';
const RESOLVED_CHANGES_RELAY_ID = `\0${CHANGES_RELAY_ID}`;

type DemandMaps = Iterable<{ readonly payloadRecords?: ReadonlyArray<{ readonly kind: string }> } | undefined>;

// Some compiled module of this build shows a loaded value, the compiler's async-boundary record.
function showsLoadedValues(config: ResolvedConfig): boolean {
	const markless = config.plugins.find((plugin) => plugin.name === 'vite-plugin-markless') as
		| { api?: { runtimeDemandMaps?: () => DemandMaps } }
		| undefined;
	for (const map of markless?.api?.runtimeDemandMaps?.() ?? [])
		if (map?.payloadRecords?.some((record) => record.kind === 'async-boundary')) return true;
	return false;
}

/**
 * A Worker build of an app whose pages show loaded values gets the changes coordinator, so a write in any Worker
 * instance reaches every open page; an app with none, or a one-process server, gets nothing.
 */
export function cloudflareChangesPlugin(state: CoordinatorsState): Plugin {
	let config: ResolvedConfig;
	return {
		name: 'markless-router:cloudflare-changes',
		apply: 'build',
		configResolved(resolved) {
			config = resolved;
		},
		buildStart() {
			const nitro = state.nitro;
			if (this.environment.name !== 'nitro' || !nitro || nitro.options.dev) return;
			if (!cloudflareCoordinatorTarget.runsHere(config) || !showsLoadedValues(config)) return;
			if (!state.contributions.some((entry) => entry.name === CHANGES_COORDINATOR))
				state.contributions.push({
					name: CHANGES_COORDINATOR,
					module: '@markless/router/vite/runtime/changes-coordinator',
				});
			if (!nitro.options.plugins.includes(CHANGES_RELAY_ID)) nitro.options.plugins.push(CHANGES_RELAY_ID);
		},
		resolveId(source) {
			if (source === CHANGES_RELAY_ID) return RESOLVED_CHANGES_RELAY_ID;
		},
		load(id) {
			if (id !== RESOLVED_CHANGES_RELAY_ID) return;
			return [
				`import { coordinator } from ${JSON.stringify(COORDINATORS_ID)};`,
				`import { changesOnCoordinator } from '@markless/router/vite/runtime/cloudflare-changes';`,
				`export default function marklessChangesRelay() {`,
				`\tchangesOnCoordinator(() => coordinator(${JSON.stringify(CHANGES_COORDINATOR)}));`,
				`}`,
				'',
			].join('\n');
		},
	};
}
