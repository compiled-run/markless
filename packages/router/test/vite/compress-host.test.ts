import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { brotliCompress, BrotliOptions, CompressCallback, InputType } from 'node:zlib';
import { copyPublicAssets } from 'nitro/builder';
import type { Nitro } from 'nitro/types';
import { dirname, join } from 'pathe';
import { expect, test, vi } from 'vitest';
import { writeCompressedCopies } from '../../src/vite/compress-host.ts';
import { PUBLIC_BROTLI_QUALITY } from '../../src/vite/nitro-compressed-assets.ts';

// With `together` set, each brotli is held until that many run; then one more has time to start before they go on.
const brotlis = vi.hoisted(() => ({ running: 0, most: 0, together: 0, held: [] as (() => void)[] }));
vi.mock('node:zlib', async (original) => {
	const zlib = await original<{ brotliCompress: typeof brotliCompress }>();
	return {
		...zlib,
		brotliCompress: (bytes: InputType, options: BrotliOptions, done: CompressCallback) => {
			brotlis.most = Math.max(brotlis.most, ++brotlis.running);
			const compress = () =>
				zlib.brotliCompress(bytes, options, (error, copy) => {
					brotlis.running--;
					done(error, copy);
				});
			if (brotlis.most > brotlis.together) return compress();
			if (brotlis.held.push(compress) === brotlis.together)
				setTimeout(() => {
					for (const go of brotlis.held.splice(0)) go();
				}, 50);
		},
	};
});

test('the copies are the ones Nitro writes itself, for every kind of file', async () => {
	const ours = await mkdtemp(join(tmpdir(), 'markless-copies-'));
	const nitros = `${ours}-nitro`;
	const long = 'a line of text that repeats, 0123456789\n'.repeat(60);
	const names = [
		'app.js',
		'app.mjs',
		'app.js.map',
		'style.css',
		'icon.svg',
		'data.json',
		'list.csv',
		'feed.xml',
		'feed.rss',
		'page.html',
		'paper.pdf',
		'code.wasm',
		'font.ttf',
		'font.otf',
		'font.eot',
		'font.woff2',
		'photo.png',
		'photo.jpg',
		'film.mp4',
		'site.webmanifest',
		'notes.md',
		'notes.txt',
		'conf.yaml',
		'archive.zip',
		'robots',
		'.hidden',
		'odd.unknownkind',
		'UPPER.JS',
		'code.ts',
		'deep/er/icon.svg',
		'already.js',
		'already.js.gz',
		'lone.br',
	];
	try {
		for (const name of names) {
			await mkdir(dirname(join(ours, name)), { recursive: true });
			await writeFile(join(ours, name), long + name);
		}
		await writeFile(join(ours, 'small.js'), 'x'.repeat(1023));
		await writeFile(join(ours, 'just.js'), 'x'.repeat(1024));
		// Several times the encoder's window, so how the input reaches it would show.
		await writeFile(
			join(ours, 'big.js'),
			Array.from({ length: 200_000 }, (_, n) => `v${(n * 7919) % 100_003};`).join(''),
		);
		await cp(ours, nitros, { recursive: true });

		await writeCompressedCopies(ours, PUBLIC_BROTLI_QUALITY);
		await copyPublicAssets({
			options: {
				publicAssets: [],
				output: { publicDir: nitros },
				compressPublicAssets: { gzip: true, brotli: { quality: PUBLIC_BROTLI_QUALITY } },
			},
			logger: { success() {} },
		} as unknown as Nitro);

		const files = async (folder: string) => (await readdir(folder, { recursive: true })).sort();
		const written = await files(ours);
		expect(written).toEqual(await files(nitros));
		expect(written).toContain('odd.unknownkind.br');
		for (const file of written.filter((name) => /\.(gz|br)$/.test(name)))
			expect(
				(await readFile(join(ours, file))).equals(await readFile(join(nitros, file))),
				file,
			).toBe(true);
	} finally {
		for (const folder of [ours, nitros]) await rm(folder, { recursive: true, force: true });
	}
});

test('no more files are compressed at once than the machine has cores', async () => {
	const folder = await mkdtemp(join(tmpdir(), 'markless-at-once-'));
	const cores = vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(3);
	Object.assign(brotlis, { most: 0, together: 3 });
	try {
		// A multiple of three, so every group fills up.
		for (let n = 0; n < 9; n++) await writeFile(join(folder, `${n}.js`), 'x'.repeat(2048));
		await writeCompressedCopies(folder, PUBLIC_BROTLI_QUALITY);
		expect(brotlis.most).toBe(3);
		expect((await readdir(folder)).length).toBe(27);
	} finally {
		cores.mockRestore();
		brotlis.together = 0;
		await rm(folder, { recursive: true, force: true });
	}
});
