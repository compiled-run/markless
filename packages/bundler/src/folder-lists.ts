// `files<Post>('./posts')` becomes an import of the folder's list, before anything reads the module that calls it.
// One module holds each list: generated code copies what a file declares, and a copied item is not the same object.
import { analyzeModule, type CompilerDiagnostic, itemTags, type ItemTag, markdownGivenDiagnostic } from '@markless/compiler';
import { isMarklessSourceFile } from '@markless/compiler/source-files';
import { detailNamed, type FrontmatterProblem, type FrontmatterValue, readFrontmatter } from '@markless/compiler/frontmatter';
import type { ImportDeclaration, Node, SourceFile } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from 'pathe';
import { RolldownMagicString } from 'rolldown';
import { folderExists, listFiles } from './build/folder-files.ts';
import { moduleExportName } from './parse-module.ts';
import { throwIfBlocked } from './transform.ts';
import { isRelativeImport } from './virtual-ids.ts';

const CORE = '@markless/core';
const SCRIPT = /\.(?:tsui|[cm]?[jt]sx?)$/;
const CALLING_FILE = /\.(?:ts|tsui)$/;
const LISTED_FILES = ['/*.md', '/*.mdx'];
const LIST = 'list';
const LIST_MODULE = 'markless-files.js';

type FolderCall = {
	readonly node: Node;
	readonly folder: string;
	readonly folderNode: Node;
};

type ReadModule = {
	readonly module: SourceFile;
	readonly path: string;
	readonly calls: readonly FolderCall[];
	readonly folders: readonly (string | undefined)[];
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
	/** The text of a file as its author wrote it, with its `files()` calls. */
	authoredTextOf(context: object, file: string): Promise<string | undefined>;
	/** The file an import leads to. */
	importedFile(context: object, specifier: string, importer: string): Promise<string | undefined>;
	/** Where an import of a path written with a `package.json` or `tsconfig.json` name leads. */
	resolve(context: object, path: string, importer: string): Promise<string | undefined>;
};

export type FolderLists = {
	/** The module with an import of each list in place of its call, or null for one that calls nothing. */
	expand(
		context: object,
		file: string,
		code: string,
	): Promise<{ readonly code: string; readonly map: string; readonly listed: readonly string[]; readonly folders: readonly string[] } | null>;
	/** The files whose lists hold this one, or would, and the modules of those lists. */
	readersOf(file: string): readonly string[];
	isListModule(file: string): boolean;
	/** The code of a list's module; undefined for any other path. */
	moduleText(context: object, file: string): Promise<string | undefined>;
	/** Whether the module at this path calls `files`. */
	calls(file: string): boolean;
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
	const callersOf = (folder: string) =>
		[...callers].flatMap(([caller, folders]) => (folders.has(folder) ? [caller] : []));
	const isListModule = (file: string) =>
		isListPath(file) && callersOf(dirname(file)).length > 0;

	/** The tags of a module that draw an item of a folder's list, and the other files that say so. */
	const drawnItems = async (
		context: object,
		file: string,
		code: string,
		own: { readonly calls: readonly FolderCall[]; readonly folders: readonly (string | undefined)[] },
		locateFrom: (importer: string) => (call: FolderCall) => Promise<string | undefined>,
	) => {
		const through = new Map<string, Promise<ReadModule | undefined>>();
		const read = async (path: string): Promise<ReadModule | undefined> => {
			const text = SCRIPT.test(path) ? await host.authoredTextOf(context, path) : undefined;
			if (text === undefined) return undefined;
			const module = analyzeModule(text, { path });
			const { calls } = folderCalls(module, path);
			return { module, path, calls, folders: await Promise.all(calls.map(locateFrom(path))) };
		};
		const modules = new Map<SourceFile, ReadModule>();
		const tags = await itemTags(code, file, {
			listAt(module, node) {
				const { calls, folders } = modules.get(module) ?? own;
				return folders[calls.findIndex((call) => call.node.start === node.start && call.node.end === node.end)];
			},
			async imported(module, specifier) {
				const path = await host.importedFile(context, specifier, modules.get(module)?.path ?? file);
				if (path === undefined) return undefined;
				const reading = through.get(path) ?? read(path);
				through.set(path, reading);
				const found = await reading;
				if (found) modules.set(found.module, found);
				return found?.module;
			},
		});
		return { tags, through: [...through.keys()] };
	};

	return {
		isListModule,
		readersOf(file) {
			const reading = /\.mdx?$/.test(file) ? callersOf(dirname(file)) : [];
			return reading.length > 0 ? [listModule(dirname(file)), ...reading] : [];
		},
		async moduleText(context, file) {
			if (!isListModule(file)) return undefined;
			const { files } = await listingOf(context, dirname(file));
			return `export const ${LIST} = [${files.map(({ literal }) => literal).join(',')}];\n`;
		},
		calls: (file) => callers.has(file),
		changed(file) {
			listings.delete(dirname(file));
		},
		async expand(context, file, code) {
			const mayCall = SCRIPT.test(file) && code.includes(CORE) && code.includes('files');
			if (!mayCall && !isMarklessSourceFile(file)) {
				callers.delete(file);
				return null;
			}
			const parsed = analyzeModule(code, { path: file });
			// The stage that compiles the module reports what does not parse.
			if (parsed.diagnostics.some(({ severity }) => severity === 'error')) return null;
			const { calls, problems, declarations } = folderCalls(parsed, file);
			if (problems.length) await throwIfBlocked({ filename: file, source: code }, problems);
			const locateFrom = (importer: string) => (call: FolderCall) =>
				locate(call.folder, importer, (path) => host.resolve(context, path, importer));
			const folders = await Promise.all(calls.map(locateFrom(file)));
			const { tags, through } = isMarklessSourceFile(file)
				? await drawnItems(context, file, code, { calls, folders }, locateFrom)
				: { tags: [], through: [] };
			if (calls.length === 0 && tags.length === 0) {
				callers.delete(file);
				return null;
			}
			callers.set(file, new Set([...folders.filter((folder) => folder !== undefined), ...tags.map(({ list }) => list)]));
			const output = new RolldownMagicString(code);
			const listed = new Set<string>(tags.length > 0 ? through : []);
			const names = new Map<string, string>();
			for (const [index, call] of calls.entries()) {
				const folder = folders[index];
				const listing = folder === undefined ? undefined : await listingOf(context, folder);
				if (folder === undefined || !listing?.exists) {
					await throwIfBlocked({ filename: file, source: code }, [notThere(call, file, folder)]);
					continue;
				}
				await throwIfBlocked(
					{ filename: file, source: code, textOf: async (each) => listing.texts.get(each) },
					listing.problems.map((problem) => ({
						...problem,
						primarySpan: problem.primarySpan ?? { filename: file, ...spanOf(call.node) },
					})),
				);
				for (const each of listing.files) listed.add(each.file);
				const name = names.get(folder) ?? unusedName(takenNames(parsed), '__marklessFiles', names.size);
				names.set(folder, name);
				const { start, end } = call.node;
				output.overwrite(start, end, name + linesOf(code, start, end));
			}
			const components = new Map<string, string>();
			const taken = takenNames(parsed);
			await throwIfBlocked({ filename: file, source: code }, tags.flatMap((tag) => tagProblem(tag, file)));
			for (const tag of tags) {
				const { files } = await listingOf(context, tag.list);
				for (const each of files) {
					listed.add(each.file);
					if (!components.has(each.file)) components.set(each.file, unusedName(taken, 'MarklessFile', components.size));
				}
				const { start, end } = tag.element;
				output.overwrite(start, end, chosenFile(tag, files, components) + linesOf(code, start, end));
			}
			const imports = [
				...[...names].map(
					([folder, name]) =>
						` import { ${LIST} as ${name} } from ${JSON.stringify(pathFrom(file, listModule(folder)))};`,
				),
				...[...components].map(([each, name]) => ` import ${name} from ${JSON.stringify(pathFrom(file, each))};`),
			];
			const firstImport = parsed.program.body.find(({ type }) => type === 'ImportDeclaration');
			if (declarations.size === 0 && firstImport) output.appendLeft(firstImport.end, imports.join(''));
			for (const [index, declaration] of [...declarations].entries()) {
				const { start, end } = declaration;
				output.overwrite(
					start,
					end,
					withoutFiles(code, declaration) + (index === 0 ? imports.join('') : '') + linesOf(code, start, end),
				);
			}
			return {
				code: output.toString(),
				map: output.generateMap({ hires: true, includeContent: true, source: file }).toString(),
				listed: [...listed],
				folders: [...callers.get(file)!],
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
		if (declaration?.type === 'ImportDeclaration') declarations.add(declaration);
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
			if (!called || !CALLING_FILE.test(filename) || !mayHoldCall(file, called)) {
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
				folder: folder.value,
				folderNode: folder,
			});
		}
	}
	return { calls, problems, declarations };
}

/** Code that runs once when its file loads, or the body of a component and the markup it returns. */
function mayHoldCall(file: SourceFile, call: Node): boolean {
	const scope = file.scopeOf(call);
	if (scope === file.rootScope) return true;
	const body = scope.node;
	const component = body.type === 'JSXCodeBlock' ? file.parentOf(body) : null;
	return is.Function(component) && file.scopeOf(component).parent === file.rootScope;
}

const takenNames = (file: SourceFile): ReadonlySet<string> =>
	new Set([...file.bindings, ...file.references].map(({ name }) => name));

/** The tag of an item as a choice between the files of its folder, each drawn by its own component. */
function chosenFile(
	{ name, mayBeMissing }: ItemTag,
	files: readonly ListedFile[],
	components: ReadonlyMap<string, string>,
): string {
	if (files.length === 0) return '<></>';
	const arms = files.map((each) => `@case ${JSON.stringify(each.name)}: { <${components.get(each.file)} /> }`);
	return `@switch (${name}${mayBeMissing ? '?' : ''}.fileName) { ${arms.join(' ')} }`;
}

function tagProblem({ name, element, given, lowercase, list }: ItemTag, filename: string): CompilerDiagnostic[] {
	if (lowercase) return [lowercaseItem(name, filename, element)];
	return given.length > 0
		? [markdownGivenDiagnostic({ tag: name, from: `a file in ${list}`, given, span: { filename, ...spanOf(element) } })]
		: [];
}

function unusedName(taken: ReadonlySet<string>, prefix: string, index: number): string {
	let name = `${prefix}${index}`;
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
		const taken = details && detailNamed(details, 'fileName');
		if (taken) {
			texts.set(file, text);
			problems.push(ownFileName(file, taken));
		}
		byName.set(name, {
			file,
			name,
			literal: literalOf({ fileName: name, ...details?.values }),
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
	// A module can have its own variable named Infinity or NaN.
	if (Number.isNaN(value)) return '0/0';
	if (value === Infinity) return '1/0';
	if (value === -Infinity) return '-1/0';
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

/** Whether a path is one the build serves a folder's list at. */
export const isListPath = (file: string): boolean => basename(file) === LIST_MODULE;

const listModule = (folder: string) => join(folder, LIST_MODULE);

function pathFrom(importer: string, file: string): string {
	const path = relative(dirname(importer), file);
	return isRelativeImport(path) ? path : `./${path}`;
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

const lowercaseItem = (name: string, filename: string, node: Node) => {
	const capital = name[0]!.toUpperCase() + name.slice(1);
	return refusal({
		code: 'MARKLESS_FILES_TAG_LOWERCASE',
		title: 'A post is drawn by a name in lower case',
		message: `<${name} /> is an HTML tag, so it does not draw \`${name}\`.`,
		why: 'A tag draws a component or a post only when its name starts with a capital letter.',
		primarySpan: { filename, ...spanOf(node) },
		suggestions: [
			{ message: `Rename the variable to \`${capital}\`, and write \`<${capital} />\` and \`${capital}.fileName\`.` },
		],
	});
};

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
		why: 'The `fileName` of an item is the name of the file without its ending, so these two cannot be told apart.',
		suggestions: [{ message: 'Rename one of them, or delete the one you no longer need.' }],
	});

const ownFileName = (filename: string, place: { readonly start: number; readonly end: number }) =>
	refusal({
		code: 'MARKLESS_FILES_OWN_FILE_NAME',
		title: 'A file in a files() folder sets its own fileName',
		message: `The details at the top of ${basename(filename)} include \`fileName\`.`,
		why: 'Markless puts the name of the file on each item as `fileName`, next to the details of the file. Every other name is free.',
		primarySpan: { filename, ...place },
		suggestions: [{ message: 'Give this detail another name, or delete the line if it repeats the name of the file.' }],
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
