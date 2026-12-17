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

export function coordinatorsPlugin(
	contributions: CoordinatorContribution[],
	targets: readonly CoordinatorTarget[],
): Plugin<CoordinatorsApi> {
	let target: CoordinatorTarget = processTarget;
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
		resolveId(source) {
			if (source === COORDINATORS_ID) return RESOLVED_COORDINATORS_ID;
			if (source === COORDINATOR_OBJECTS_ID) return RESOLVED_COORDINATOR_OBJECTS_ID;
		},
		load(id) {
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
