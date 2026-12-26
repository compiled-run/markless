import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { baseOnMain, changedFiles, gitIn, type Git } from './source-rules-base.ts';

const MOVED = 30;
let root: string;
let git: Git;

function write(path: string, source: string) {
	mkdirSync(dirname(join(root, path)), { recursive: true });
	writeFileSync(join(root, path), source);
}
function commit(message: string) {
	git('add', '-A');
	git('commit', '-q', '-m', message);
}
const tipOf = (branch: string) => git('rev-parse', branch).trim();
const lines = (at: number) =>
	Array.from({ length: 12 }, (_, line) => `export const v${at}_${line} = ${at * line};\n`).join(
		'',
	);

/** Main moves a whole folder, renaming and editing each file (git pairs files that keep their name under any limit), and gains a file; a branch from before that changes one other file. */
beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), 'source-rules-base-'));
	git = gitIn(root);
	git('init', '-q', '-b', 'main');
	git('config', 'user.name', 'Test');
	git('config', 'user.email', 'test@example.com');
	git('config', 'commit.gpgsign', 'false');
	git('config', 'core.hooksPath', '/dev/null');
	// fewer than the files that move, as a big move is over git's own limit
	git('config', 'diff.renameLimit', '2');
	for (let at = 0; at < MOVED; at++) write(`src/old/f${at}.ts`, `${lines(at)}let a: any;\n`);
	write('src/own.ts', 'export {};\n');
	commit('start');
	git('checkout', '-q', '-b', 'branch');
	write('src/own.ts', 'export const own = 1;\n');
	commit('own');
	git('checkout', '-q', 'main');
	rmSync(join(root, 'src/old'), { recursive: true });
	for (let at = 0; at < MOVED; at++)
		write(`src/new/deep/g${at}.ts`, `${lines(at)}let a: any; // moved\n`);
	write('src/of-main.ts', "import 'node:fs';\n");
	commit('move the folder');
	git('update-ref', 'refs/remotes/origin/main', 'main');
	git('checkout', '-q', 'branch');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test('a merge of main is compared with that main, before and after its commit', () => {
	expect(baseOnMain(git)).toBe(tipOf('main^'));
	git('merge', '-q', '--no-commit', '--no-ff', 'main');
	expect(baseOnMain(git)).toBe(tipOf('main'));
	expect(changedFiles(git, baseOnMain(git))).toEqual([['src/own.ts', 'src/own.ts']]);
	commit('merge');
	expect(baseOnMain(git)).toBe(tipOf('main'));
});

test('a main newer than the last fetch is the base of its merge', () => {
	git('update-ref', 'refs/remotes/origin/main', 'main^');
	git('merge', '-q', '--no-commit', '--no-ff', 'main');
	expect(baseOnMain(git)).toBe(tipOf('main'));
});

test('merging a branch that is behind keeps the newer main as the base', () => {
	git('checkout', '-q', '-b', 'ahead', 'main');
	git('merge', '-q', '--no-commit', '--no-ff', 'branch');
	expect(baseOnMain(git)).toBe(tipOf('main'));
});

test('every file of a big move keeps its old path', () => {
	git('checkout', '-q', 'main');
	const changed = changedFiles(git, 'main^');
	const moved = changed.filter(([before]) => before !== null);
	expect(moved).toHaveLength(MOVED);
	for (const [before, now] of moved)
		expect(now).toBe(before?.replace('src/old/f', 'src/new/deep/g'));
	expect(changed.filter(([before]) => before === null)).toEqual([[null, 'src/of-main.ts']]);
});
