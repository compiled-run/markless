import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../../router/test/support/fixture-build.ts';

vi.setConfig({ testTimeout: 60_000 });

let root = '';

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-missing-import-build-')));
	const packages = resolve(import.meta.dirname, '../..');
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const [name, target] of [
		['@markless/core', 'core'],
		['@markless/router', 'router'],
		['nitro', 'router/node_modules/nitro'],
	] as const)
		await symlink(join(packages, target), join(root, 'node_modules', name));
	for (const [file, text] of [
		['components/Notice.tsui', 'export default function Notice() @{\n\t<p>Saved</p>\n}\n'],
		[
			'pages/index.tsui',
			"import Notice from '../components/Notcie.tsui';\n\nexport default function Home() @{\n\t<main>\n\t\t<Notice />\n\t</main>\n}\n",
		],
	] as const) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), text);
	}
});

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

test('a build names the file and line of an import that leads to no file, and the file that is near', async () => {
	const built = buildFixture({ root });
	await expect(built).rejects.toThrow(`${join(root, 'pages/index.tsui')}:1:20`);
	await expect(built).rejects.toThrow('Did you mean "../components/Notice.tsui"?');
});

test('a build names the file and line of a re-export that leads to no file', async () => {
	await writeFile(join(root, 'components/parts.ts'), "export { default as Notice } from './Notcie.tsui';\n");
	await writeFile(
		join(root, 'pages/index.tsui'),
		"import { Notice } from '../components/parts.ts';\n\nexport default function Home() @{\n\t<main>\n\t\t<Notice />\n\t</main>\n}\n",
	);
	const built = buildFixture({ root });
	await expect(built).rejects.toThrow(`${join(root, 'components/parts.ts')}:1:35`);
	await expect(built).rejects.toThrow('Did you mean "./Notice.tsui"?');
});
