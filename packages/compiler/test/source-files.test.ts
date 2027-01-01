import { expect, test } from 'vitest';
import { ContentMapper } from '../src/content-mapper/mapper.ts';
import { compileTsrxModule } from '../src/index.ts';
import {
	isMarklessSourceFile,
	MARKLESS_SOURCE_ENDINGS,
	MARKLESS_SOURCE_ID,
	refuseOldEnding,
	withoutMarklessEnding,
} from '../src/source-files.ts';

test.each([...MARKLESS_SOURCE_ENDINGS])(
	'a %s file is a Markless source, by path and by module id',
	(ending) => {
		expect(isMarklessSourceFile(`pages/index${ending}`)).toBe(true);
		expect(isMarklessSourceFile(`pages/index${ending}?import`)).toBe(false);
		expect(MARKLESS_SOURCE_ID.test(`/app/pages/index${ending}?markless-symbols`)).toBe(true);
		expect(MARKLESS_SOURCE_ID.test(`/app/pages/index${ending}.ts`)).toBe(false);
		expect(withoutMarklessEnding(`orders/[id]${ending}`)).toBe('orders/[id]');
	},
);

test('other files are not', () => {
	for (const path of ['a.ts', 'a.tsx', 'a.mdx', 'tsui', 'a.tsuix', 'a.tsrx', 'a-tsui']) {
		expect(isMarklessSourceFile(path)).toBe(false);
		expect(MARKLESS_SOURCE_ID.test(path)).toBe(false);
		expect(withoutMarklessEnding(path)).toBe(path);
	}
});

test('a .tsrx file is refused with the command that renames it', async () => {
	const compile = (filename: string) =>
		compileTsrxModule({
			filename,
			source: 'export default function A() @{\n\t<p>a</p>\n}\n',
			symbols: [],
		});
	await expect(compile('/app/a.tsui')).resolves.toBeDefined();
	for (const filename of ['/app/a.tsrx', '/app/a.tsrx?import'])
		await expect(compile(filename)).rejects.toThrow(
			"MARKLESS_TSRX_FILE_UNSUPPORTED: /app/a.tsrx ends in .tsrx, which Markless does not read. Rename the project's files with: npx create-markless upgrade tsui",
		);
});

test.each([
	['/app/node_modules/@markless/ui/dist/button.tsrx', '@markless/ui'],
	['/app/node_modules/.pnpm/notices@1.0.0/node_modules/notices/a.tsrx', 'notices'],
	['C:\\app\\node_modules\\notices\\a.tsrx', 'notices'],
])('a .tsrx file of an installed package names the package to update: %s', (path, owner) => {
	expect(() => refuseOldEnding(path)).toThrow(
		`MARKLESS_TSRX_FILE_UNSUPPORTED: ${path} ends in .tsrx, which Markless does not read. The file belongs to the installed package ${owner}: update ${owner} to a version with .tsui files`,
	);
});

test('the type checker reports a .tsrx file with the same words', async () => {
	const noFiles = { list: () => [], read: () => undefined, stamp: () => undefined };
	const { diagnostics } = await new ContentMapper(noFiles).transform(
		'/app/a.tsrx',
		'<p>a</p>',
		'a',
	);
	expect(diagnostics).toHaveLength(1);
	expect(diagnostics![0]!.messageText).toMatch(/^MARKLESS_TSRX_FILE_UNSUPPORTED: \/app\/a\.tsrx/);
});
