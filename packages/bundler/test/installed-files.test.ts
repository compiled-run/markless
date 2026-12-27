import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import { expect, onTestFinished, test, vi } from 'vitest';
import { createInstalledFiles, forgetStoredFiles, isStoredFile } from '../src/installed-files.ts';
import { createModuleSources } from '../src/module-sources.ts';

async function folderWith(files: readonly string[]): Promise<string> {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-installed-files-')));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	for (const file of files) {
		await mkdir(join(root, dirname(file)), { recursive: true });
		await writeFile(join(root, file), '{}');
	}
	return root;
}

test('finds a file that is there, and never takes a folder for one', async () => {
	const root = await folderWith(['kit/late.json']);
	const installed = createInstalledFiles();
	expect(installed.file(join(root, 'kit/late.json'))).toBe(join(root, 'kit/late.json'));
	expect(installed.file(join(root, 'kit/gone.json'))).toBeUndefined();
	expect(installed.file(join(root, 'kit'))).toBeUndefined();
	expect(installed.folder(join(root, 'kit'))).toBe(join(root, 'kit'));
});

test('says whether a file is stored, and says it anew once an edit is reported', async () => {
	const root = await folderWith(['kit/index.js', 'kit/a.ts']);
	const [there, late] = [join(root, 'kit/a.ts'), join(root, 'kit/late.ts')];
	forgetStoredFiles();
	expect([there, late, join(root, 'kit'), `\0${there}`].map(isStoredFile)).toEqual([true, false, false, false]);
	await rm(there);
	await writeFile(late, '');
	createModuleSources().changed(late);
	expect([there, late].map(isStoredFile)).toEqual([false, true]);
});

test('finds a package only in node_modules folders, never through NODE_PATH', async () => {
	const root = await folderWith(['src/kit/index.ts', 'elsewhere/other/package.json']);
	await mkdir(join(root, 'app/node_modules'), { recursive: true });
	await symlink(join(root, 'src/kit'), join(root, 'app/node_modules/kit'), 'dir');
	vi.stubEnv('NODE_PATH', join(root, 'elsewhere'));
	onTestFinished(() => void vi.unstubAllEnvs());
	expect(createInstalledFiles().packageFolder('kit', join(root, 'app'))).toBe(join(root, 'src/kit'));
	expect(createInstalledFiles(true).packageFolder('kit', join(root, 'app'))).toBe(
		join(root, 'app/node_modules/kit'),
	);
	expect(createInstalledFiles().packageFolder('other', join(root, 'app'))).toBeUndefined();
});
