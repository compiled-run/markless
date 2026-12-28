import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
	listFiles,
	readableTextFiles,
	readTextFiles,
	writeFiles,
} from '../src/build/folder-files.ts';

let root = '';

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-folder-files-'));
	await mkdir(join(root, 'real/assets/node_modules'), { recursive: true });
	await writeFile(join(root, 'real/_headers'), '/*\n  x-name: h\u00e9\n');
	await writeFile(join(root, 'real/.hidden'), '');
	await writeFile(join(root, 'real/broken.js'), 'not ( code');
	await writeFile(join(root, "real/assets/it's [a] file.css"), 'a { color: red }\n');
	await writeFile(join(root, 'real/assets/node_modules/x.png'), new Uint8Array([0, 255]));
	await symlink(join(root, 'real'), join(root, 'linked'), 'dir');
});

afterAll(() => rm(root, { recursive: true, force: true }));

test.each(['real', 'linked'])('lists every file below a folder (%s)', async (folder) => {
	expect(await listFiles(join(root, folder))).toEqual([
		'.hidden',
		'_headers',
		"assets/it's [a] file.css",
		'assets/node_modules/x.png',
		'broken.js',
	]);
});

test('a folder that is not there holds no files', async () => {
	expect(await listFiles(join(root, 'nowhere'))).toEqual([]);
});

test.each(['real', 'linked'])('reads each file as it is, whatever it holds (%s)', async (folder) => {
	const files = ['_headers', 'broken.js', "assets/it's [a] file.css", '.hidden'].map((file) =>
		join(root, folder, file),
	);
	const texts = await readTextFiles([...files, join(root, folder, 'nothing.txt')]);
	expect([...texts.keys()].sort()).toEqual([...files].sort());
	for (const file of files) expect(texts.get(file)).toBe(await readFile(file, 'utf8'));
});

test('a folder named from the working directory is listed, read and written like any other', async () => {
	const folder = relative(process.cwd(), join(root, 'near'));
	const file = join(folder, 'build/note.json');
	await writeFiles(folder, new Map([['build/note.json', '{"kept":true}']]));
	expect(await listFiles(folder)).toEqual(['build/note.json']);
	expect([...(await readTextFiles([file]))]).toEqual([[file, '{"kept":true}']]);
});

test('lists what the patterns name, without node_modules and hidden files', async () => {
	const folder = join(root, 'real');
	expect(await listFiles(folder, ['/**/*.{js,css,png}', '/**/.*'])).toEqual([
		"assets/it's [a] file.css",
		'broken.js',
	]);
	expect(await listFiles(folder, ['/**/*.{js,css}', '!/**/assets/**'])).toEqual(['broken.js']);
	expect(await listFiles(join(root, 'nowhere'), ['/**/*.js'])).toEqual([]);
});

test('leaves out a file that is not text and still reads the others', async () => {
	const latin = join(root, 'latin.js');
	const broken = join(root, 'real/broken.js');
	await writeFile(latin, new Uint8Array([0x2f, 0x2f, 0xe9, 0x0a]));
	expect(await readableTextFiles([latin, broken])).toEqual(new Map([[broken, 'not ( code']]));
	await expect(readTextFiles([latin])).rejects.toThrow('latin.js');
});

test('writes text and bytes and leaves the other files of the folder alone', async () => {
	const folder = join(root, 'written');
	await writeFiles(folder, new Map([['kept.txt', 'kept']]));
	await writeFiles(
		folder,
		new Map<string, string | Uint8Array>([
			['_headers', 'one'],
			['build/a.js.br', new Uint8Array([0, 255, 10])],
		]),
	);
	expect(await listFiles(folder)).toEqual(['_headers', 'build/a.js.br', 'kept.txt']);
	expect([...(await readFile(join(folder, 'build/a.js.br')))]).toEqual([0, 255, 10]);
});
