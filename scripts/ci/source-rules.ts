// Counts what "No dependence on Node" and "Strict types" in .ruler/AGENTS.md forbid in package source, from the yuku project graph's imports, scopes and syntax trees.
import { builtinModules } from 'node:module';
import {
	BindingFlags,
	walk,
	type Node,
	type Reference,
	type SourceFile,
	type TSType,
	type TSTypeParameterInstantiation,
} from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import {
	CODE_EXTENSIONS,
	type ProjectGraph,
} from '../../packages/analyzer/test-support/project-graph.ts';

export const TYPE_RULES = ['any', 'asUnknownAs', 'openShape'] as const;
export type TypeRule = (typeof TYPE_RULES)[number];

/** One place that breaks a rule. */
export type Finding = {
	readonly file: string;
	readonly line: number;
	readonly rule: 'node' | TypeRule;
	/** The module specifier or global for `node`, the offending form otherwise. */
	readonly what: string;
};

/** What one file still has: the Node modules and globals it uses, and how many of each loose type. */
export type Remaining = { readonly node?: readonly string[] } & {
	readonly [rule in TypeRule]?: number;
};

/** The entries of the files that have any, by path. */
export type RemainingFiles = { readonly [path: string]: Remaining };

export type Problem = { readonly file: string; readonly line?: number; readonly message: string };

const NODE_GLOBALS: ReadonlySet<string> = new Set(['process', 'Buffer', '__dirname', '__filename']);
/** A Vite or Rolldown plugin's own `fs`: Node's under another name. */
const PLUGIN_FS = 'this.fs';
const BUILTINS: ReadonlySet<string> = new Set(builtinModules);
const SOURCE = /^packages\/(?:headless\/)?[^/]+\/src\//;
const TEST = /\.(?:test|spec|browser|sr|voiceover|nvda)\.[cm]?[jt]sx?$/;
/** `create-markless` writes a new app to disk, so the rule lets it use Node. */
const MAY_USE_NODE = 'packages/cli/src/';
/** The one file that may use the host's own features to make a build faster. */
export const HOST_FILE: string | null = 'packages/router/src/vite/compress-host.ts';
/** The one file that may read the disk: TypeScript starts the content mapper with `node`, and its protocol has no way to list a folder. */
export const MAPPER_FILE_ACCESS = {
	file: 'packages/compiler/src/content-mapper/host.ts',
	what: 'node:fs',
} as const;

const TYPE_RULE_TEXT: Readonly<Record<TypeRule, string>> = {
	any: 'any',
	asUnknownAs: 'as unknown as',
	openShape: '[key: string]: unknown or Record<string, unknown>',
};

/** Whether the rules cover a file: `packages/*\/src`, tests left out. */
export const isCovered = (path: string) =>
	SOURCE.test(path) && !TEST.test(path) && CODE_EXTENSIONS.some((end) => path.endsWith(end));

export const coveredFiles = (graph: ProjectGraph): string[] =>
	[...graph.analyzer.files.keys()].filter(isCovered).sort();

const isNodeModule = (specifier: string) =>
	specifier.startsWith('node:') || BUILTINS.has(specifier);

/** Whether a name is the host's global: declared nowhere in the file, or only by a `declare`. */
const isHostGlobal = (reference: Reference) =>
	reference.binding === null || reference.binding.has(BindingFlags.Ambient);

const isGlobalThis = (module: SourceFile, node: Node) => {
	const object = unwrap(node);
	return (
		is.Identifier(object) &&
		object.name === 'globalThis' &&
		module.referenceOf(object)?.binding === null
	);
};

/** Whether `name<args>` is the built-in `Record<string, unknown>`, the open index signature under another name. */
const isOpenRecord = (
	module: SourceFile,
	name: Node,
	args: TSTypeParameterInstantiation | null | undefined,
) =>
	is.Identifier(name) &&
	name.name === 'Record' &&
	!module.referenceOf(name)?.binding &&
	isStringType(args?.params[0]) &&
	is.TSUnknownKeyword(args?.params[1]);

const isUnknownAssertion = (node: Node) => {
	const inner = is.ParenthesizedExpression(node) ? node.expression : node;
	return (
		(is.TSAsExpression(inner) || is.TSTypeAssertion(inner)) &&
		is.TSUnknownKeyword(inner.typeAnnotation)
	);
};

const isStringType = (type: TSType | undefined) => is.TSStringKeyword(type);

/** Every place in one file that breaks a rule, in source order. */
function findInFile(module: SourceFile, file: string, mayUseNode: boolean): Finding[] {
	const found: { at: number; rule: Finding['rule']; what: string }[] = [];
	const node = (at: number, what: string) => {
		if (!mayUseNode) found.push({ at, rule: 'node', what });
	};
	const open = (at: number) =>
		found.push({ at, rule: 'openShape', what: TYPE_RULE_TEXT.openShape });
	for (const record of module.imports)
		if (!record.resolvedFile && isNodeModule(record.specifier))
			node(record.node.start, record.specifier);
	for (const record of module.exports)
		if (record.specifier !== null && !record.resolvedFile && isNodeModule(record.specifier))
			node(record.node.start, record.specifier);
	for (const reference of module.references)
		if (NODE_GLOBALS.has(reference.name) && isHostGlobal(reference))
			node(reference.node.start, reference.name);
	walk(module.program, {
		TSImportType(type) {
			if (isNodeModule(type.source.value)) node(type.start, type.source.value);
		},
		MemberExpression(member) {
			const name = is.Identifier(member.property)
				? member.computed
					? null
					: member.property.name
				: is.StringLiteral(member.property)
					? member.property.value
					: null;
			if (name !== null && NODE_GLOBALS.has(name) && isGlobalThis(module, member.object))
				node(member.start, name);
			if (name === 'fs' && is.ThisExpression(unwrap(member.object)))
				node(member.start, PLUGIN_FS);
		},
		VariableDeclarator(declarator) {
			if (!is.ObjectPattern(declarator.id) || !declarator.init) return;
			const fromThis = is.ThisExpression(unwrap(declarator.init));
			if (!fromThis && !isGlobalThis(module, declarator.init)) return;
			for (const property of declarator.id.properties) {
				if (!is.Property(property) || !is.Identifier(property.key) || property.computed)
					continue;
				const { name } = property.key;
				if (fromThis && name === 'fs') node(property.start, PLUGIN_FS);
				if (!fromThis && NODE_GLOBALS.has(name)) node(property.start, name);
			}
		},
		TSAnyKeyword(type) {
			found.push({ at: type.start, rule: 'any', what: TYPE_RULE_TEXT.any });
		},
		TSAsExpression(cast) {
			if (isUnknownAssertion(cast.expression))
				found.push({
					at: cast.start,
					rule: 'asUnknownAs',
					what: TYPE_RULE_TEXT.asUnknownAs,
				});
		},
		TSTypeAssertion(cast) {
			if (isUnknownAssertion(cast.expression))
				found.push({
					at: cast.start,
					rule: 'asUnknownAs',
					what: TYPE_RULE_TEXT.asUnknownAs,
				});
		},
		TSTypeReference(type) {
			if (isOpenRecord(module, type.typeName, type.typeArguments)) open(type.start);
		},
		TSInterfaceHeritage(parent) {
			if (isOpenRecord(module, parent.expression, parent.typeArguments)) open(parent.start);
		},
		TSIndexSignature(signature) {
			if (
				isStringType(signature.parameters[0]?.typeAnnotation?.typeAnnotation) &&
				is.TSUnknownKeyword(signature.typeAnnotation.typeAnnotation)
			)
				open(signature.start);
		},
	});
	return found
		.sort((a, b) => a.at - b.at)
		.map(({ at, rule, what }) => ({ file, line: module.locate(at).line, rule, what }));
}

export function findRuleBreaks(graph: ProjectGraph, hostFile: string | null): Finding[] {
	return coveredFiles(graph).flatMap((path) => {
		const module = graph.analyzer.files.get(path);
		const mayUseNode = path === hostFile || path.startsWith(MAY_USE_NODE);
		return module
			? findInFile(module, path, mayUseNode).filter(
					({ file, what }) =>
						file !== MAPPER_FILE_ACCESS.file || what !== MAPPER_FILE_ACCESS.what,
				)
			: [];
	});
}

/** What each file has, counted from its findings. */
export function remainingOf(findings: readonly Finding[]): RemainingFiles {
	const byFile = new Map<string, Finding[]>();
	for (const finding of findings) {
		const list = byFile.get(finding.file);
		if (list) list.push(finding);
		else byFile.set(finding.file, [finding]);
	}
	const files: { [path: string]: Remaining } = {};
	for (const path of [...byFile.keys()].sort()) {
		const list = byFile.get(path) ?? [];
		const node = [
			...new Set(list.filter(({ rule }) => rule === 'node').map(({ what }) => what)),
		].sort();
		const counts: { [rule in TypeRule]?: number } = {};
		for (const rule of TYPE_RULES) {
			const count = list.filter((finding) => finding.rule === rule).length;
			if (count) counts[rule] = count;
		}
		files[path] = { ...(node.length ? { node } : {}), ...counts };
	}
	return files;
}

const lost = (before: Remaining, now: Remaining, rule: TypeRule) =>
	Math.max(0, (before[rule] ?? 0) - (now[rule] ?? 0));

/**
 * What the change adds. `before` holds every changed file the base had, `{}` when it was clean, with a renamed file
 * under its new path. A file the base did not have may hold what the same change took out of other files, so splitting
 * a file is fine.
 */
export function checkAgainstBase(findings: readonly Finding[], before: RemainingFiles): Problem[] {
	const now = remainingOf(findings);
	const freedNode = new Set<string>();
	const freed = { any: 0, asUnknownAs: 0, openShape: 0 };
	for (const [file, had] of Object.entries(before)) {
		const has = now[file] ?? {};
		for (const what of had.node ?? []) if (!has.node?.includes(what)) freedNode.add(what);
		for (const rule of TYPE_RULES) freed[rule] += lost(had, has, rule);
	}
	const problems: Problem[] = [];
	for (const [file, has] of Object.entries(now)) {
		const had = before[file];
		for (const what of has.node ?? []) {
			if (had ? had.node?.includes(what) : freedNode.has(what)) continue;
			const first = findings.find((entry) => entry.file === file && entry.what === what);
			problems.push({
				file,
				line: first?.line,
				message: `now uses Node's '${what}'. Package source does not depend on Node (see "No dependence on Node" in .ruler/AGENTS.md).`,
			});
		}
		for (const rule of TYPE_RULES) {
			const count = has[rule] ?? 0;
			const moved = had ? 0 : Math.min(count, freed[rule]);
			freed[rule] -= moved;
			const allowed = had ? (had[rule] ?? 0) : moved;
			if (count <= allowed) continue;
			const lines = findings
				.filter((entry) => entry.file === file && entry.rule === rule)
				.map(({ line }) => line);
			problems.push({
				file,
				line: lines.at(-1),
				message: `has ${count} '${TYPE_RULE_TEXT[rule]}' (lines ${lines.join(', ')}), and ${had ? `had ${allowed} before` : `is a new file, which may have ${allowed}`}. Write the type that is true (see "Strict types" in .ruler/AGENTS.md).`,
			});
		}
	}
	return problems;
}
