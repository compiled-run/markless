import {
	closeSync,
	existsSync,
	fsyncSync,
	mkdirSync,
	openSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join } from 'pathe';
import { isRecord } from './json.ts';
import type { Plan } from './plan.ts';
import { runGit, type GitState } from './project-files.ts';

type Journal = {
	readonly root: string;
	readonly moves: ReadonlyArray<readonly [from: string, to: string]>;
	/** Each changed file's text before the run; null for a file the run adds. */
	readonly originals: ReadonlyArray<readonly [path: string, text: string | null]>;
};

const journalPath = (root: string, git: GitState | null) =>
	git ? join(git.directory, 'markless-upgrade.json') : join(root, '.markless-upgrade.json');

/**
 * Writes the plan. What every file held goes to disk first, so a run that is stopped in the
 * middle, even by a power cut, is taken back by `undoStoppedRun`.
 */
export function applyPlan(
	root: string,
	git: GitState | null,
	plan: Plan,
	onStep: (step: string) => void = () => {},
): void {
	const journal: Journal = {
		root,
		moves: [...plan.moves],
		originals: plan.changes.map(({ path, before }) => [path, before ?? null]),
	};
	const path = journalPath(root, git);
	writeDurably(path, JSON.stringify(journal));
	try {
		for (const [from, to] of plan.moves) {
			onStep(`move ${from}`);
			renameSync(join(root, from), join(root, to));
		}
		for (const { path: changed, after } of plan.changes) {
			onStep(`write ${changed}`);
			writeFileSync(join(root, plan.moves.get(changed) ?? changed), after);
		}
		onStep('index');
		if (git) moveInIndex(root, git, plan.moves);
	} catch (error) {
		undo(journal);
		rmSync(path);
		throw error;
	}
	onStep('done');
	rmSync(path);
}

/** Puts the project back as it was before a stopped run, or keeps a run that had finished its work. */
export function undoStoppedRun(root: string, git: GitState | null): 'undone' | 'finished' {
	const path = journalPath(root, git);
	const journal = readJournal(path);
	// git's list of files changes last and in one step, so a run that got that far has done everything.
	const isFinished = git !== null && isInIndex(journal);
	if (!isFinished) undo(journal);
	rmSync(path);
	return isFinished ? 'finished' : 'undone';
}

export const hasStoppedRun = (root: string, git: GitState | null) =>
	existsSync(journalPath(root, git));

const isMove = (entry: unknown): entry is [string, string] =>
	Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string';

const isOriginal = (entry: unknown): entry is [string, string | null] =>
	Array.isArray(entry) &&
	typeof entry[0] === 'string' &&
	(entry[1] === null || typeof entry[1] === 'string');

function readJournal(path: string): Journal {
	const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
	if (isRecord(value)) {
		const { root, moves, originals } = value;
		if (
			typeof root === 'string' &&
			Array.isArray(moves) &&
			moves.every(isMove) &&
			Array.isArray(originals) &&
			originals.every(isOriginal)
		)
			return { root, moves, originals };
	}
	throw new Error(`${path} is damaged. It holds your files as they were before the last run.`);
}

function undo({ root, moves, originals }: Journal): void {
	for (const [from, to] of moves.toReversed())
		if (!existsSync(join(root, from))) renameSync(join(root, to), join(root, from));
	for (const [path, text] of originals)
		if (text === null) rmSync(join(root, path), { force: true });
		else writeFileSync(join(root, path), text);
}

function writeDurably(path: string, text: string): void {
	mkdirSync(dirname(path), { recursive: true });
	const temporary = `${path}.tmp`;
	const file = openSync(temporary, 'w');
	try {
		writeFileSync(file, text);
		fsyncSync(file);
	} finally {
		closeSync(file);
	}
	renameSync(temporary, path);
}

type IndexEntry = { readonly mode: string; readonly object: string; readonly path: string };

function indexEntries(root: string): IndexEntry[] {
	return runGit(root, ['ls-files', '-z', '--stage', '--full-name'])
		.split('\0')
		.filter(Boolean)
		.map((record) => {
			const tab = record.indexOf('\t');
			const [mode = '', object = ''] = record.slice(0, tab).split(' ');
			return { mode, object, path: record.slice(tab + 1) };
		});
}

function isInIndex({ root, moves }: Journal): boolean {
	const tracked = new Set(runGit(root, ['ls-files', '-z']).split('\0'));
	return moves.some(([, to]) => tracked.has(to));
}

/** What `git mv` does for each file, in one git process: the same content under the new name. */
function moveInIndex(root: string, git: GitState, moves: ReadonlyMap<string, string>): void {
	const lines = indexEntries(root).flatMap(({ mode, object, path }) => {
		const to = moves.get(path.slice(git.prefix.length));
		return to === undefined
			? []
			: [
					`0 ${'0'.repeat(object.length)}\t${path}\0`,
					`${mode} ${object}\t${git.prefix}${to}\0`,
				];
	});
	if (lines.length) runGit(root, ['update-index', '-z', '--index-info'], lines.join(''));
}
