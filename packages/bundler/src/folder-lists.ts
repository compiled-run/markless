// `files<Post>('./posts')` becomes the list it stands for, before anything reads the module that calls it.
import { analyzeModule, type CompilerDiagnostic } from '@markless/compiler';
import { type FrontmatterProblem, type FrontmatterValue, readFrontmatter } from '@markless/compiler/frontmatter';
import type { ImportDeclaration, Node, SourceFile } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { basename, dirname, extname, isAbsolute, join, resolve } from 'pathe';
import { RolldownMagicString } from 'rolldown';
import { folderExists, listFiles } from './build/folder-files.ts';
import { moduleExportName } from './parse-module.ts';
import { throwIfBlocked } from './transform.ts';
import { isRelativeImport } from './virtual-ids.ts';

const CORE = '@markless/core';
const SCRIPT = /\.(?:tsui|[cm]?[jt]sx?)$/;
const CALLING_FILE = /\.(?:ts|tsui)$/;
const LISTED_FILES = ['/*.md', '/*.mdx'];

type FolderCall = {
	readonly node: Node;
	readonly inComponent: boolean;
	readonly folder: string;
	readonly folderNode: Node;
};

/** One file of a listed folder, as the list holds it. */
type ListedFile = { readonly file: string; readonly name: string; readonly literal: string };

type Listing = {
	/** False for a folder that is not there. */
	readonly exists: boolean;
	readonly files: readonly ListedFile[];
	/** What is wrong with the folder, with the text of each file a place leads into. */
	readonly problems: readonly CompilerDiagnostic[];
	readonly texts: ReadonlyMap<string, string>;
};

type FolderListsHost = {
	/** The text of a listed file, as the build's own plugins load it. */
	textOf(context: object, file: string): Promise<string | undefined>;
	/** Where an import of a path written with a `package.json` or `tsconfig.json` name leads. */
	resolve(context: object, path: string, importer: string): Promise<string | undefined>;
};

export type FolderLists = {
	/** The module with each list in place of its call, or null for one that calls nothing. */
	expand(
		context: object,
		file: string,
		code: string,
	): Promise<{ readonly code: string; readonly map: string; readonly listed: readonly string[] } | null>;
	/** The files whose lists hold this one, or would. */
	callersOf(file: string): readonly string[];
	/** Drops what was read of a folder after a change to a file in it. */
	changed(file: string): void;
};

export function createFolderLists(host: FolderListsHost): FolderLists {
	const listings = new Map<string, Promise<Listing>>();
	const callers = new Map<string, Set<string>>();

	const listingOf = (context: object, folder: string) => {
		const known = listings.get(folder);
		if (known) return known;
		const listing = readFolder(folder, (file) => host.textOf(context, file));
		listings.set(folder, listing);
		// A folder that is not there can be made without a word about any file in it.
		listing.then(
			({ exists }) => exists || listings.delete(folder),
			() => listings.delete(folder),
		);
		return listing;
	};
	const callersOf = (file: string) =>
		/\.mdx?$/.test(file)
			? [...callers].flatMap(([caller, folders]) => (folders.has(dirname(file)) ? [caller] : []))
			: [];

	return {
		callersOf,
		changed(file) {
			listings.delete(dirname(file));
		},
		async expand(context, file, code) {
			if (!SCRIPT.test(file) || !code.includes(CORE) || !code.includes('files')) return null;
			const parsed = analyzeModule(code, { path: file });
			// The stage that compiles the module reports what does not parse.
			if (parsed.diagnostics.some(({ severity }) => severity === 'error')) return null;
			const { calls, problems, declarations } = folderCalls(parsed, file);
			if (problems.length) await throwIfBlocked({ filename: file, source: code }, problems);
			if (calls.length === 0) {
				callers.delete(file);
				return null;
			}
			const folders = await Promise.all(
				calls.map((call) => locate(call.folder, file, (path) => host.resolve(context, path, file))),
			);
			callers.set(file, new Set(folders.filter((folder) => folder !== undefined)));
			const output = new RolldownMagicString(code);
			const listed = new Set<string>();
			const shared = new Map<string, string>();
			for (const [index, call] of calls.entries()) {
				const folder = folders[index];
				const listing = folder === undefined ? undefined : await listingOf(context, folder);
				if (!listing?.exists)
					await throwIfBlocked({ filename: file, source: code }, [notThere(call, file, folder)]);
				const { files, problems: unreadable, texts } = listing!;
				await throwIfBlocked(
					{ filename: file, source: code, textOf: async (each) => texts.get(each) },
					unreadable.map((problem) => ({
						...problem,
						primarySpan: problem.primarySpan ?? { filename: file, ...spanOf(call.node) },
					})),
				);
				for (const each of files) listed.add(each.file);
				const { start, end } = call.node;
				let list = `[${files.map(({ literal }) => literal).join(',')}]`;
				if (call.inComponent) {
					// Made once for the module, not once for each render.
					const name = shared.get(folder!) ?? unusedName(parsed, shared.size);
					if (!shared.has(folder!)) output.append(`\nconst ${name} = ${list};`);
					shared.set(folder!, name);
					list = name;
				}
				output.overwrite(
					start,
					end,
					`${startsStatement(parsed, call.node) ? ';' : ''}${list}${linesOf(code, start, end)}`,
				);
			}
			for (const declaration of declarations) {
				const { start, end } = declaration;
				output.overwrite(start, end, withoutFiles(code, declaration) + linesOf(code, start, end));
			}
			return {
				code: output.toString(),
				map: output.generateMap({ hires: true, includeContent: true, source: file }).toString(),
				listed: [...listed],
			};
		},
	};
}

/** The calls of `files` from `@markless/core` in a module, by the analyzer's import bindings, and what is wrong with any. */
function folderCalls(file: SourceFile, filename: string) {
	const calls: FolderCall[] = [];
	const problems: CompilerDiagnostic[] = [];
	const declarations = new Set<ImportDeclaration>();
	for (const imported of file.imports) {
		if (imported.specifier !== CORE || imported.typeOnly || !imported.local) continue;
		const whole = imported.kind === 'namespace';
		if (!whole && !(imported.kind === 'named' && imported.name === 'files')) continue;
		const declaration = file.parentOf(imported.node);
		if (!whole && declaration?.type === 'ImportDeclaration') declarations.add(declaration);
		for (const { node, inTypePosition } of imported.local.references) {
			if (inTypePosition) continue;
			const named = whole ? memberNamedFiles(file, node) : node;
			if (!named) continue;
			let target: Node = named;
			let above = file.parentOf(target);
			while (is.Wrapper(above)) {
				target = above;
				above = file.parentOf(target);
			}
			const called = above?.type === 'CallExpression' && above.callee === target ? above : undefined;
			const place = called && CALLING_FILE.test(filename) ? placeOf(file, called) : undefined;
			if (!called || !place) {
				problems.push(wrongPlace(filename, named));
				continue;
			}
			const [folder, ...rest] = called.arguments;
			if (!folder || rest.length > 0 || !is.StringLiteral(folder)) {
				problems.push(noFolderText(filename, folder ?? called));
				continue;
			}
			calls.push({
				node: called,
				inComponent: place === 'component',
				folder: folder.value,
				folderNode: folder,
			});
		}
	}
	return { calls, problems, declarations };
}

/** Code that runs once when its file loads, or the body of a component and the markup it returns. */
function placeOf(file: SourceFile, call: Node): 'file' | 'component' | undefined {
	const scope = file.scopeOf(call);
	if (scope === file.rootScope) return 'file';
	const body = scope.node;
	const component = body.type === 'JSXCodeBlock' ? file.parentOf(body) : null;
	return component && is.Function(component) && file.scopeOf(component).parent === file.rootScope ? 'component' : undefined;
}

function unusedName(file: SourceFile, index: number): string {
	const taken = new Set([...file.bindings, ...file.references].map(({ name }) => name));
	let name = `__marklessFiles${index}`;
	while (taken.has(name)) name += '_';
	return name;
}

function memberNamedFiles(file: SourceFile, node: Node): Node | undefined {
	const member = file.parentOf(node);
	if (member?.type !== 'MemberExpression' || member.object !== node) return undefined;
	const { property } = member;
	const name =
		!member.computed && property.type === 'Identifier'
			? property.name
			: is.StringLiteral(property)
				? property.value
				: undefined;
	return name === 'files' ? member : undefined;
}

async function locate(
	folder: string,
	importer: string,
	resolvePath: (path: string) => Promise<string | undefined>,
): Promise<string | undefined> {
	if (isRelativeImport(folder)) return resolve(dirname(importer), folder);
	if (isAbsolute(folder)) return undefined;
	// A resolver answers for files, so it is asked for a pattern of them, as Vite asks for its own globs.
	const found = await resolvePath(`${folder.replace(/\/+$/, '')}/*.md`);
	return found && isAbsolute(found) ? dirname(found) : undefined;
}

async function readFolder(
	folder: string,
	textOf: (file: string) => Promise<string | undefined>,
): Promise<Listing> {
	const found = await listFiles(folder, LISTED_FILES);
	const problems: CompilerDiagnostic[] = [];
	const texts = new Map<string, string>();
	const byName = new Map<string, ListedFile>();
	const read = await Promise.all(
		found.map(async (path) => {
			const file = join(folder, path);
			return { file, text: await textOf(file) };
		}),
	);
	for (const { file, text } of read) {
		if (text === undefined) continue;
		const name = basename(file, extname(file));
		const twin = byName.get(name);
		if (twin) problems.push(sameName(twin.file, file));
		const details = readFrontmatter(text);
		if (details?.problem) {
			texts.set(file, text);
			problems.push(unreadableDetails(file, details.problem));
		}
		byName.set(name, {
			file,
			name,
			literal: `{name:${JSON.stringify(name)},frontmatter:${literalOf(details?.values ?? {})}}`,
		});
	}
	return {
		exists: found.length > 0 || (await folderExists(folder)),
		files: [...byName.values()].sort((left, right) => (left.name < right.name ? -1 : 1)),
		problems,
		texts,
	};
}

/** The value as source text: JSON, and the two things YAML can say that JSON cannot. */
function literalOf(value: FrontmatterValue): string {
	if (typeof value === 'number') return Object.is(value, -0) ? '-0' : String(value);
	if (typeof value !== 'object' || value === null) return JSON.stringify(value);
	if (isList(value)) return `[${value.map(literalOf).join(',')}]`;
	return `{${Object.entries(value)
		// Written plainly, this one name would set the object's prototype.
		.map(([name, each]) => `${name === '__proto__' ? '["__proto__"]' : JSON.stringify(name)}:${literalOf(each)}`)
		.join(',')}}`;
}

const isList = (value: FrontmatterValue): value is readonly FrontmatterValue[] => Array.isArray(value);

/** Line breaks as many as the replaced text had, so every later line keeps its number. */
function linesOf(code: string, start: number, end: number): string {
	return '\n'.repeat(code.slice(start, end).split('\n').length - 1);
}

// A list at the start of a statement would read as an index into the line above it.
function startsStatement(file: SourceFile, node: Node): boolean {
	for (const above of file.ancestors(node))
		if (above.type === 'ExpressionStatement') return above.start === node.start;
	return false;
}

function withoutFiles(code: string, { specifiers, source }: ImportDeclaration): string {
	const kept = specifiers.filter(
		(each) => each.type !== 'ImportSpecifier' || moduleExportName(each.imported) !== 'files',
	);
	if (kept.length === 0) return '';
	const textOf = (each: Node) => code.slice(each.start, each.end);
	const braced = kept.filter((each) => each.type === 'ImportSpecifier').map(textOf);
	const others = kept.filter((each) => each.type !== 'ImportSpecifier').map(textOf);
	const names = [...others, ...(braced.length ? [`{ ${braced.join(', ')} }`] : [])];
	return `import ${names.join(', ')} from ${textOf(source)};`;
}

const spanOf = ({ start, end }: Node) => ({ start, end });

const refusal = (diagnostic: Omit<CompilerDiagnostic, 'severity' | 'phase' | 'docsUrl'>): CompilerDiagnostic => ({
	severity: 'error',
	phase: 'semantic-graph',
	docsUrl: `https://markless.dev/errors/${diagnostic.code}`,
	...diagnostic,
});

const wrongPlace = (filename: string, node: Node) =>
	refusal({
		code: 'MARKLESS_FILES_CALL_PLACE',
		title: 'files() is called where the build cannot read it',
		message:
			'Call files() in the body of a component, or at the top level of a .ts or .tsui file.',
		why: 'The build reads the folder once, before the app runs, so the call cannot be in a handler, a computed, a loop, a block or another function.',
		primarySpan: { filename, ...spanOf(node) },
		suggestions: [
			{
				message:
					"Write `const posts = files<Post>('./posts');` as a line of its own in the component, and use `posts` here.",
			},
		],
	});

const noFolderText = (filename: string, node: Node) =>
	refusal({
		code: 'MARKLESS_FILES_FOLDER_NOT_TEXT',
		title: 'The folder of files() is not written out',
		message: "Write the folder as text in quotes: files<Post>('./posts').",
		why: 'The build reads the folder before the app runs, so it cannot wait for a variable or work out a value.',
		primarySpan: { filename, ...spanOf(node) },
		suggestions: [
			{ message: 'Write one call for each folder, with its path in quotes and nothing after it.' },
		],
	});

const notThere = (call: FolderCall, filename: string, folder: string | undefined) =>
	refusal({
		code: 'MARKLESS_FILES_FOLDER_NOT_FOUND',
		title: 'The folder of files() does not exist',
		message: `files(${JSON.stringify(call.folder)}) leads to no folder.`,
		why: folder
			? `There is no folder ${folder}.`
			: 'It is no path from this file, and no name in the "imports" of package.json or the "paths" of tsconfig.json.',
		primarySpan: { filename, ...spanOf(call.folderNode) },
		suggestions: [
			{
				message: folder
					? 'Create the folder, or correct the path. It starts from the file that calls files().'
					: 'Start a path from this file with `./` or `../`. For a name from tsconfig.json, set `resolve: { tsconfigPaths: true }` in vite.config.ts.',
			},
		],
	});

const sameName = (first: string, second: string) =>
	refusal({
		code: 'MARKLESS_FILES_SAME_NAME',
		title: 'Two files in a files() folder have the same name',
		message: `${first} and ${second} have the same name.`,
		why: 'The name of an item is the file name without its ending, so these two cannot be told apart.',
		suggestions: [{ message: 'Rename one of them, or delete the one you no longer need.' }],
	});

const unreadableDetails = (filename: string, { message, start, end }: FrontmatterProblem) =>
	refusal({
		code: 'MARKLESS_FILES_DETAILS_UNREADABLE',
		title: 'The details at the top of a file cannot be read',
		message: `The details at the top of ${basename(filename)} cannot be read: ${message}`,
		why: 'They are written in YAML between two lines of `---`.',
		primarySpan: { filename, start, end },
		suggestions: [
			{
				message:
					'Write one `name: value` on each line. Put a value that holds `: ` or starts with a sign like `*` or `@` in quotes.',
			},
		],
	});
