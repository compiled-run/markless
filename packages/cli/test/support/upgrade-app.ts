import { spawnSync } from 'node:child_process';
import {
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'pathe';
import { CreateProgram } from '../../src/index.ts';
import { createNodeRuntime } from '../../src/node-runtime.ts';
import { environmentForGit } from '../../src/upgrade-tsui/project-files.ts';

export type Files = Readonly<Record<string, string>>;

const PACKAGES = fileURLToPath(new URL('../../..', import.meta.url));
const roots: string[] = [];

export function removeApps(): void {
	for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
}

export function git(root: string, ...args: readonly string[]): string {
	const result = spawnSync(
		'git',
		[
			'-c',
			'user.name=test',
			'-c',
			'user.email=test@example.com',
			'-c',
			'commit.gpgsign=false',
			...args,
		],
		{
			cwd: root,
			env: environmentForGit(),
			encoding: 'utf8',
		},
	);
	if (result.status !== 0) throw new Error(result.stderr);
	return result.stdout;
}

export function commitAll(root: string, message: string): void {
	git(root, 'add', '-A');
	git(root, '-c', 'core.hooksPath=/dev/null', 'commit', '-q', '-m', message);
}

export function writeFiles(root: string, files: Files): void {
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(dirname(join(root, path)), { recursive: true });
		writeFileSync(join(root, path), text);
	}
}

export function createApp(
	files: Files,
	options: { readonly git?: boolean; readonly installed?: boolean } = {},
): string {
	const parent = realpathSync(mkdtempSync(join(tmpdir(), 'markless-upgrade-test-')));
	roots.push(parent);
	const root = join(parent, 'app');
	mkdirSync(root);
	if (options.installed !== false) {
		// Above the app, where Node finds it too, so no test has to leave it out of the app's files.
		mkdirSync(join(parent, 'node_modules/@markless'), { recursive: true });
		for (const name of ['compiler', 'router'])
			symlinkSync(
				join(PACKAGES, name),
				join(parent, 'node_modules/@markless', name),
				'junction',
			);
	}
	writeFiles(root, files);
	if (options.git !== false) {
		git(root, 'init', '-q');
		commitAll(root, 'before');
	}
	return root;
}

/** Every file of the app with its text, git's own folder left out. */
export function readFiles(root: string): Record<string, string> {
	const found: Record<string, string> = {};
	const read = (folder: string) => {
		for (const entry of readdirSync(join(root, folder), { withFileTypes: true })) {
			const path = folder ? `${folder}/${entry.name}` : entry.name;
			if (path === '.git') continue;
			if (entry.isDirectory()) read(path);
			else found[path] = readFileSync(join(root, path), 'utf8');
		}
	};
	read('');
	return Object.fromEntries(
		Object.entries(found).toSorted(([left], [right]) => (left < right ? -1 : 1)),
	);
}

export async function upgrade(root: string, ...args: readonly string[]): Promise<string> {
	let output = '';
	const stdout = { write: (text: string) => (output += text) };
	await new CreateProgram().run(
		['upgrade', 'tsui', ...args],
		createNodeRuntime({ cwd: root, isTTY: false, stdout }),
	);
	return output;
}
