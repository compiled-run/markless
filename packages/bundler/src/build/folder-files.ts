// Files outside an app's own bundle, reached through Rolldown's glob, loader and writer, so no runtime's file API is used.
import { resolve } from 'pathe';
import { type Plugin, rolldown } from 'rolldown';
import { viteImportGlobPlugin } from 'rolldown/experimental';
import { parseSync } from 'rolldown/utils';

const ENTRY = '\0markless-folder-files';

async function run(entry: string, plugins: Plugin[], writeTo?: string): Promise<void> {
	const build = await rolldown({
		input: ENTRY,
		logLevel: 'silent',
		tsconfig: false,
		treeshake: false,
		// A file keeps the path it was asked for by, not the one a link leads to.
		resolve: { symlinks: false },
		plugins: [
			{
				name: 'markless:folder-files',
				resolveId: (id) => (id === ENTRY ? id : null),
				load: (id) => (id === ENTRY ? entry : null),
			},
			...plugins,
		],
	});
	try {
		await (writeTo === undefined ? build.generate() : build.write({ dir: writeTo }));
	} finally {
		await build.close();
	}
}

/**
 * Every file below a folder, sorted, by its path from there; none when there is no such folder.
 * With Vite glob patterns only what they name, without node_modules and hidden files.
 */
export async function listFiles(folder: string, patterns?: readonly string[]): Promise<string[]> {
	let listed = '';
	const glob = patterns ? JSON.stringify(patterns) : "'/**', { exhaustive: true }";
	await run(`export default import.meta.glob(${glob});`, [
		{ name: 'markless:listed', resolveId: (id) => (id === ENTRY ? null : { id, external: true }) },
		viteImportGlobPlugin({ root: resolve(folder) }),
		{
			name: 'markless:list',
			transform(code, id) {
				if (id === ENTRY) listed = code;
			},
		},
	]);
	const [statement] = parseSync('listed.js', listed).program.body;
	const files =
		statement?.type === 'ExportDefaultDeclaration' &&
		statement.declaration.type === 'CallExpression'
			? statement.declaration.arguments[0]
			: undefined;
	if (files?.type !== 'ObjectExpression')
		throw new Error(`Markless could not list the files in ${folder}.`);
	return files.properties
		.flatMap((file) =>
			file.type === 'Property' && file.key.type === 'Literal'
				? [String(file.key.value).slice(1)]
				: [],
		)
		.sort();
}

/** Whether there is a folder, an empty one included, which no listing tells from none. */
export async function folderExists(folder: string): Promise<boolean> {
	const read = run(`import ${JSON.stringify(folder)};`, [
		{
			name: 'markless:folder',
			resolveId: (id) => (id === folder ? id : null),
			transform: (_text, id) =>
				id === folder ? { code: 'export {};', map: null, moduleType: 'js' } : null,
		},
	]);
	return read.then(
		() => false,
		// The system refuses to read a folder; its numbers 2, 3 and 20 say that the path leads nowhere.
		(error: unknown) => /\(os error (?!(?:2|3|20)\))/.test(String(error)),
	);
}

/** The text of each file there is, by the path it was asked for. */
export async function readTextFiles(files: readonly string[]): Promise<Map<string, string>> {
	const wanted = new Set(files.map((file) => resolve(file)));
	const found = new Map<string, string>();
	if (wanted.size === 0) return found;
	await run([...wanted].map((file) => `import ${JSON.stringify(file)};`).join('\n'), [
		{
			name: 'markless:read',
			async resolveId(id, importer) {
				if (!wanted.has(id)) return null;
				return (
					(await this.resolve(id, importer, { skipSelf: true })) ?? { id, external: true }
				);
			},
			transform(code, id) {
				if (!wanted.has(id)) return null;
				found.set(id, code);
				return { code: 'export {};', map: null, moduleType: 'js' };
			},
		},
	]);
	const texts = new Map<string, string>();
	for (const file of files) {
		const text = found.get(resolve(file));
		if (text !== undefined) texts.set(file, text);
	}
	return texts;
}

/** Like `readTextFiles`, but leaves out a file that is not readable text instead of failing. */
export async function readableTextFiles(
	files: readonly string[],
): Promise<ReadonlyMap<string, string>> {
	try {
		return await readTextFiles(files);
	} catch {
		if (files.length < 2) return new Map();
		const middle = files.length >> 1;
		const halves = [files.slice(0, middle), files.slice(middle)];
		const texts = await Promise.all(halves.map(readableTextFiles));
		return new Map(texts.flatMap((half) => [...half]));
	}
}

/** Writes files into a folder, by their path from there. */
export async function writeFiles(
	folder: string,
	files: ReadonlyMap<string, string | Uint8Array>,
): Promise<void> {
	if (files.size === 0) return;
	await run(
		'export {};',
		[
			{
				name: 'markless:write',
				generateBundle(_output, bundle) {
					for (const fileName of Object.keys(bundle)) delete bundle[fileName];
					for (const [fileName, source] of files)
						this.emitFile({ type: 'asset', fileName, source });
				},
			},
		],
		folder,
	);
}
