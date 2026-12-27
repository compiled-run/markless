import { expect, test } from 'vitest';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodeRuntime, spawnTarget } from '../src/node-runtime.ts';

test('Windows starts a package manager through the shell, because npm, pnpm and yarn are .cmd files there', () => {
	expect(spawnTarget('npm', ['install', '--workspaces=false'], 'win32')).toEqual({
		command: 'npm install --workspaces=false',
		args: [],
		shell: true,
	});
	expect(spawnTarget('git', ['init'], 'win32')).toEqual({
		command: 'git',
		args: ['init'],
		shell: false,
	});
	expect(spawnTarget('npm', ['install'], 'linux')).toEqual({
		command: 'npm',
		args: ['install'],
		shell: false,
	});
});

test.skipIf(process.platform === 'win32')('starts a command that only a shell can start, with its arguments as given', async () => {
	const folder = await mkdtemp(join(tmpdir(), 'markless-spawn-'));
	try {
		const command = join(folder, 'manager');
		await writeFile(command, 'printf "%s\\n" "$@" > said.txt\nexit 3\n');
		await chmod(command, 0o755);
		const result = createNodeRuntime().spawn?.(command, ['install', 'a b; $HOME'], { cwd: folder, stdio: 'inherit' });
		expect(result?.status).toBe(3);
		expect(await readFile(join(folder, 'said.txt'), 'utf8')).toBe('install\na b; $HOME\n');
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
});
