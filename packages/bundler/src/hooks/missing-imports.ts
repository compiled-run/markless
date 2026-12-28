import type { CompilerDiagnostic, SourceSpan } from '@markless/compiler';
import { isMarklessSourceFile, MARKLESS_SOURCE_ENDINGS } from '@markless/compiler/source-files';
import { basename, dirname, isAbsolute, relative, resolve } from 'pathe';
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
	readonly resolve: (specifier: string) => Promise<ResolverAnswer>;
	/** Set under Vite, which stops at an import nothing answers; Rolldown alone leaves such an import to the page. */
	readonly environment?: unknown;
};

type ResolverAnswer =
	| {
			readonly id: string;
			readonly external?: unknown;
			readonly meta?: object;
	  }
	| string
	| null
	| undefined;

/** An import that leads nowhere, and the file it stands for when the resolver says which. */
type Unfound = { readonly specifier: string; readonly path?: string };

// In a build the resolver answers an alias with a path and no word on whether anything is there: a plugin may still serve
// it. So each such path keeps its refusal until its load, by when every plugin before has passed on it.
const refusals = new Map<string, () => Promise<void>>();

/** Stops the load of a file that is not there and that no plugin served, naming the import that led to it. */
export async function refuseMissingLoad(id: string, isFile: (path: string) => boolean): Promise<null> {
	const path = refusals.size > 0 ? pathname(id) : '';
	if (path && refusals.has(path) && !isFile(path)) await refusals.get(path)!();
	return null;
}

// The files each refused importer waits for: a path, or a name nothing answered, as it was written. Such a module has no
// finished compile that would name them.
const awaitedFiles = new Map<string, readonly string[]>();

/** Whether a file made just now is one that a refused import led to, with its ending or without. */
export function endsWaitForFile(file: string): boolean {
	return [...awaitedFiles.values()]
		.flat()
		.some((awaited) => {
			// Such a name may be an alias of the new file's folder, so its last part is all there is to go by.
			const at = isAbsolute(awaited) ? 0 : file.lastIndexOf(`/${basename(awaited)}`) + 1;
			const path = isAbsolute(awaited) ? awaited : basename(awaited);
			return file.startsWith(path, at) && /^(?:(?:\/index)?\.\w+)?$/.test(file.slice(at + path.length));
		});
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
	const { filename, isFile, compiling = filename } = importer;
	// The disk says nothing about the neighbours of a file it does not hold.
	if (!isFile(filename)) return;
	const looked = await Promise.all(
		[...new Set(importer.specifiers)].map((specifier) => lookUp(importer, specifier)),
	);
	const unfound = looked.filter((each) => each !== undefined);
	const spans = unfound.length > 0 ? importer.spans() : new Map<string, SourceSpan>();
	// A name used only as a type is dropped with its import, so nothing asks for the file.
	const loaded = unfound.filter(({ specifier }) => spans.has(specifier));
	for (const each of loaded)
		if (each.undecided) refusals.set(each.path!, () => refuse(importer, [each], spans));
	const missing = loaded.filter(({ undecided }) => !undecided);
	if (missing.length === 0) {
		awaitedFiles.delete(compiling);
		return;
	}
	awaitedFiles.set(
		compiling,
		missing.map(({ specifier, path }) => path ?? specifier),
	);
	await refuse(importer, missing, spans);
}

// Neither a file nor a package: a virtual module, a host's own module, an address, a public file. And Markless's own
// packages, which most files import and without which nothing here would run.
const NOT_ASKED = /^(?:[\w+.-]+:|[/\0]|@markless\/)/;

async function lookUp(
	{ filename, isFile, resolve: ask, environment }: Importer,
	specifier: string,
): Promise<(Unfound & { readonly undecided?: true }) | undefined> {
	if (isRelativeImport(specifier)) {
		const path = resolve(dirname(filename), pathname(specifier));
		return isFile(path) || (await ask(specifier)) ? undefined : { specifier, path };
	}
	if (!environment || NOT_ASKED.test(specifier)) return undefined;
	const answer = await ask(specifier);
	if (!answer) return { specifier };
	const { id, external }: Exclude<ResolverAnswer, string | null | undefined> =
		typeof answer === 'string' ? { id: answer } : answer;
	const path = pathname(id);
	if (external || !isAbsolute(path) || isFile(path)) return undefined;
	return leadsNowhere(answer) ? { specifier, path } : { specifier, path, undecided: true };
}

/** Whether the answer is the path of an alias that nothing answered: the dev server's Vite marks it so, a build does not. */
export function leadsNowhere(answer: ResolverAnswer): boolean {
	const meta = typeof answer === 'object' ? answer?.meta : undefined;
	const mark = meta && 'vite:alias' in meta ? meta['vite:alias'] : undefined;
	return typeof mark === 'object' && mark !== null && 'noResolved' in mark && mark.noResolved === true;
}

async function refuse(
	importer: Importer,
	missing: readonly Unfound[],
	spans: ReadonlyMap<string, SourceSpan>,
): Promise<void> {
	const { filename, source } = importer;
	await throwIfBlocked(
		{ filename, source },
		await Promise.all(
			missing.map(async ({ specifier, path }): Promise<CompilerDiagnostic> => ({
				code: MISSING_IMPORT_CODE,
				severity: 'error',
				phase: 'semantic-graph',
				title: 'An import leads to no file',
				message: `The import ${JSON.stringify(specifier)} leads to no file.`,
				why: path
					? `There is no file ${path}.`
					: 'It is no installed package, and no alias or tsconfig path leads from it to a file.',
				primarySpan: spans.get(specifier),
				suggestions: [
					{
						message: path
							? await suggestion(importer, specifier, path)
							: 'Correct the import, or install the package it names.',
					},
				],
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
	path: string,
): Promise<string> {
	const ending = MARKLESS_SOURCE_ENDINGS.find((candidate) =>
		isFile(`${path}${candidate}`),
	);
	if (ending)
		return `Write ${JSON.stringify(`${specifier}${ending}`)}: an import of a ${ending} file needs the ending.`;
	const written = isRelativeImport(specifier) ? pathname(specifier) : relative(dirname(filename), path);
	const near = await nearestImport(listFiles, filename, written, root);
	if (!near)
		return 'Create the file, or correct the path. No file in the project has a name like it.';
	const endingLeftOut = isMarklessSourceFile(near) && !/\.\w+$/.test(written);
	return `Did you mean ${JSON.stringify(near)}?${endingLeftOut ? ' An import of a .tsui file needs the ending.' : ''}`;
}
