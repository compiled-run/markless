import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Plugin } from 'rolldown';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { build } from 'vite-plus/pack';
import rootConfig from '../../vite.config.ts';

const packs = [rootConfig.pack ?? []].flat();
let app: string;

beforeEach(async () => {
	app = await mkdtemp(join(tmpdir(), 'markless-entry-types-'));
	await mkdir(join(app, 'src'));
	await writeFile(join(app, 'package.json'), '{ "name": "two-entries", "type": "module" }');
	await writeFile(join(app, 'src/index.ts'), "export { extra } from './extra.ts';\n");
	await writeFile(
		join(app, 'src/extra.ts'),
		'export const extra: number = 1;\nexport const own: number = 2;\n',
	);
});
afterEach(() => rm(app, { recursive: true, force: true }));

/** Keeps the entry `extra.ts` unresolved until the import of it in `index.ts` has been transformed. */
function importedFirst(): Plugin {
	const imported = Promise.withResolvers<void>();
	return {
		name: 'imported-first',
		resolveId: {
			order: 'pre',
			async handler(source, _importer, { isEntry }) {
				if (isEntry && source.endsWith('extra.ts')) await imported.promise;
				return null;
			},
		},
		transform: {
			order: 'post',
			handler(_code, id) {
				if (id.endsWith('extra.ts')) imported.resolve();
			},
		},
	};
}

test.each(packs.map((pack) => [pack.name!, pack] as const))(
	'%s: an entry that another entry imports first keeps its types',
	async (_name, pack) => {
		await build({
			...pack,
			config: false,
			cwd: app,
			entry: { index: './src/index.ts', extra: './src/extra.ts' },
			copy: undefined,
			deps: undefined,
			dts: { ...(pack.dts as object), generator: 'oxc', tsconfig: false, eager: undefined },
			plugins: [importedFirst(), ...[pack.plugins ?? []].flat()],
			logLevel: 'silent',
		});
		const files = await readdir(join(app, 'dist'));
		expect(files).toEqual(
			expect.arrayContaining(['extra.d.ts', 'extra.js', 'index.d.ts', 'index.js']),
		);
		expect(await readFile(join(app, 'dist/extra.d.ts'), 'utf8')).toContain('own');
	},
);
