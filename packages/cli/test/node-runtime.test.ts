import { expect, test } from 'vitest';
import { spawnTarget } from '../src/node-runtime.ts';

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
