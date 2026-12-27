import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { expect, onTestFinished, test } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

const packagesRoot = resolve(import.meta.dirname, '../../..');

// Bytes that are not text, of a type Vite does not know.
const MODEL = new Uint8Array(9000).map((_, index) => (index * 31 + 9000) % 251);
const FILES: Record<string, string | Uint8Array> = {
	'pages/index.tsui': [
		'import level from "../media/level.glb";',
		'import { Scene } from "../components/scene.tsui";',
		'export default function Home() @{',
		'\t<Scene model={level} />',
		'}',
	].join('\n'),
	'components/scene.tsui': [
		'export function Scene({ model }: { readonly model: string }) @{',
		'\t<canvas data-model={model} />',
		'}',
	].join('\n'),
	'media/level.glb': MODEL,
};

test('a page can import a model itself, and the build ships its bytes unchanged', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-page-model-'));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	for (const [file, content] of Object.entries(FILES)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), content);
	}
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');

	await buildFixture({ root });

	const assets = join(root, '.output/public/build/assets');
	const models = (await readdir(assets)).filter((file) => file.endsWith('.glb'));
	expect(models).toEqual([expect.stringMatching(/^level-[\w-]+\.glb$/)]);
	expect(new Uint8Array(await readFile(join(assets, models[0]!)))).toEqual(MODEL);
}, 120_000);
