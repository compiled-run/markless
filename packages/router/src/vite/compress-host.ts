// The build's one use of the host's own features: brotli below its highest quality, which the web's CompressionStream cannot ask for.
// Leaving this to Nitro writes the same bytes, but it starts every file at once and holds all of them in memory.
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { brotliCompress, constants, gzip } from 'node:zlib';
import { promisify } from 'node:util';
import mime from 'mime';
import { join } from 'pathe';

const COPIES = ['.gz', '.br', '.zst'];

// Smaller files are not worth a second request header; Nitro's limit.
const SMALLEST = 1024;

// The types Nitro compresses, less those no file name stands for.
const COMPRESSED_TYPES = new Set([
	'application/dash+xml',
	'application/json',
	'application/pdf',
	'application/pkcs7-mime',
	'application/rss+xml',
	'application/vnd.apple.mpegurl',
	'application/vnd.mapbox-vector-tile',
	'application/vnd.ms-fontobject',
	'application/wasm',
	'application/x-perl',
	'application/xhtml+xml',
	'application/xml',
	'font/otf',
	'font/ttf',
	'image/svg+xml',
	'text/css',
	'text/csv',
	'text/html',
	'text/javascript',
	'text/plain',
	'text/richtext',
	'text/tab-separated-values',
	'text/x-component',
	'text/x-java-source',
]);

const gzipped = promisify(gzip);
const brotlied = promisify(brotliCompress);

/** Writes a gzip and a brotli copy beside every file in the folder that has none, as many files at a time as there are cores. */
export async function writeCompressedCopies(folder: string, brotliQuality: number): Promise<void> {
	const entries = await readdir(folder, { recursive: true, withFileTypes: true });
	const files = entries
		.filter((entry) => !entry.isDirectory())
		.map((entry) => join(entry.parentPath, entry.name));
	const present = new Set(files);
	const waiting = files
		.filter((file) => !COPIES.some((copy) => file.endsWith(copy)) && !file.endsWith('.map'))
		.filter((file) => !present.has(`${file}.gz`) && !present.has(`${file}.br`))
		.values();
	const compressInTurn = async () => {
		for (const file of waiting) await writeCopies(file, brotliQuality);
	};
	await Promise.all(Array.from({ length: navigator.hardwareConcurrency }, compressInTurn));
}

async function writeCopies(file: string, brotliQuality: number): Promise<void> {
	const type = mime.getType(file) ?? 'text/plain';
	if (!COMPRESSED_TYPES.has(type) || (await stat(file)).size < SMALLEST) return;
	const bytes = await readFile(file);
	const params = {
		[constants.BROTLI_PARAM_MODE]: /text|javascript|json|xml/.test(type)
			? constants.BROTLI_MODE_TEXT
			: constants.BROTLI_MODE_GENERIC,
		[constants.BROTLI_PARAM_QUALITY]: brotliQuality,
		[constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
	};
	await Promise.all([
		gzipped(bytes).then((copy) => writeFile(`${file}.gz`, copy)),
		brotlied(bytes, { params }).then((copy) => writeFile(`${file}.br`, copy)),
	]);
}
