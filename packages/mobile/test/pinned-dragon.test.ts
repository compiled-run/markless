import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, test } from 'vitest';
import { ensurePinnedDragon, pinnedDragonDir, prepareDragonDir, WORKTREE_LOCK, WORKTREE_LOCK_STALE_MS } from '../src/style-export.ts';

const scratch = mkdtempSync(join(tmpdir(), 'pinned-dragon-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const env = {
	...Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))),
	GIT_AUTHOR_NAME: 't',
	GIT_AUTHOR_EMAIL: 't@t',
	GIT_COMMITTER_NAME: 't',
	GIT_COMMITTER_EMAIL: 't@t',
};
const git = (dir: string, ...args: string[]) =>
	execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env }).trim();
const commit = (dir: string, text: string) => {
	writeFileSync(join(dir, 'engine.txt'), text);
	git(dir, 'add', '.');
	git(dir, 'commit', '-q', '-m', text);
	return git(dir, 'rev-parse', 'HEAD');
};

// Dragon's origin, and the machine's clone of it made before the pinned commit existed.
const upstream = join(scratch, 'upstream');
git(scratch, 'init', '-q', upstream);
writeFileSync(join(upstream, 'package.json'), '{ "name": "dragon", "private": true }\n');
const first = commit(upstream, 'first');
const clone = join(scratch, 'clone');
git(scratch, 'clone', '-q', upstream, clone);
const later = commit(upstream, 'later');
// A commit whose install fails: its manifest names a dependency its lockfile lacks, which --frozen-lockfile refuses.
writeFileSync(join(upstream, 'package.json'), '{ "name": "dragon", "private": true, "dependencies": { "left-pad": "1.3.0" } }\n');
writeFileSync(join(upstream, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n\nimporters:\n\n  .: {}\n");
const broken = commit(upstream, 'broken');

const saved = { cache: process.env.MARKLESS_PROOF_CACHE, dir: process.env.MARKLESS_DRAGON_DIR };
let cache: string;
beforeEach(() => {
	cache = mkdtempSync(join(scratch, 'cache-'));
	process.env.MARKLESS_PROOF_CACHE = cache;
	delete process.env.MARKLESS_DRAGON_DIR;
});
afterEach(() => {
	for (const [name, value] of [
		['MARKLESS_PROOF_CACHE', saved.cache],
		['MARKLESS_DRAGON_DIR', saved.dir],
	] as const)
		if (value === undefined) delete process.env[name];
		else process.env[name] = value;
});
const worktrees = () => git(clone, 'worktree', 'list', '--porcelain').split('\n').filter((line) => line.startsWith('worktree '));

describe('the runner keeps its own Dragon checkout at the pin', () => {
	test('callers at once get one checkout at the commit, and a later caller reuses it', async () => {
		const before = worktrees().length;
		const dirs = await Promise.all([1, 2, 3].map(() => ensurePinnedDragon(first, clone)));
		expect(new Set(dirs)).toEqual(new Set([pinnedDragonDir(first)]));
		expect(git(dirs[0]!, 'rev-parse', 'HEAD')).toBe(first);
		expect(readFileSync(join(dirs[0]!, 'engine.txt'), 'utf8')).toBe('first');
		expect(readdirSync(join(cache, 'dragon'))).toEqual([first]);
		expect(worktrees().length).toBe(before + 1);
		expect(await ensurePinnedDragon(first, clone)).toBe(dirs[0]);
		expect(worktrees().length).toBe(before + 1);
	});

	test("a caller waits while another holds the clone's worktree lock, so two never run git worktree at once", async () => {
		const lock = join(clone, '.git', WORKTREE_LOCK);
		mkdirSync(lock);
		writeFileSync(join(lock, 'token'), 'another process');
		const before = worktrees().length;
		let done = false;
		const made = ensurePinnedDragon(first, clone).then((dir) => {
			done = true;
			return dir;
		});
		await new Promise((resolve) => setTimeout(resolve, 400));
		expect(done).toBe(false);
		expect(worktrees().length).toBe(before);
		rmSync(lock, { recursive: true });
		expect(await made).toBe(pinnedDragonDir(first));
		expect(existsSync(lock)).toBe(false);
	});

	test('a lock held past the stale age is taken over, and a fresh one is not', async () => {
		const lock = join(clone, '.git', WORKTREE_LOCK);
		mkdirSync(lock);
		writeFileSync(join(lock, 'token'), 'a process that died holding it');
		const old = (Date.now() - WORKTREE_LOCK_STALE_MS - 60_000) / 1000;
		utimesSync(lock, old, old);
		expect(await ensurePinnedDragon(first, clone)).toBe(pinnedDragonDir(first));
		expect(existsSync(lock)).toBe(false);
		expect(readdirSync(join(clone, '.git')).filter((name) => name.startsWith(WORKTREE_LOCK))).toEqual([]);
	});

	test('a commit the clone lacks is fetched from its origin', async () => {
		const dir = await ensurePinnedDragon(later, clone);
		expect(git(dir, 'rev-parse', 'HEAD')).toBe(later);
		expect(readFileSync(join(dir, 'engine.txt'), 'utf8')).toBe('later');
	});

	test('a checkout whose install fails is removed and unregistered, so it neither stands in for the pin nor piles up', async () => {
		const before = worktrees().length;
		await expect(ensurePinnedDragon(broken, clone)).rejects.toThrow(/pnpm install/);
		expect(readdirSync(join(cache, 'dragon'))).toEqual([]);
		expect(worktrees().length).toBe(before);
	});

	test('with no clone it names what to set, and makes nothing', async () => {
		await expect(ensurePinnedDragon(first, join(scratch, 'missing'))).rejects.toThrow(
			/set MARKLESS_DRAGON_REPO to one, or MARKLESS_DRAGON_DIR to a checkout/,
		);
		expect(existsSync(join(cache, 'dragon'))).toBe(false);
	});

	test('MARKLESS_DRAGON_DIR still names the checkout, and nothing is made', async () => {
		process.env.MARKLESS_DRAGON_DIR = join(scratch, 'mine');
		expect(await prepareDragonDir()).toBe(join(scratch, 'mine'));
		expect(existsSync(join(cache, 'dragon'))).toBe(false);
	});
});
