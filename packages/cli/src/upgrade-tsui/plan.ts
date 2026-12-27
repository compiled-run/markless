import { basename, dirname, join } from 'pathe';
import { lt } from 'semver';
import { findCodeReferences, isCodeFile, isMdxFile, type MentionKind } from './code-references.ts';
import { configRewrite, withGitAttributes } from './config-files.ts';
import {
	applyEdits,
	NEW_ENDING,
	OLD_ENDING,
	oldNames,
	REMOVED_PACKAGE,
	REMOVED_PLUGIN,
	withNewEnding,
} from './endings.ts';
import { loadTools, oldestInstalled, type Tools } from './installed-parser.ts';
import { isRecord, readJson } from './json.ts';
import type { ProjectFiles } from './project-files.ts';
import { createResolver } from './resolver.ts';

export type LeftKind = MentionKind | 'file' | 'prose' | 'unread' | 'missing-compiler';
export type LeftLine = { readonly line: number; readonly text: string };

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
	readonly left: ReadonlyMap<LeftKind, ReadonlyMap<string, readonly LeftLine[]>>;
	readonly problems: readonly string[];
	/** The formatter covers the pages from now on, so they may need one run of it. */
	readonly formatsPages: boolean;
};

/** The first Markless that reads .tsui files. */
export const FIRST_VERSION = '0.27.0';
const FORMATTER = '@markless/oxc';
const DECLARATION = '.d.ts';
const PROSE_FILE = /(?:\.(?:mdx?|markdown|rst|txt)|(?:^|\/)(?:CHANGELOG|LICENSE|NOTICE|README))$/;

/** The parser and MDX reader the project's own packages bring, wherever in the project they are installed. */
export function toolsOf(root: string, { paths, texts }: ProjectFiles): Promise<Tools> {
	const needsMdx = [...texts].some(([path, text]) => isMdxFile(path) && text.includes('tsrx'));
	return loadTools(packageFolders(root, paths), needsMdx);
}

/** The installed Markless when it is too old to read .tsui files. */
export function tooOldMarkless(root: string, { paths }: ProjectFiles): string | null {
	const version = oldestInstalled('@markless/core', packageFolders(root, paths));
	return version && lt(version, FIRST_VERSION) ? version : null;
}

function packageFolders(root: string, paths: ReadonlySet<string>): string[] {
	const packages = [...paths].filter((path) => basename(path) === 'package.json');
	const folders = new Set(['.', ...packages.map((path) => dirname(path))]);
	return [...folders].map((folder) => join(root, folder));
}

export function planUpgrade(
	{ paths, texts, problems: readProblems }: Omit<ProjectFiles, 'git'>,
	tools: Tools,
): Plan {
	const problems = [...readProblems];
	const moves = planMoves(paths, problems);
	const resolve = createResolver(texts, paths);
	const changes: Change[] = [];
	const left = new Map<LeftKind, Map<string, readonly LeftLine[]>>();
	const leave = (kind: LeftKind, path: string, after: string, lines: readonly number[]) => {
		if (!lines.length) return;
		let files = left.get(kind);
		if (!files) left.set(kind, (files = new Map()));
		const texts = after.split('\n');
		files.set(
			moves.get(path) ?? path,
			[...new Set(lines)].map((line) => ({ line, text: texts[line - 1]!.trim() })),
		);
	};
	const leaveNames = (path: string, after: string) =>
		leave(
			PROSE_FILE.test(path) ? 'prose' : 'file',
			path,
			after,
			linesOf(after, oldNames(after)),
		);

	let hasFormatter = false;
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
					after,
					linesOf(
						before,
						mentions.map((mention) => mention.offset),
					),
				);
			}
			if (found.broken && oldNames(after).length) leave('unread', path, after, [1]);
			if (!isCodeFile(path)) leaveNames(path, after);
			continue;
		}
		const result = configRewrite(path)?.(before, path, resolve) ?? { text: before };
		if ('problem' in result) {
			problems.push(`${path} ${result.problem}.`);
			continue;
		}
		if (result.text !== before) changes.push({ path, before, after: result.text });
		leaveNames(path, result.text);
		if (
			basename(path) === 'package.json' &&
			[REMOVED_PACKAGE, REMOVED_PLUGIN].some((name) => before.includes(`"${name}"`)) &&
			!dependsOn(result.text, '@markless/compiler')
		)
			leave('missing-compiler', path, result.text, [1]);
		if (basename(path) === 'package.json' && dependsOn(result.text, FORMATTER))
			hasFormatter = true;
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
	const formatsPages =
		(hasFormatter && moves.size > 0) ||
		[...code.values()].some((result) => result.formatsPages);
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

function dependsOn(manifest: string, name: string): boolean {
	const value = readJson(manifest);
	if (!isRecord(value)) return false;
	return ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].some(
		(list) => {
			const packages = value[list];
			return isRecord(packages) && name in packages;
		},
	);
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
