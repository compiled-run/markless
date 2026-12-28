import type { CompilerDiagnostic, SourceSpan } from '@markless/compiler';
import { isMarklessSourceFile, MARKLESS_SOURCE_ENDINGS } from '@markless/compiler/source-files';
import { dirname, resolve } from 'pathe';
import { MarklessCompileError } from '../dev-error/index.ts';
import { type ListFiles, nearestImport } from '../nearest-file.ts';
import { throwIfBlocked } from '../transform.ts';
import { isRelativeImport, pathname } from '../virtual-ids.ts';

type Importer = {
	/** The importing file and its text. */
	readonly filename: string;
	readonly source: string;
	readonly root?: string;
	readonly listFiles: ListFiles;
	/** Whether a file is stored there; far cheaper to ask than `resolve`, which goes through every plugin. */
	readonly isFile: (path: string) => boolean;
	/** Where the bundler finds what this file imports, or nothing. */
	readonly resolve: (specifier: string) => Promise<unknown>;
};

// The files each refused importer waits for. Such a module has no finished compile that would name them.
const awaitedFiles = new Map<string, readonly string[]>();

/** Whether a file made just now is one that a refused import led to, with its ending or without. */
export function endsWaitForFile(file: string): boolean {
	return [...awaitedFiles.values()]
		.flat()
		.some(
			(path) =>
				file.startsWith(path) && /^(?:(?:\/index)?\.\w+)?$/.test(file.slice(path.length)),
		);
}

/** Stops at an import or a re-export of a project file that is not there, before a load of it fails without naming who asked. */
export async function throwMissingImports(
	importer: Importer & {
		readonly specifiers: Iterable<string>;
		/** Where the text names each specifier that is loaded when it runs; asked only when one leads nowhere. */
		readonly spans: () => ReadonlyMap<string, SourceSpan>;
		/** The file whose compile stops here, when that is not the importing file itself. */
		readonly compiling?: string;
	},
): Promise<void> {
	const { filename, source, isFile, compiling = filename } = importer;
	// The disk says nothing about the neighbours of a file it does not hold.
	if (!isFile(filename)) return;
	const relative = [...new Set(importer.specifiers)].filter(isRelativeImport);
	const found = await Promise.all(
		relative.map(
			async (specifier) =>
				isFile(resolve(dirname(filename), pathname(specifier))) ||
				Boolean(await importer.resolve(specifier)),
		),
	);
	const unfound = relative.filter((_, index) => !found[index]);
	const spans = unfound.length > 0 ? importer.spans() : new Map<string, SourceSpan>();
	// A name used only as a type is dropped with its import, so nothing asks for the file.
	const missing = unfound.filter((specifier) => spans.has(specifier));
	if (missing.length === 0) {
		awaitedFiles.delete(compiling);
		return;
	}
	awaitedFiles.set(
		compiling,
		missing.map((specifier) => resolve(dirname(filename), pathname(specifier))),
	);
	await throwIfBlocked(
		{ filename, source },
		await Promise.all(
			missing.map(async (specifier): Promise<CompilerDiagnostic> => ({
				code: MISSING_IMPORT_CODE,
				severity: 'error',
				phase: 'semantic-graph',
				title: 'An import leads to no file',
				message: `The import ${JSON.stringify(specifier)} leads to no file.`,
				why: `There is no file ${resolve(dirname(filename), pathname(specifier))}.`,
				primarySpan: spans.get(specifier),
				suggestions: [{ message: await suggestion(importer, specifier) }],
				docsUrl: 'https://markless.dev/errors/MARKLESS_IMPORT_NOT_FOUND',
			})),
		),
	);
}

const MISSING_IMPORT_CODE = 'MARKLESS_IMPORT_NOT_FOUND';

export const isMissingImport = (error: unknown): boolean =>
	error instanceof MarklessCompileError &&
	error.payload.diagnostics.some(({ code }) => code === MISSING_IMPORT_CODE);

async function suggestion(
	{ filename, root, listFiles, isFile }: Importer,
	specifier: string,
): Promise<string> {
	const ending = MARKLESS_SOURCE_ENDINGS.find((candidate) =>
		isFile(resolve(dirname(filename), `${specifier}${candidate}`)),
	);
	if (ending)
		return `Write ${JSON.stringify(`${specifier}${ending}`)}: an import of a ${ending} file needs the ending.`;
	const written = pathname(specifier);
	const near = await nearestImport(listFiles, filename, written, root);
	if (!near)
		return 'Create the file, or correct the path. No file in the project has a name like it.';
	const endingLeftOut = isMarklessSourceFile(near) && !/\.\w+$/.test(written);
	return `Did you mean ${JSON.stringify(near)}?${endingLeftOut ? ' An import of a .tsui file needs the ending.' : ''}`;
}
