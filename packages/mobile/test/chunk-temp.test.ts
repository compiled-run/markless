import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, expect, test } from 'vitest';
import { CHUNK_TEMP_PREFIX, groupAlive, sweepChunkTemps, withChunkTempDir } from '../src/runner/chunk-temp.ts';

const roots: string[] = [];
const root = () => {
	const dir = mkdtempSync(join(tmpdir(), 'chunk-temp-root-'));
	roots.push(dir);
	return dir;
};
const locked: string[] = [];
afterEach(() => {
	for (const dir of locked.splice(0)) chmodSync(dir, 0o700);
	for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const lines: string[] = [];
const log = (line: string) => lines.push(line);
afterEach(() => void lines.splice(0));

/**
 * Starts a chunk as the daemon does, in its own process group: it starts a writer and exits at once; the writer, like Maestro's
 * xcodebuild, writes Logs/Test into the chunk's temp folder `afterMs` after the chunk has exited.
 */
const chunkWithLateWriter = (afterMs: number) => async (env: NodeJS.ProcessEnv, startedGroup: (group: number) => void) => {
	const writer = `setTimeout(() => require('node:fs').mkdirSync(require('node:path').join(process.env.TMPDIR, 'xcodebuild_output', 'Logs', 'Test'), { recursive: true }), ${afterMs})`;
	const chunk = spawn(
		process.execPath,
		['-e', `require('node:child_process').spawn(process.execPath, ['-e', ${JSON.stringify(writer)}], { stdio: 'ignore' }).unref()`],
		{ env, stdio: 'ignore', detached: true },
	);
	startedGroup(chunk.pid!);
	await new Promise<void>((resolve) => chunk.on('exit', () => resolve()));
	return { group: chunk.pid!, dir: env.TMPDIR! };
};

/**
 * As the runner starts a chunk through the machine's heavy queue: the started process runs the chunk in a new process group
 * of its own and exits; the chunk records that group, starts a late writer there, and exits too.
 */
const queuedChunkWithLateWriter = (afterMs: number) => async (env: NodeJS.ProcessEnv, startedGroup: (group: number) => void) => {
	const writer = `setTimeout(() => require('node:fs').mkdirSync(require('node:path').join(process.env.TMPDIR, 'xcodebuild_output', 'Logs', 'Test'), { recursive: true }), ${afterMs})`;
	const chunkTemp = pathToFileURL(join(import.meta.dirname, '..', 'src', 'runner', 'chunk-temp.ts')).href;
	const chunk = `import { spawn } from 'node:child_process'; import { recordOwnChunkGroup } from ${JSON.stringify(chunkTemp)}; recordOwnChunkGroup(); spawn(process.execPath, ['-e', ${JSON.stringify(writer)}], { stdio: 'ignore' }).unref();`;
	const queue = spawn(
		process.execPath,
		['-e', `require('node:child_process').spawn(process.execPath, ['--input-type=module', '-e', ${JSON.stringify(chunk)}], { stdio: 'ignore', detached: true }).on('exit', () => process.exit(0))`],
		{ env, stdio: 'ignore', detached: true },
	);
	startedGroup(queue.pid!);
	await new Promise<void>((resolve) => queue.on('exit', () => resolve()));
	return env.TMPDIR!;
};

test('a chunk run in a process group of its own, as the heavy queue runs it, keeps its folder until its own late writer ends', async () => {
	const at = root();
	const dir = await withChunkTempDir(process.env, queuedChunkWithLateWriter(400), log, at);
	expect(existsSync(dir)).toBe(false);
	await new Promise((resolve) => setTimeout(resolve, 600));
	expect(readdirSync(at)).toEqual([]);
	expect(lines).toEqual([]);
});

test('what a chunk and the tools it starts make in their temp folder is gone after the chunk', async () => {
	const at = root();
	let made = '';
	await withChunkTempDir(
		{ PATH: process.env.PATH, JAVA_TOOL_OPTIONS: '-Xmx1g' },
		async (env) => {
			expect(env.TMPDIR?.startsWith(join(at, CHUNK_TEMP_PREFIX))).toBe(true);
			expect(env.JAVA_TOOL_OPTIONS).toBe(`-Xmx1g -Djava.io.tmpdir=${env.TMPDIR}`);
			const child = spawnSync(
				process.execPath,
				['-e', "const fs = require('node:fs'), os = require('node:os'), path = require('node:path'); for (const p of ['maestro_xctestrunner_xcodebuild', 'TemporaryDirectory.']) console.log(fs.mkdtempSync(path.join(os.tmpdir(), p)))"],
				{ env, encoding: 'utf8' },
			);
			made = child.stdout;
		},
		log,
		at,
	);
	const folders = made.trim().split('\n');
	expect(folders).toHaveLength(2);
	for (const folder of folders) expect(existsSync(folder)).toBe(false);
	expect(readdirSync(at)).toEqual([]);
});

test('a chunk that fails still removes its temp folder', async () => {
	const at = root();
	await expect(
		withChunkTempDir({}, async () => {
			throw new Error('the phone went away');
		}, log, at),
	).rejects.toThrow('the phone went away');
	expect(readdirSync(at)).toEqual([]);
});

test('the folder is removed only after a process the chunk started stops writing into it, though the chunk exited first', async () => {
	const at = root();
	const { group } = await withChunkTempDir(process.env, chunkWithLateWriter(400), log, at);
	expect(groupAlive(group)).toBe(false);
	expect(readdirSync(at)).toEqual([]);
	expect(lines).toEqual([]);
});

test('a folder still written to after the deadline is kept and logged, not thrown, and swept once its writers end', async () => {
	const at = root();
	const { group, dir } = await withChunkTempDir(process.env, chunkWithLateWriter(1500), log, at, 200);
	expect(existsSync(dir)).toBe(true);
	expect(lines).toEqual([`kept ${dir}: process group ${group} still runs 0.2 s after its chunk`]);
	sweepChunkTemps(log, at);
	expect(existsSync(dir)).toBe(true);
	while (groupAlive(group)) await new Promise((resolve) => setTimeout(resolve, 100));
	sweepChunkTemps(log, at);
	expect(readdirSync(at)).toEqual([]);
});

test('a folder that cannot be removed is logged and kept, and the chunk still returns what it ran', async () => {
	const at = root();
	const result = await withChunkTempDir(
		process.env,
		async (env) => {
			const logs = join(env.TMPDIR!, 'Logs');
			mkdirSync(logs);
			writeFileSync(join(logs, 'Test'), 'held');
			chmodSync(logs, 0o500);
			locked.push(logs);
			return '8 of 8 passed';
		},
		log,
		at,
	);
	expect(result).toBe('8 of 8 passed');
	const [kept] = readdirSync(at).map((name) => join(at, name));
	expect(lines).toHaveLength(1);
	// The error is the platform's (ENOTEMPTY on macOS, as on the runner; EACCES on Linux).
	expect(lines[0]!.startsWith(`kept ${kept}: `)).toBe(true);
});
