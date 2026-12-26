import { readFile, readdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { join } from 'pathe';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';

export type StartWeight = {
	/** Compressed size of every script a page's own HTML asks for at start, by page. */
	readonly pages: Readonly<Record<string, number>>;
	/** Compressed size of all browser scripts of the build, each on its own. */
	readonly everything: number;
	/** The Markless modules in the start files of each page, with their sizes before minifying. */
	readonly modules: Readonly<Record<string, Readonly<Record<string, number>>>>;
};

type Attribution = {
	readonly chunks: Readonly<
		Record<string, { readonly modules: ReadonlyArray<readonly [string, string, number]> }>
	>;
};

const compressed = (code: Buffer) => gzipSync(code).length;

/** What the built app in `app` loads at start on each of `paths`, read from the pages its own server answers with. */
export async function startWeight(app: string, paths: readonly string[]): Promise<StartWeight> {
	const publicDir = join(app, '.output/public');
	const scripts = (await readdir(publicDir, { recursive: true })).filter((file) =>
		file.endsWith('.js'),
	);
	const sizes = await Promise.all(
		scripts.map(async (file) => compressed(await readFile(join(publicDir, file)))),
	);
	const attribution = JSON.parse(
		await readFile(join(app, '.output/markless/build/byte-attribution.json'), 'utf8'),
	) as Attribution;
	const pages: Record<string, number> = {};
	const modules: Record<string, Record<string, number>> = {};
	const server = await startBuiltServer(join(app, '.output/server/index.mjs'), { cwd: app });
	try {
		for (const path of paths) {
			const html = await (await fetch(`${server.origin}${path}`)).text();
			const files = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map(
				(match) => match[1]!,
			);
			if (files.length === 0)
				throw new Error(`${path} asks for no script at start:\n${html.slice(0, 2_000)}`);
			pages[path] = 0;
			const held: Record<string, number> = (modules[path] = {});
			for (const file of files) {
				pages[path] += compressed(
					Buffer.from(await (await fetch(new URL(file, server.origin))).arrayBuffer()),
				);
				for (const [category, name, bytes] of attribution.chunks[file.split('/').at(-1)!]
					?.modules ?? [])
					if (category === 'runtime') held[name] = (held[name] ?? 0) + bytes;
			}
		}
	} finally {
		await server.close();
	}
	return { pages, everything: sizes.reduce((sum, size) => sum + size, 0), modules };
}
