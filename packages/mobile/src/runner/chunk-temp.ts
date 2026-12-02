import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

/** The folder name each chunk's temp folder starts with. */
export const CHUNK_TEMP_PREFIX = 'markless-phone-chunk-';

/** Names, one a line, the process groups whose processes write into a chunk's temp folder. */
const GROUP_FILE = '.chunk-group';

/** Set in a chunk's environment to its temp folder, where the chunk records its own process group. */
export const CHUNK_TEMP_VARIABLE = 'MARKLESS_CHUNK_TEMP';

// Maestro's iOS driver (its xcodebuild) still wrote Logs/Test into the folder 0-8 s after its chunk ended (18 folders, mini-2, 2026-12-02).
export const WRITERS_DEADLINE_MS = 60_000;

/** Whether any process is left in process group `group`. */
export function groupAlive(group: number): boolean {
	try {
		process.kill(-group, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === 'EPERM';
	}
}

/** Resolves true once every group in `groups` is empty, or false if one still has a process after `deadlineMs`. */
export async function groupsGone(groups: ReadonlyArray<number>, deadlineMs: number = WRITERS_DEADLINE_MS): Promise<boolean> {
	const until = Date.now() + deadlineMs;
	while (groups.some(groupAlive)) {
		if (Date.now() >= until) return false;
		await sleep(100);
	}
	return true;
}

const recordGroup = (dir: string, group: number) => appendFileSync(join(dir, GROUP_FILE), `${group}\n`);

const recordedGroups = (dir: string): number[] => {
	const file = join(dir, GROUP_FILE);
	if (!existsSync(file)) return [];
	return readFileSync(file, 'utf8')
		.split('\n')
		.map(Number)
		.filter((group) => Number.isInteger(group) && group > 0);
};

/**
 * Called by the chunk itself: records the process group it runs in, which is not the one the runner started when a wrapper
 * (the machine's heavy queue) runs it in a group of its own. Everything the chunk starts, Maestro's xcodebuild included, is in it.
 */
export function recordOwnChunkGroup(env: NodeJS.ProcessEnv = process.env): void {
	const dir = env[CHUNK_TEMP_VARIABLE];
	if (!dir) return;
	recordGroup(dir, Number(execFileSync('ps', ['-o', 'pgid=', '-p', String(process.pid)], { encoding: 'utf8' }).trim()));
}

/**
 * Runs a chunk with its own temp folder: the environment it gets points TMPDIR (Node, xcodebuild, simctl) and Java's
 * java.io.tmpdir (Maestro), which on macOS ignores TMPDIR, there. The folder is removed once every process group recorded
 * for it is empty: the one `run` started the chunk in, and the chunk's own (`recordOwnChunkGroup`). A folder that cannot be
 * removed is logged and kept, never thrown: the chunk's results are already written.
 */
export async function withChunkTempDir<T>(
	env: NodeJS.ProcessEnv,
	run: (env: NodeJS.ProcessEnv, startedGroup: (group: number) => void) => Promise<T>,
	log: (line: string) => void,
	root: string = tmpdir(),
	deadlineMs: number = WRITERS_DEADLINE_MS,
): Promise<T> {
	const dir = mkdtempSync(join(root, CHUNK_TEMP_PREFIX));
	const java = [env.JAVA_TOOL_OPTIONS, `-Djava.io.tmpdir=${dir}`].filter(Boolean).join(' ');
	try {
		return await run({ ...env, TMPDIR: dir, JAVA_TOOL_OPTIONS: java, [CHUNK_TEMP_VARIABLE]: dir }, (started) =>
			recordGroup(dir, started),
		);
	} finally {
		const groups = recordedGroups(dir);
		if (!(await groupsGone(groups, deadlineMs)))
			log(`kept ${dir}: process group ${groups.filter(groupAlive).join(', ')} still runs ${deadlineMs / 1000} s after its chunk`);
		else removeChunkTemp(dir, log);
	}
}

function removeChunkTemp(dir: string, log: (line: string) => void): void {
	try {
		rmSync(dir, { recursive: true, force: true });
	} catch (error) {
		log(`kept ${dir}: ${error instanceof Error ? error.message : String(error)}`);
	}
}

/** Removes the chunk temp folders under `root` whose process groups have all ended, as kept ones are at a runner's start. */
export function sweepChunkTemps(log: (line: string) => void, root: string = tmpdir()): void {
	for (const name of readdirSync(root)) {
		if (!name.startsWith(CHUNK_TEMP_PREFIX)) continue;
		const groups = recordedGroups(join(root, name));
		if (groups.length > 0 && !groups.some(groupAlive)) removeChunkTemp(join(root, name), log);
	}
}
