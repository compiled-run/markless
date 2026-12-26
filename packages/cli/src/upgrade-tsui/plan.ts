import { basename, dirname, join } from 'pathe';
import { findCodeReferences, isCodeFile, isMdxFile, type MentionKind } from './code-references.ts';
import { configRewrite, withGitAttributes } from './config-files.ts';
import { applyEdits, NEW_ENDING, OLD_ENDING, REMOVED_PACKAGE, withNewEnding } from './endings.ts';
import { loadTools, type Tools } from './installed-parser.ts';
import { isRecord, readJson } from './json.ts';
import type { ProjectFiles } from './project-files.ts';
import { createResolver } from './resolver.ts';

export type LeftKind = MentionKind | 'prose' | 'unread' | 'missing-compiler';

export type Change = {
	/** Where the file is before the run. */
	readonly path: string;
	readonly before: string | undefined;
	readonly after: string;
	/** The changed places in code; undefined for a config file. */
	readonly places?: number;
};

export type Plan = {
	readonly moves: ReadonlyMap<string, string>;
	readonly changes: readonly Change[];
	/** What the run leaves alone, by the file's new path and its lines after the run. */
	readonly left: ReadonlyMap<LeftKind, ReadonlyMap<string, readonly number[]>>;
	readonly problems: readonly string[];
	/** The formatter covers the pages from now on, so they may need one run of it. */
	readonly formatsPages: boolean;
};

const DECLARATION = '.d.ts';

/** The parser and MDX reader the project's own packages bring, wherever in the project they are installed. */
export function toolsOf(root: string, { paths, texts }: ProjectFiles): Promise<Tools> {
	const packages = [...paths].filter((path) => basename(path) === 'package.json');
	const folders = new Set(['.', ...packages.map((path) => dirname(path))]);
	const needsMdx = [...texts].some(([path, text]) => isMdxFile(path) && text.includes('tsrx'));
	return loadTools(
		[...folders].map((folder) => join(root, folder)),
		needsMdx,
	);
}

export function planUpgrade(
	{ paths, texts, problems: readProblems }: Omit<ProjectFiles, 'git'>,
	tools: Tools,
): Plan {
	const problems = [...readProblems];
	const moves = planMoves(paths, problems);
	const resolve = createResolver(texts, paths);
	const changes: Change[] = [];
	const left = new Map<LeftKind, Map<string, number[]>>();
	const leave = (kind: LeftKind, path: string, lines: readonly number[]) => {
		if (!lines.length) return;
		let files = left.get(kind);
		if (!files) left.set(kind, (files = new Map()));
		const shown = moves.get(path) ?? path;
		files.set(
			shown,
			[...new Set([...(files.get(shown) ?? []), ...lines])].toSorted((a, b) => a - b),
		);
	};

	const code = findCodeReferences({ files: texts, resolve, moves, tools });
	for (const [path, before] of texts) {
		const found = code.get(path);
		if (found) {
			const after = applyEdits(before, found.edits);
			if (after !== before) changes.push({ path, before, after, places: found.edits.length });
			for (const kind of new Set(found.mentions.map((mention) => mention.kind))) {
				const mentions = found.mentions.filter((mention) => mention.kind === kind);
				leave(
					kind,
					path,
					linesOf(
						before,
						mentions.map((mention) => mention.offset),
					),
				);
			}
			if (found.broken && namedOffsets(after).length) leave('unread', path, [1]);
			if (!isCodeFile(path)) leave('prose', path, linesOf(after, namedOffsets(after)));
			continue;
		}
		const result = configRewrite(path)?.(before, path, resolve) ?? { text: before };
		if ('problem' in result) {
			problems.push(`${path} ${result.problem}.`);
			continue;
		}
		if (result.text !== before) changes.push({ path, before, after: result.text });
		leave('prose', path, linesOf(result.text, namedOffsets(result.text)));
		if (
			basename(path) === 'package.json' &&
			before.includes(REMOVED_PACKAGE) &&
			!hasCompiler(result.text)
		)
			leave('missing-compiler', path, [1]);
	}

	const hasPages = moves.size > 0 || [...paths].some((path) => path.endsWith(NEW_ENDING));
	if (hasPages) {
		const path = '.gitattributes';
		const known = changes.findIndex((change) => change.path === path);
		const before = texts.get(path);
		const after = withGitAttributes(changes[known]?.after ?? before);
		if (known !== -1) changes.splice(known, 1);
		if (after !== before) changes.push({ path, before, after });
	}
	const formatsPages = [...code.values()].some((result) => result.formatsPages);
	return { moves, changes, left, problems, formatsPages };
}

function planMoves(paths: ReadonlySet<string>, problems: string[]): Map<string, string> {
	const moves = new Map<string, string>();
	const folded = new Map([...paths].map((path) => [path.toLowerCase(), path]));
	const move = (from: string, to: string) => {
		const taken = folded.get(to.toLowerCase());
		if (taken) problems.push(`${from} cannot become ${to}: ${taken} is already there.`);
		moves.set(from, to);
	};
	for (const path of paths) {
		if (!path.endsWith(OLD_ENDING) || basename(path) === OLD_ENDING) continue;
		move(path, withNewEnding(path));
		// TypeScript finds the types of `a.tsrx` in `a.tsrx.d.ts`, so they move together.
		if (paths.has(path + DECLARATION))
			move(path + DECLARATION, withNewEnding(path) + DECLARATION);
	}
	return moves;
}

function hasCompiler(manifest: string): boolean {
	const value = readJson(manifest);
	if (!isRecord(value)) return false;
	return ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].some(
		(list) => {
			const packages = value[list];
			return isRecord(packages) && '@markless/compiler' in packages;
		},
	);
}

function namedOffsets(text: string): number[] {
	return text.includes('tsrx')
		? Array.from(text.matchAll(/\.tsrx(?![\w-])|@tsrx\/|"tsrx"/g), (match) => match.index)
		: [];
}

function linesOf(text: string, offsets: readonly number[]): number[] {
	const lines: number[] = [];
	let line = 1;
	let position = 0;
	for (const offset of offsets.toSorted((left, right) => left - right)) {
		for (
			let next = text.indexOf('\n', position);
			next !== -1 && next < offset;
			next = text.indexOf('\n', position)
		) {
			line += 1;
			position = next + 1;
		}
		lines.push(line);
	}
	return lines;
}
