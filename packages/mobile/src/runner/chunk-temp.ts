import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

/** The folder name each chunk's temp folder starts with. */
export const CHUNK_TEMP_PREFIX = 'markless-phone-chunk-';

/** Names the process group whose processes write into a chunk's temp folder. */
const GROUP_FILE = '.chunk-group';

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

/** Resolves true once process group `group` is empty, or false if it still has a process after `deadlineMs`. */
export async function groupGone(group: number, deadlineMs: number = WRITERS_DEADLINE_MS): Promise<boolean> {
	const until = Date.now() + deadlineMs;
	while (groupAlive(group)) {
		if (Date.now() >= until) return false;
		await sleep(100);
	}
	return true;
}

/**
 * Runs a chunk with its own temp folder: the environment it gets points TMPDIR (Node, xcodebuild, simctl) and Java's
 * java.io.tmpdir (Maestro), which on macOS ignores TMPDIR, there. `run` names the process group it started the chunk in;
 * the folder is removed once that group is empty. A folder that cannot be removed is logged and kept, never thrown: the
 * chunk's results are already written.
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
	let group: number | undefined;
	try {
		return await run({ ...env, TMPDIR: dir, JAVA_TOOL_OPTIONS: java }, (started) => {
			group = started;
			writeFileSync(join(dir, GROUP_FILE), String(started));
		});
	} finally {
		if (group !== undefined && !(await groupGone(group, deadlineMs)))
			log(`kept ${dir}: process group ${group} still runs ${deadlineMs / 1000} s after its chunk`);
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

/** Removes the chunk temp folders under `root` whose process group has ended, as kept ones are at a runner's start. */
export function sweepChunkTemps(log: (line: string) => void, root: string = tmpdir()): void {
	for (const name of readdirSync(root)) {
		if (!name.startsWith(CHUNK_TEMP_PREFIX)) continue;
		const file = join(root, name, GROUP_FILE);
		if (!existsSync(file)) continue;
		const group = Number(readFileSync(file, 'utf8'));
		if (Number.isInteger(group) && group > 0 && !groupAlive(group)) removeChunkTemp(join(root, name), log);
	}
}
