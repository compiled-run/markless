import { execFileSync } from 'node:child_process';

export type Git = (...args: string[]) => string;

/** Git in `cwd`, also when a commit hook started this process and left its own GIT_DIR and GIT_INDEX_FILE. */
export function gitIn(cwd: string): Git {
	const env = Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')),
	);
	return (...args) =>
		execFileSync('git', args, {
			cwd,
			env,
			encoding: 'utf8',
			maxBuffer: 1 << 28,
			stdio: ['ignore', 'pipe', 'pipe'],
		});
}

const mergeBase = (git: Git, a: string, b: string) => git('merge-base', a, b).trim();

function mergeHead(git: Git): string | null {
	try {
		return git('rev-parse', '--quiet', '--verify', 'MERGE_HEAD').trim();
	} catch {
		return null;
	}
}

/**
 * The newest commit of main the change is built on. While a merge waits for its commit, HEAD is still the branch from
 * before it, so what main brought would count as the change's own: the merged side decides then.
 */
export function baseOnMain(git: Git): string {
	const main = git('rev-parse', 'origin/main').trim();
	const ofHead = mergeBase(git, main, 'HEAD');
	const merged = mergeHead(git);
	if (!merged) return ofHead;
	// a merged main can be newer than the last fetch of origin/main; it then holds all of it
	const shared = mergeBase(git, main, merged);
	const ofMerged = shared === main ? merged : shared;
	return mergeBase(git, ofMerged, ofHead) === ofHead ? ofMerged : ofHead;
}

/**
 * Every file that differs from the base, as [path at the base, path now]; a side is null when the file is not there.
 * `-l0` lifts git's limit on renames: over it, git calls each moved file a new one.
 */
export function changedFiles(git: Git, base: string): [string | null, string | null][] {
	const args = ['--name-status', '--find-renames', '-l0', '-z', base, '--'];
	const fields = git('diff', ...args).split('\0');
	const changed: [string | null, string | null][] = [];
	for (let at = 0; fields[at];) {
		const status = fields[at++];
		const path = fields[at++];
		if (status.startsWith('R')) changed.push([path, fields[at++]]);
		else changed.push([status === 'A' ? null : path, status === 'D' ? null : path]);
	}
	return changed;
}
