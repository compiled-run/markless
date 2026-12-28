import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { buildFixture } from '../../router/test/support/fixture-build.ts';
import { listFiles } from '../src/build/folder-files.ts';
import { refuseMissingLoad, throwMissingImports } from '../src/hooks/missing-imports.ts';
import { isStoredFile } from '../src/installed-files.ts';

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
	await writeFile(
		join(root, 'tsconfig.json'),
		'{ "include": ["**/*.tsui"], "compilerOptions": { "paths": { "#parts/*": ["./components/*"] } } }',
	);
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

test.each([
	['an alias', '~/components/Notcie.tsui', 'Did you mean "../components/Notice.tsui"?'],
	['a tsconfig path', '#parts/Notcie.tsui', 'Correct the import, or install the package it names.'],
	['a package name', 'left-padd', 'Correct the import, or install the package it names.'],
])('a build names the file and line of %s that leads nowhere', async (_what, specifier, advice) => {
	await writeFile(
		join(root, 'pages/index.tsui'),
		`import Notice from '${specifier}';\n\nexport default function Home() @{\n\t<main>\n\t\t<Notice />\n\t</main>\n}\n`,
	);
	const built = buildFixture({ root, resolve: { alias: { '~': root }, tsconfigPaths: true } });
	await expect(built).rejects.toThrow(`${join(root, 'pages/index.tsui')}:1:20`);
	await expect(built).rejects.toThrow(advice);
});

type Asked = Parameters<typeof throwMissingImports>[0];

/** Checks one import of the page, with the resolver giving the answer. */
const check = (specifier: string, answer: Awaited<ReturnType<Asked['resolve']>>, environment: unknown = {}) => {
	const filename = join(root, 'pages/index.tsui');
	return throwMissingImports({
		filename,
		source: `import '${specifier}';`,
		root,
		listFiles,
		isFile: isStoredFile,
		specifiers: [specifier],
		spans: () => new Map([[specifier, { filename, start: 7, end: 9 + specifier.length }]]),
		resolve: async () => answer,
		environment,
	});
};

test.each(['cloudflare:workers', 'virtual:pages', 'https://example.com/a.js', '/public.js'])(
	'%s is no file and no package, so it is left to the bundler',
	async (specifier) => {
		await expect(check(specifier, null)).resolves.toBeUndefined();
	},
);

test('an import nothing answers is left to Rolldown when there is no Vite', async () => {
	await expect(check('left-padd', null, null)).resolves.toBeUndefined();
	await expect(check('left-padd', null)).rejects.toThrow('MARKLESS_IMPORT_NOT_FOUND');
});

test('an external import and one a plugin named itself are not refused', async () => {
	await expect(check('left-padd', { id: 'left-padd', external: true })).resolves.toBeUndefined();
	await expect(check('made', { id: '\0made' })).resolves.toBeUndefined();
});

test('a path the resolver is not sure of is refused only when no plugin loaded it', async () => {
	const made = join(root, 'made/page.ts');
	await check('~/made/page.ts', { id: made });
	await expect(refuseMissingLoad(`${made}?markless-symbols`, () => true)).resolves.toBeNull();
	await expect(refuseMissingLoad(join(root, 'made/other.ts'), isStoredFile)).resolves.toBeNull();
	await expect(refuseMissingLoad(`${made}?markless-symbols`, isStoredFile)).rejects.toThrow('"~/made/page.ts"');
});
