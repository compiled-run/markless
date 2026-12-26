// Finds production package code that names a third-party library, from package manifests and the yuku project graph's import, export and literal facts.
import { matchesGlob } from 'node:path';
import { walk } from '@markless/yuku/yuku';
import type { ProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';

export type DeniedLibraries = {
	/** Package names, or a name ending in `*` for a scope or a family such as `@babylonjs/*` or `d3-*`. */
	readonly libraries: readonly string[];
};

export type FindingKind = 'dependency' | 'import' | 'name';

export type Finding = {
	readonly kind: FindingKind;
	/** The package.json for a dependency, the module otherwise. */
	readonly file: string;
	/** The dependency name, import specifier or string value. */
	readonly value: string;
	/** The denied entry it matches. */
	readonly library: string;
	readonly detail: string;
};

/** A finding kept on purpose, with the reason a reviewer accepted it. */
export type AllowedName = {
	readonly kind: FindingKind;
	readonly file: string;
	readonly value: string;
	readonly reason: string;
};

export type ProductionPackage = {
	readonly dir: string;
	readonly manifest: {
		readonly name?: string;
		readonly files?: readonly string[];
		readonly dependencies?: Record<string, string>;
		readonly peerDependencies?: Record<string, string>;
		readonly optionalDependencies?: Record<string, string>;
	};
};

const SHIPPED_DEPENDENCY_FIELDS = [
	'dependencies',
	'peerDependencies',
	'optionalDependencies',
] as const;
const TEST_FOLDERS = new Set([
	'test',
	'tests',
	'__tests__',
	'fixtures',
	'test-support',
	'__snapshots__',
]);
const isTestFile = (path: string) =>
	/\.(test|spec)\.[cm]?[jt]sx?$/.test(path) ||
	path.split('/').some((segment) => TEST_FOLDERS.has(segment));

/** The folders listed on the "Production package folders:" line of `.ruler/AGENTS.md`, the rule that names them. */
export function productionPackageDirs(agentRules: string): string[] {
	const line = agentRules
		.split('\n')
		.find((text) => text.startsWith('Production package folders:'));
	const dirs = [...(line ?? '').matchAll(/`([^`]+)`/g)].map((match) => match[1]);
	if (!dirs.length)
		throw new Error(
			'.ruler/AGENTS.md has no "Production package folders:" line naming folders in backticks',
		);
	return dirs;
}

const packageNameOf = (specifier: string) => {
	const parts = specifier.split('/');
	return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
};

/** The denied entry a package specifier names, such as `three/addons/x.js` naming `three`, or null. */
export function deniedLibraryOf(specifier: string, denied: DeniedLibraries): string | null {
	if (!specifier || /\s/.test(specifier)) return null;
	const name = packageNameOf(specifier);
	return (
		denied.libraries.find((entry) =>
			entry.endsWith('/*')
				? specifier.startsWith(entry.slice(0, -1))
				: entry.includes('*')
					? matchesGlob(name, entry)
					: name === entry,
		) ?? null
	);
}

/** Code the package ships: its `src/` and every published folder but `dist`, tests and fixtures left out. */
export function shippedModules(graph: ProjectGraph, pkg: ProductionPackage): string[] {
	const roots = new Set(
		['src', ...(pkg.manifest.files ?? [])].filter((entry) => entry !== 'dist'),
	);
	const prefixes = [...roots].map((root) => `${pkg.dir}/${root.replace(/\/$/, '')}`);
	return [...graph.analyzer.files.keys()]
		.filter(
			(path) =>
				prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`)) &&
				!isTestFile(path.slice(pkg.dir.length + 1)),
		)
		.sort();
}

type AstNode = { type: string; start: number; [key: string]: any };

const stringValues = (node: AstNode): string[] => {
	if (node.type === 'Literal' && typeof node.value === 'string') return [node.value];
	if (node.type === 'TemplateLiteral')
		return (node.quasis as AstNode[]).map((quasi) => quasi.value.cooked ?? quasi.value.raw);
	return [];
};

export function findLibraryReferences(
	graph: ProjectGraph,
	packages: readonly ProductionPackage[],
	denied: DeniedLibraries,
): Finding[] {
	const findings: Finding[] = [];
	for (const pkg of packages) {
		const manifest = `${pkg.dir}/package.json`;
		for (const field of SHIPPED_DEPENDENCY_FIELDS)
			for (const [name, range] of Object.entries(pkg.manifest[field] ?? {})) {
				const aliased = range.startsWith('npm:')
					? range.slice(4).replace(/(.)@.*$/, '$1')
					: null;
				const library =
					deniedLibraryOf(name, denied) ?? (aliased && deniedLibraryOf(aliased, denied));
				if (library)
					findings.push({
						kind: 'dependency',
						file: manifest,
						value: name,
						library,
						detail: `${field} lists ${name}${aliased ? ` (${range})` : ''}`,
					});
			}

		for (const path of shippedModules(graph, pkg)) {
			const module = graph.analyzer.files.get(path)!;
			const imported = new Set<string>();
			const records = [
				...module.imports.map((record) => ({
					specifier: record.specifier,
					how: `${record.kind} import`,
				})),
				...module.exports
					.filter((record) => record.specifier !== null)
					.map((record) => ({
						specifier: record.specifier!,
						how: `${record.kind} re-export`,
					})),
			];
			for (const { specifier, how } of records) {
				const library = deniedLibraryOf(specifier, denied);
				if (!library || imported.has(specifier)) continue;
				imported.add(specifier);
				findings.push({
					kind: 'import',
					file: path,
					value: specifier,
					library,
					detail: `${how} of '${specifier}'`,
				});
			}
			const named = new Set<string>();
			walk(module.program, {
				enter(node) {
					for (const value of stringValues(node as unknown as AstNode)) {
						const library = deniedLibraryOf(value, denied);
						if (!library || imported.has(value) || named.has(value)) continue;
						named.add(value);
						const { line } = module.locate((node as unknown as AstNode).start);
						findings.push({
							kind: 'name',
							file: path,
							value,
							library,
							detail: `line ${line} holds the string '${value}'`,
						});
					}
				},
			});
		}
	}
	return findings;
}

const sameEntry = (finding: Finding, entry: AllowedName) =>
	finding.kind === entry.kind && finding.file === entry.file && finding.value === entry.value;

/** Findings no allowlist entry covers, and allowlist entries that cover nothing or carry no reason. */
export function checkLibraryReferences(
	findings: readonly Finding[],
	allowed: readonly AllowedName[],
) {
	return {
		violations: findings.filter(
			(finding) => !allowed.some((entry) => sameEntry(finding, entry)),
		),
		stale: allowed.filter((entry) => !findings.some((finding) => sameEntry(finding, entry))),
		unexplained: allowed.filter((entry) => !entry.reason?.trim()),
	};
}
