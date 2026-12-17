import type { Plugin, ResolvedConfig } from 'vite';

/** Request code imports `coordinator(name, key?)` from here; the build writes it for the deploy target. */
export const COORDINATORS_ID = 'virtual:markless-router/coordinators';
const RESOLVED_COORDINATORS_ID = `\0${COORDINATORS_ID}`;

/** A feature's coordinator: its name, and the module whose default export is its `CoordinatorClass`. */
export interface CoordinatorContribution {
	readonly name: string;
	readonly module: string;
}

/** How a deploy target runs coordinators, when it does not run the server as one process. */
export interface CoordinatorTarget {
	readonly name: string;
	runsHere(config: ResolvedConfig): boolean;
	/** The source of COORDINATORS_ID for this target. */
	requestSource(contributions: readonly CoordinatorContribution[]): string;
	/** What the server entry exports for the coordinators, read through COORDINATOR_OBJECTS_ID. */
	entrySource?(contributions: readonly CoordinatorContribution[]): string;
}

/** The server entry's exports for the coordinators, on a target whose entry exports them. */
export const COORDINATOR_OBJECTS_ID = 'virtual:markless-router/coordinator-objects';
const RESOLVED_COORDINATOR_OBJECTS_ID = `\0${COORDINATOR_OBJECTS_ID}`;

/** The plugin API features use to add their coordinator while the build learns the app needs it. */
export interface CoordinatorsApi {
	add(contribution: CoordinatorContribution): void;
}

const COORDINATOR_NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export function coordinatorsSource(
	contributions: readonly CoordinatorContribution[],
	runtime: string,
	reach: (contribution: CoordinatorContribution, index: number) => string,
	imports: (contribution: CoordinatorContribution, index: number) => string = () => '',
): string {
	return [
		runtime,
		...contributions.map(imports),
		`const coordinators = {${contributions.map((contribution, index) => `\n\t${JSON.stringify(contribution.name)}: (key) => ${reach(contribution, index)},`).join('')}\n};`,
		`export function coordinator(name, key = 'app') {`,
		`\tconst reach = Object.hasOwn(coordinators, name) ? coordinators[name] : undefined;`,
		`\tif (!reach) throw new Error(\`No coordinator named "\${name}" is built into this app.\`);`,
		`\treturn reach(key);`,
		`}`,
		'',
	].join('\n');
}

// A Node, Bun or Deno server is one process, so each coordinator lives in its memory.
const processTarget = {
	name: 'process',
	runsHere: () => true,
	requestSource: (contributions: readonly CoordinatorContribution[]) =>
		coordinatorsSource(
			contributions,
			`import { processCoordinator } from '@markless/router/vite/runtime/process-coordinators';`,
			(contribution, index) =>
				`processCoordinator(${JSON.stringify(contribution.name)}, key, Coordinator${index})`,
			(contribution, index) =>
				`import Coordinator${index} from ${JSON.stringify(contribution.module)};`,
		),
} satisfies CoordinatorTarget;

/** A Nitro plugin that makes each coordinator when a one-process server starts, so its alarm is armed with no request. */
export const COORDINATORS_START_ID = 'virtual:markless-router/coordinators-start';
const RESOLVED_COORDINATORS_START_ID = `\0${COORDINATORS_START_ID}`;

// Presets whose server is one long-lived process; a cluster or a per-request host would hold one coordinator per process.
const ONE_PROCESS_PRESETS = new Set([
	'node',
	'node-server',
	'node-middleware',
	'bun',
	'deno-server',
	'nitro-dev',
]);

interface CoordinatorsNitro {
	readonly options: { readonly preset?: string; readonly dev?: boolean; plugins: string[] };
}

/** What the Vite plugin and the Nitro module share: the contributions, and the Nitro instance once it is set up. */
export interface CoordinatorsState {
	readonly contributions: CoordinatorContribution[];
	nitro?: CoordinatorsNitro;
}

export const coordinatorsState = (): CoordinatorsState => ({ contributions: [] });

export function coordinatorsNitroModule(state: CoordinatorsState) {
	return {
		name: 'markless-router:coordinators',
		setup(nitro: CoordinatorsNitro) {
			state.nitro = nitro;
		},
	};
}

export function coordinatorsPlugin(
	state: CoordinatorsState,
	targets: readonly CoordinatorTarget[],
): Plugin<CoordinatorsApi> {
	const contributions = state.contributions;
	let target: CoordinatorTarget = processTarget;
	// Nitro reads its plugin list when it bundles the server, after every server environment it builds first.
	const startWithServer = (fail: (message: string) => never) => {
		const nitro = state.nitro;
		if (target !== processTarget || contributions.length === 0 || !nitro) return;
		const preset = nitro.options.dev ? 'nitro-dev' : (nitro.options.preset ?? 'node-server');
		if (!ONE_PROCESS_PRESETS.has(preset))
			fail(
				`Markless Router: this app needs one ${contributions.map((entry) => `"${entry.name}"`).join(', ')} coordinator for all its requests, and the ${preset} target has no single place to keep it. Build for a long-lived server (node-server, bun, deno-server) or cloudflare-module.`,
			);
		if (!nitro.options.plugins.includes(COORDINATORS_START_ID))
			nitro.options.plugins.push(COORDINATORS_START_ID);
	};
	return {
		name: 'markless-router:coordinators',
		api: {
			add(contribution) {
				if (!COORDINATOR_NAME.test(contribution.name))
					throw new Error(
						`A coordinator name is lowercase letters and digits joined by dashes; got "${contribution.name}".`,
					);
				const known = contributions.find((entry) => entry.name === contribution.name);
				if (known && known.module !== contribution.module)
					throw new Error(
						`Two modules contribute the coordinator "${contribution.name}": ${known.module} and ${contribution.module}.`,
					);
				if (!known) contributions.push(contribution);
			},
		},
		configResolved(config) {
			target = targets.find((candidate) => candidate.runsHere(config)) ?? processTarget;
		},
		configureServer() {
			startWithServer((message) => {
				throw new Error(message);
			});
		},
		buildStart() {
			if (this.environment.name === 'nitro')
				startWithServer((message) => this.error(message));
		},
		resolveId(source) {
			if (source === COORDINATORS_ID) return RESOLVED_COORDINATORS_ID;
			if (source === COORDINATOR_OBJECTS_ID) return RESOLVED_COORDINATOR_OBJECTS_ID;
			if (source === COORDINATORS_START_ID) return RESOLVED_COORDINATORS_START_ID;
		},
		load(id) {
			if (id === RESOLVED_COORDINATORS_START_ID)
				return [
					`import { coordinator } from ${JSON.stringify(COORDINATORS_ID)};`,
					`import { stopProcessCoordinators } from '@markless/router/vite/runtime/process-coordinators';`,
					`export default function startCoordinators(nitroApp) {`,
					...contributions.map(
						(entry) => `\tcoordinator(${JSON.stringify(entry.name)});`,
					),
					`\tnitroApp.hooks.hook('close', stopProcessCoordinators);`,
					`}`,
					'',
				].join('\n');
			if (id === RESOLVED_COORDINATOR_OBJECTS_ID)
				return target.entrySource?.(contributions) || 'export {};\n';
			if (id !== RESOLVED_COORDINATORS_ID) return;
			if (this.environment.config.consumer !== 'server')
				this.error(
					`${COORDINATORS_ID} is server code: a coordinator is reached from a page's server half, an api route or a task.`,
				);
			return target.requestSource(contributions);
		},
	};
}
