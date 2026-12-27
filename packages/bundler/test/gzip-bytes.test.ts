import { gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { gzipBytes } from '../src/build/gzip-bytes.ts';

test("a text's gzip size is the one zlib gives, whatever its length", async () => {
	const line = 'export const total = rows.reduce((sum, row) => sum + row.price, 0); // é 値\n';
	for (const text of ['', 'a', line, line.repeat(400), line.repeat(40_000)])
		expect(await gzipBytes(text)).toBe(gzipSync(text).length);
});

test("a file's gzip size is the one zlib gives for its bytes", async () => {
	const bytes = Uint8Array.from({ length: 5000 }, (_, index) => (index * index) % 256);
	expect(await gzipBytes(bytes)).toBe(gzipSync(bytes).length);
});
