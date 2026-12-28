import { realpathSync } from 'node:fs';
import { resolve } from 'pathe';
import type { ProgramRuntime } from '../index.ts';
import { applyPlan, hasStoppedRun, undoStoppedRun } from './apply.ts';
import {
	FIRST_VERSION,
	planUpgrade,
	tooOldMarkless,
	toolsOf,
	type LeftKind,
	type LeftLine,
	type Plan,
} from './plan.ts';
import { readGitState, readProject } from './project-files.ts';

export const UPGRADE_USAGE =
	'Usage: create-markless upgrade tsui [folder] [--dry] [--allow-dirty] [--skip <folder>]';

/** What can stop working after the run, most urgent first. */
const NEEDS_A_HAND = {
	unread: 'Files that do not parse, so some of their imports may be missing here',
	missing: 'Paths to a .tsrx file that is not in the project',
	computed: 'Paths put together at run time',
	'missing-compiler':
		'Packages that need @markless/compiler as a dependency now, for type checking',
	'file-string': 'Strings that match the name of a renamed file',
	string: 'Other strings in code',
	file: 'Scripts, styles, workflows and settings',
} satisfies Partial<Record<LeftKind, string>>;
const ONLY_WORDS = {
	text: 'Text on a page',
	prose: 'Documents',
	comment: 'Comments',
} satisfies Partial<Record<LeftKind, string>>;

const SHOWN_LINES = 20;
const SHOWN_WIDTH = 120;

type UpgradeOptions = {
	readonly folder: string;
	readonly dry: boolean;
	readonly allowDirty: boolean;
	/** Folders whose files stay as they are, such as an app of another framework. */
	readonly skip: readonly string[];
};

function parseUpgradeArgs(args: readonly string[]): UpgradeOptions {
	const [name, ...rest] = args;
	if (name !== 'tsui') throw new Error(UPGRADE_USAGE);
	let folder: string | undefined;
	const skip: string[] = [];
	for (let index = 0; index < rest.length; index += 1) {
		const arg = rest[index]!;
		if (arg === '--dry' || arg === '--allow-dirty') continue;
		if (arg === '--skip') {
			const skipped = rest[(index += 1)];
			if (!skipped || skipped.startsWith('-'))
				throw new Error(`Missing value for --skip.\n${UPGRADE_USAGE}`);
			skip.push(skipped);
			continue;
		}
		if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}\n${UPGRADE_USAGE}`);
		if (folder !== undefined) throw new Error(`Unexpected argument: ${arg}\n${UPGRADE_USAGE}`);
		folder = arg;
	}
	return {
		folder: folder ?? '.',
		dry: rest.includes('--dry'),
		allowDirty: rest.includes('--allow-dirty'),
		skip,
	};
}

/** Renames a project's .tsrx files to .tsui, with everything that names them. */
export async function runUpgradeCommand(
	args: readonly string[],
	runtime: ProgramRuntime,
): Promise<void> {
	const options = parseUpgradeArgs(args);
	const print = (text: string) => runtime.stdout?.write(`${text}\n`);
	const root = realpathSync(resolve(runtime.cwd(), options.folder));
	const git = readGitState(root);
	if (hasStoppedRun(root, git)) {
		if (options.dry)
			throw new Error(
				'An earlier run was stopped halfway. Run this again without --dry to put your files back first.',
			);
		print(
			undoStoppedRun(root, git) === 'undone'
				? 'An earlier run was stopped halfway. Your files are back as they were before it.'
				: 'An earlier run was stopped after its last change. Everything it had to do is done.',
		);
	}
	const project = readProject(root, options.skip);
	if (project.git?.changes.length && !options.allowDirty && !options.dry)
		throw new Error(
			`This repository has ${count(project.git.changes.length, 'uncommitted change')}. Commit them first, so you can see and undo what this command does, or add --allow-dirty.`,
		);
	const plan = planUpgrade(project, await toolsOf(root, project));
	if (plan.problems.length)
		throw new Error(
			`Nothing was changed. Fix this first:\n${plan.problems.map((problem) => `  ${problem}`).join('\n')}`,
		);
	if (plan.moves.size === 0 && plan.changes.length === 0) {
		print('Nothing to change: this project has no .tsrx files.');
	} else {
		if (options.dry) print(planDetails(plan));
		else withoutInterruption(() => applyPlan(root, project.git, plan));
		print(summary(plan, options.dry));
	}
	const left = leftText(plan);
	if (left) print(`\n${left}`);
	if (!options.dry && project.git && plan.moves.size)
		print(
			"\nThe renames are staged. Commit them first and the other changes after, and git keeps each file's history.",
		);
	const old = plan.moves.size ? tooOldMarkless(root, project) : null;
	if (old)
		print(
			`\nUpdate Markless first: ${old} is installed, and .tsui files need ${FIRST_VERSION} or newer. Set @markless/core, and every package with the same version, to a newer one and install again.`,
		);
	else if (
		!options.dry &&
		plan.changes.some(({ path }) =>
			/(?:^|\/)(?:package\.json|pnpm-workspace\.yaml)$/.test(path),
		)
	)
		print('\nNext: install your packages again, since package.json changed.');
	if (plan.formatsPages)
		print(
			`\nThe formatter ${options.dry ? 'will read' : 'reads'} your .tsui files from now on. Run it once, with vp fmt or your own format script, or your check may report them.`,
		);
}

/** Ctrl-C waits for the writing, which takes seconds, so it cannot leave half of it. */
function withoutInterruption(write: () => void): void {
	const ignore = () => {};
	const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;
	for (const signal of signals) process.on(signal, ignore);
	try {
		write();
	} finally {
		for (const signal of signals) process.off(signal, ignore);
	}
}

const count = (amount: number, noun: string) =>
	`${amount.toLocaleString('en-US')} ${noun}${amount === 1 ? '' : 's'}`;

function summary(plan: Plan, dry: boolean): string {
	const code = plan.changes.filter((change) => change.places !== undefined);
	const places = code.reduce((total, change) => total + (change.places ?? 0), 0);
	const config = plan.changes.length - code.length;
	return [
		dry ? 'This is the plan. Nothing was changed.' : 'Done.',
		`  ${count(plan.moves.size, 'file')} renamed`,
		`  ${count(places, 'path')} fixed in ${count(code.length, 'code file')}`,
		`  ${count(config, 'config file')} changed`,
	].join('\n');
}

function planDetails(plan: Plan): string {
	const lines = ['Rename'];
	for (const [from, to] of plan.moves) lines.push(`  ${from} -> ${to}`);
	lines.push('', 'Change');
	for (const { path, before, after } of plan.changes) {
		lines.push(`  ${path}`);
		lines.push(...changedLines(before ?? '', after).map((line) => `    ${line}`));
	}
	return `${lines.join('\n')}\n`;
}

/** The lines only one side has: exact for one-line edits, and enough to read a removed block. */
function changedLines(before: string, after: string): string[] {
	const [old, next] = [before.split('\n'), after.split('\n')];
	if (old.length === next.length)
		return old.flatMap((line, index) =>
			line === next[index]
				? []
				: [`${index + 1} - ${line.trim()}`, `${index + 1} + ${next[index]!.trim()}`],
		);
	const [kept, added] = [new Set(next), new Set(old)];
	return [
		...old.flatMap((line, index) => (kept.has(line) ? [] : [`${index + 1} - ${line.trim()}`])),
		...next.flatMap((line, index) =>
			added.has(line) ? [] : [`${index + 1} + ${line.trim()}`],
		),
	];
}

function leftText(plan: Plan): string {
	const hands = leftParts(plan, NEEDS_A_HAND, (path, lines) => [
		...lines
			.slice(0, SHOWN_LINES)
			.map(({ line, text }) => `  ${path}:${line}  ${shortened(text)}`),
		...moreLines(lines).map((more) => `  ${path}: and ${more}`),
	]);
	const words = leftParts(plan, ONLY_WORDS, (path, lines) => {
		const shown = lines.slice(0, SHOWN_LINES).map(({ line }) => line);
		return [[`  ${path}:${shown.join(', ')}`, ...moreLines(lines)].join(' and ')];
	});
	return [
		...(hands.length
			? [
					'These still name .tsrx, @tsrx or a package that is gone, and need your hand. A script that',
					'writes or looks for .tsrx files can fail without an error: one that removes unused CSS',
					'finds no pages, and takes out styles your pages use.\n',
					hands.join('\n\n'),
				]
			: []),
		...(words.length
			? [`${hands.length ? '\n' : ''}Only words, which nothing runs:\n`, words.join('\n\n')]
			: []),
	].join('\n');
}

function leftParts(
	plan: Plan,
	titles: Partial<Record<LeftKind, string>>,
	print: (path: string, lines: readonly LeftLine[]) => string[],
): string[] {
	return Object.entries(titles).flatMap(([kind, title]) => {
		const files = [...plan.left].find(([left]) => left === kind)?.[1];
		return files
			? [
					`${title} (${count(files.size, 'file')})\n${[...files].flatMap(([path, lines]) => print(path, lines)).join('\n')}`,
				]
			: [];
	});
}

const moreLines = (lines: readonly LeftLine[]): string[] =>
	lines.length > SHOWN_LINES ? [count(lines.length - SHOWN_LINES, 'more line')] : [];

const shortened = (text: string) =>
	text.length > SHOWN_WIDTH ? `${text.slice(0, SHOWN_WIDTH)}…` : text;
