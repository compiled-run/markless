import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { runtimeSizeReport } from '../test-support/runtime-size.ts';

async function sizeWithImports(names: readonly string[], extra = ''): Promise<number> {
	const dist = await mkdtemp(join(tmpdir(), 'runtime-size-'));
	try {
		await mkdir(join(dist, 'build'));
		for (const name of names) await writeFile(join(dist, 'build', name), 'export {};');
		await writeFile(
			join(dist, 'build', 'chunk-mainmain.js'),
			`${names.map((name) => `import"./${name}";`).join('')}throw"RuntimeResumeError";${extra}`,
		);
		return (await runtimeSizeReport({ dist })).largestRuntimeChunk!.gzipBytes;
	} finally {
		await rm(dist, { recursive: true, force: true });
	}
}

test('a chunk keeps its size when the files it imports get other names', async () => {
	const measured = await sizeWithImports(['chunk-Xk29dQz_.js', 'chunk-7bRw-1Lc.js', 'chunk-pV0sTe8H.js']);
	expect(await sizeWithImports(['chunk-aaaaaaaa.js', 'chunk-aaaaaaab.js', 'chunk-aaaaaaac.js'])).toBe(measured);
	expect(await sizeWithImports(['chunk-zzzzzzz1.js', 'chunk-mmmmmm-2.js', 'chunk--8vehTcN.js'])).toBe(measured);
});

test('a chunk grows by what is added to it', async () => {
	const names = ['chunk-Xk29dQz_.js', 'chunk-7bRw-1Lc.js'];
	expect(await sizeWithImports(names, 'export const added = 1;')).toBeGreaterThan(await sizeWithImports(names));
});
