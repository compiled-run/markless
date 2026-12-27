import { gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { gzipBytes } from '../src/build/gzip-bytes.ts';

test("a text's gzip size is the one zlib gives, whatever its length", async () => {
	const line = 'export const total = rows.reduce((sum, row) => sum + row.price, 0); // é 値\n';
	for (const text of ['', 'a', line, line.repeat(400), line.repeat(40_000)])
		expect(await gzipBytes(text)).toBe(gzipSync(text).length);
});
