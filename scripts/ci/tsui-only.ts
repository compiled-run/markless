// Finds what still uses the endings and packages Markless had before `.tsui`, from the tracked paths, package manifests, the lockfile and the yuku project graph's import and export facts.
import type { ProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';

const OLD_ENDING = '.tsrx';
const OLD_SCOPE = '@tsrx/';
const DEPENDENCY_FIELDS = [
	'dependencies',
	'devDependencies',
	'peerDependencies',
	'optionalDependencies',
] as const;

/** Other frameworks' own apps, measured beside Markless in the interaction benchmark. */
export const OTHER_FRAMEWORK_APPS: readonly string[] = [
	'demos/interaction-benchmark/apps/octane/',
	'demos/interaction-benchmark/apps/ripple/',
];

export type Manifest = {
	readonly file: string;
	readonly fields: Partial<Record<(typeof DEPENDENCY_FIELDS)[number], Record<string, string>>>;
};

export type OldName = { readonly file: string; readonly detail: string };

const isOurs = (file: string) => !OTHER_FRAMEWORK_APPS.some((app) => file.startsWith(app));
const isOldSpecifier = (specifier: string) =>
	specifier.startsWith(OLD_SCOPE) || specifier.split(/[?#]/, 1)[0]!.endsWith(OLD_ENDING);

export function findOldNames(input: {
	readonly tracked: Iterable<string>;
	readonly manifests: readonly Manifest[];
	/** The package ids the root lockfile installs, such as `yuku@0.30.2`. */
	readonly installed: readonly string[];
	readonly graph: ProjectGraph;
}): OldName[] {
	const files = [...input.tracked]
		.filter((file) => file.endsWith(OLD_ENDING))
		.map((file) => ({ file, detail: `ends in ${OLD_ENDING}` }));
	const dependencies = input.manifests.flatMap(({ file, fields }) =>
		DEPENDENCY_FIELDS.flatMap((field) =>
			Object.entries(fields[field] ?? {})
				.filter(
					([name, range]) =>
						name.startsWith(OLD_SCOPE) || range.startsWith(`npm:${OLD_SCOPE}`),
				)
				.map(([name, range]) => ({ file, detail: `${field} lists ${name} (${range})` })),
		),
	);
	const installed = input.installed
		.filter((id) => id.startsWith(OLD_SCOPE))
		.map((id) => ({ file: 'pnpm-lock.yaml', detail: `installs ${id}` }));
	const imports = [...input.graph.analyzer.files].flatMap(([file, module]) =>
		[...new Set([...module.imports, ...module.exports].map(({ specifier }) => specifier))]
			.filter((specifier) => typeof specifier === 'string' && isOldSpecifier(specifier))
			.map((specifier) => ({ file, detail: `imports '${specifier}'` })),
	);
	return [...files, ...dependencies, ...installed, ...imports].filter(({ file }) => isOurs(file));
}

const YUKU = 'yuku';
const isYukuSpecifier = (specifier: string) =>
	specifier === YUKU || specifier.startsWith(`${YUKU}/`);

/** Every manifest that lists yuku and every module that imports it: two installed copies do not share the TSUI node types, so all of it comes through @markless/yuku. */
export function findYukuUses(input: {
	readonly manifests: readonly Manifest[];
	readonly graph: ProjectGraph;
}): OldName[] {
	const dependencies = input.manifests.flatMap(({ file, fields }) =>
		DEPENDENCY_FIELDS.flatMap((field) =>
			Object.entries(fields[field] ?? {})
				.filter(([name, range]) => name === YUKU || /^npm:yuku(@|$)/.test(range))
				.map(([name, range]) => ({ file, detail: `${field} lists ${name} (${range})` })),
		),
	);
	const imports = [...input.graph.analyzer.files].flatMap(([file, module]) =>
		[...new Set([...module.imports, ...module.exports].map(({ specifier }) => specifier))]
			.filter((specifier) => typeof specifier === 'string' && isYukuSpecifier(specifier))
			.map((specifier) => ({ file, detail: `imports '${specifier}'` })),
	);
	return [...dependencies, ...imports];
}
