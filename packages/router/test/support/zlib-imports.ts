import { readdir, readFile } from 'node:fs/promises';
import { join } from 'pathe';
import { expect } from 'vitest';

/** The scripts of a built server that import node:zlib, which only a Node server may. */
export async function filesImportingZlib(serverDir: string): Promise<string[]> {
	const files = (await readdir(serverDir, { recursive: true })).filter((file) =>
		/\.m?js$/.test(file),
	);
	expect(files.length).toBeGreaterThan(0);
	const importing: string[] = [];
	for (const file of files)
		if (/['"](?:node:)?zlib['"]/.test(await readFile(join(serverDir, file), 'utf8')))
			importing.push(file);
	return importing;
}
