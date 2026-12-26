import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { build, createServer } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

vi.setConfig({ testTimeout: 60_000 });

const refusal =
	/MARKLESS_TSRX_FILE_UNSUPPORTED: \S*notice\.tsrx ends in \.tsrx.*npx create-markless upgrade tsui/;
let root = '';

beforeAll(async () => {
	root = await realpath(await mkdtemp(join(tmpdir(), 'markless-old-ending-')));
	await mkdir(join(root, 'src'));
	await writeFile(
		join(root, 'src/notice.tsrx'),
		'export default function Notice() @{\n\t<p>Saved</p>\n}\n',
	);
	await writeFile(
		join(root, 'src/home.tsui'),
		"import Notice from './notice.tsrx';\n\nexport default function Home() @{\n\t<main>\n\t\t<Notice />\n\t</main>\n}\n",
	);
});

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

const config = () => ({
	configFile: false as const,
	root,
	logLevel: 'silent' as const,
	plugins: [...markless()],
	resolve: { alias: marklessSourceAliases(resolve(import.meta.dirname, '../../..')) },
});

test.each(['/src/notice.tsrx', '/src/home.tsui'])(
	'the dev server refuses a .tsrx file, asked for as %s',
	async (url) => {
		const server = await createServer({
			...config(),
			server: { middlewareMode: true, ws: false, watch: null },
		});
		try {
			await expect(server.environments.client.transformRequest(url)).rejects.toThrow(refusal);
		} finally {
			await server.close();
		}
	},
);

test.each(['src/notice.tsrx', 'src/home.tsui'])(
	'a build refuses a .tsrx file, starting from %s',
	async (input) => {
		await expect(
			build({
				...config(),
				build: { write: false, rolldownOptions: { input: join(root, input) } },
			}),
		).rejects.toThrow(refusal);
	},
);
