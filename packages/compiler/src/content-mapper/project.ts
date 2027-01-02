import { dirname, join, matchesGlob, relative, resolve } from 'pathe';
import type { Node } from '@markless/yuku/yuku';
import { analyzeModule } from '../js-ast.ts';
import { filesCalls, type FilesCall } from './files-calls.ts';
import {
	fieldOf,
	foldersNamed,
	namesOf,
	packageNames,
	pathNames,
	type FolderName,
} from './folder-names.ts';

/** The project's files on disk, as TypeScript's own process hands them over. */
export type ProjectFiles = {
	/** What is directly in a folder; nothing when there is no such folder. */
	list(folder: string): ReadonlyArray<{ readonly name: string; readonly isFolder: boolean }>;
	read(file: string): { readonly bytes: Uint8Array; readonly stamp: Stamp } | undefined;
	stamp(fileOrFolder: string): Stamp | undefined;
};

/** Changes when the file does, or what is directly in the folder; null while a change is too recent for its time to tell. */
export type Stamp = string | null;

export type FolderCall = FilesCall & { readonly caller: string };

/** The calls that name one folder. `identity` is the same for calls that say the same. */
export type FolderCalls = { readonly calls: readonly FolderCall[]; readonly identity: string };

export type OpenedProject = {
	/** By the path of the folder. */
	readonly calls: ReadonlyMap<string, FolderCalls>;
	readonly callers: ReadonlySet<string>;
	/** Each file that tells TypeScript the names of its folder, with those names. */
	readonly named: ReadonlyMap<string, readonly string[]>;
	/** The first file of each folder. */
	readonly first: ReadonlySet<string>;
	readonly identity: string;
	readonly watched: readonly string[];
};

const decoder = new TextDecoder();
const MARKDOWN_ENDINGS = ['.md', '.mdx'];
const CODE_ENDINGS = ['.ts', '.mts', '.cts', '.tsx', '.tsui'];
const endsIn = (name: string, endings: readonly string[]) =>
	endings.some((ending) => name.endsWith(ending));
export const isMarkdown = (name: string): boolean => endsIn(name, MARKDOWN_ENDINGS);

/** What a folder holds that matters here. */
type Folder = {
	readonly stamp: Stamp;
	readonly folders: readonly string[];
	readonly code: readonly string[];
	readonly markdown: readonly string[];
	readonly hasManifest: boolean;
};

/** Finds the `files<Post>()` calls of a project, and reads a file or a folder again only when it changed. */
export class ProjectReader {
	readonly #files: ProjectFiles;
	readonly #read = new Map<string, { stamp: Stamp; calls: readonly FilesCall[] }>();
	readonly #folders = new Map<string, Folder>();

	constructor(files: ProjectFiles) {
		this.#files = files;
	}

	open(configFile: string, compilerOptions: unknown): OpenedProject {
		const root = dirname(configFile);
		const config = configFile ? this.#config(configFile) : undefined;
		if (!config || config.endings.length === 0) return emptyProject(config?.files ?? []);
		const outDir = fieldOf(compilerOptions, 'outDir');
		const skips = skipping(
			typeof outDir === 'string'
				? [...config.excluded, resolve(root, outDir)]
				: config.excluded,
			root,
		);
		const markdown = new Map<string, string>();
		const code: string[] = [];
		const manifests = new Map<string, readonly FolderName[]>();
		this.#walk(root, { skips, endings: config.endings }, markdown, code, manifests);
		// `tsc --watch` checks the whole project again after a change to a watched file, so it watches fewer.
		const isWatch = fieldOf(compilerOptions, 'watch') === true;
		if (markdown.size === 0) return emptyProject([...config.files, ...(isWatch ? [] : code)]);

		for (let folder = root; !manifests.has(folder); folder = dirname(folder)) {
			this.#addManifest(folder, manifests);
			if (folder === dirname(folder)) break;
		}
		const paths = pathNames(compilerOptions, root);
		const names = (folder: string) => [...paths, ...nearest(folder, manifests)];

		const calls = new Map<string, FolderCall[]>();
		const callers = new Set<string>();
		for (const caller of code)
			for (const call of this.#calls(caller)) {
				callers.add(caller);
				const places = call.folder.startsWith('.')
					? [resolve(dirname(caller), call.folder)]
					: foldersNamed(call.folder, names(dirname(caller)));
				const folder = places.find((place) => markdown.has(place)) ?? places[0];
				if (folder === undefined) continue;
				const known = calls.get(folder);
				if (known) known.push({ ...call, caller });
				else calls.set(folder, [{ ...call, caller }]);
			}

		const named = new Map<string, string[]>();
		for (const [folder, file] of markdown) {
			const found = [...new Set(namesOf(folder, names(folder)))];
			if (found.length > 0) named.set(join(folder, file), found);
		}
		const first = [...markdown].map(([folder, file]) => join(folder, file));
		const byFolder = new Map(
			[...calls].map(([folder, calls]) => [folder, { calls, identity: identityOf(calls) }]),
		);
		return {
			calls: byFolder,
			callers,
			named,
			first: new Set(first),
			identity: JSON.stringify([
				[...byFolder].map(([folder, { identity }]) => [folder, identity]),
				[...named],
				// One file of a folder says that its type is out of reach, so it matters which one that is.
				first.filter((file) =>
					byFolder.get(dirname(file))?.calls.some(({ hidden }) => hidden),
				),
			]),
			watched: [
				...config.files,
				...[...manifests.keys()].map((folder) => join(folder, 'package.json')),
				...(isWatch ? callers : code),
				// A new folder usually gets its `files()` call in a new file next to it.
				...[...markdown.keys()].flatMap((folder) => [`${folder}.ts`, `${folder}.tsui`]),
			],
		};
	}

	#calls(file: string): readonly FilesCall[] {
		const known = this.#read.get(file);
		if (known && known.stamp !== null && known.stamp === this.#files.stamp(file))
			return known.calls;
		const found = this.#files.read(file);
		if (!found) {
			this.#read.delete(file);
			return [];
		}
		// A file saved half-typed keeps the calls it had.
		const calls = filesCalls(found.bytes, file) ?? known?.calls ?? [];
		this.#read.set(file, { stamp: found.stamp, calls });
		return calls;
	}

	#folder(path: string): Folder {
		const stamp = this.#files.stamp(path) ?? null;
		const known = this.#folders.get(path);
		if (known && stamp !== null && known.stamp === stamp) return known;
		const folders: string[] = [];
		const code: string[] = [];
		const markdown: string[] = [];
		let hasManifest = false;
		for (const { name, isFolder } of this.#files.list(path)) {
			if (name.startsWith('.') || name === 'node_modules') continue;
			if (isFolder) folders.push(name);
			else if (name === 'package.json') hasManifest = true;
			else if (endsIn(name, CODE_ENDINGS)) code.push(name);
			else if (isMarkdown(name)) markdown.push(name);
		}
		const folder = { stamp, folders, code, markdown: markdown.sort(), hasManifest };
		this.#folders.set(path, folder);
		return folder;
	}

	#walk(
		folder: string,
		read: {
			readonly skips: (path: string) => boolean;
			readonly endings: readonly string[];
		},
		markdown: Map<string, string>,
		code: string[],
		manifests: Map<string, readonly FolderName[]>,
	): void {
		const found = this.#folder(folder);
		const start = folder.endsWith('/') ? folder : `${folder}/`;
		if (found.hasManifest) this.#addManifest(folder, manifests);
		for (const name of found.code) if (!read.skips(start + name)) code.push(start + name);
		const first = found.markdown.find(
			(name) => endsIn(name, read.endings) && !read.skips(start + name),
		);
		if (first !== undefined) markdown.set(folder, first);
		for (const name of found.folders)
			if (!read.skips(start + name))
				this.#walk(start + name, read, markdown, code, manifests);
	}

	#text(file: string): string | undefined {
		const found = this.#files.read(file);
		return found && decoder.decode(found.bytes);
	}

	#addManifest(folder: string, manifests: Map<string, readonly FolderName[]>): void {
		const text = this.#text(join(folder, 'package.json'));
		if (text === undefined) return;
		try {
			manifests.set(folder, packageNames(JSON.parse(text), folder));
		} catch {
			manifests.set(folder, []);
		}
	}

	/** What the project's own settings say that TypeScript does not pass on. */
	#config(configFile: string): {
		/** The Markdown endings the project hands to this mapper. */
		endings: readonly string[];
		excluded: readonly string[];
		files: readonly string[];
	} {
		const files: string[] = [];
		const find = (
			file: string,
			key: string,
		): { value: unknown; folder: string } | undefined => {
			if (!files.includes(file)) files.push(file);
			const settings = jsonWithComments(this.#text(file));
			const value = fieldOf(settings, key);
			if (value !== undefined) return { value, folder: dirname(file) };
			const bases = [fieldOf(settings, 'extends')]
				.flat()
				.filter((base) => typeof base === 'string');
			for (const base of bases.reverse()) {
				if (!base.startsWith('.')) continue;
				const path = resolve(dirname(file), base);
				const found = find(path.endsWith('.json') ? path : `${path}.json`, key);
				if (found) return found;
			}
			return undefined;
		};
		const mappers = find(configFile, 'contentMappers')?.value;
		const excluded = find(configFile, 'exclude');
		const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
		return {
			endings:
				mappers === undefined
					? MARKDOWN_ENDINGS
					: list(mappers)
							.filter((mapper) => fieldOf(mapper, 'package') === '@markless/compiler')
							.flatMap((mapper) => list(fieldOf(mapper, 'extensions')))
							.map(String)
							.filter(isMarkdown),
			excluded: list(excluded?.value)
				.filter((path) => typeof path === 'string')
				.map((path) => resolve(excluded!.folder, path)),
			files,
		};
	}
}

const identityOf = (calls: readonly FolderCall[]): string =>
	JSON.stringify(
		calls.map(({ caller, type, hidden }) => [caller, type, hidden?.name, hidden?.isAtTopLevel]),
	);

/** Whether the project leaves a path out; `tests/**` names paths, `dist` is one. */
function skipping(excluded: readonly string[], root: string): (path: string) => boolean {
	const isPattern = (path: string) => path.includes('*') || path.includes('?');
	const skipped = new Set(excluded.filter((path) => !isPattern(path)));
	const patterns = excluded.filter(isPattern).map((path) => relative(root, path));
	return (path) =>
		skipped.has(path) ||
		(patterns.length > 0 && matchesGlob(path.slice(root.length + 1), patterns));
}

function emptyProject(watched: readonly string[]): OpenedProject {
	return {
		calls: new Map(),
		callers: new Set(),
		named: new Map(),
		first: new Set(),
		identity: 'no folders',
		watched,
	};
}

/** The names of the closest `package.json` at or above a folder. */
function nearest(
	folder: string,
	manifests: ReadonlyMap<string, readonly FolderName[]>,
): readonly FolderName[] {
	for (let at = folder; ; at = dirname(at)) {
		const names = manifests.get(at);
		if (names) return names;
		if (at === dirname(at)) return [];
	}
}

/** A `tsconfig.json`, which may hold comments and trailing commas, read as the JavaScript value it also is. */
function jsonWithComments(text: string | undefined): unknown {
	if (text === undefined) return undefined;
	try {
		return JSON.parse(text);
	} catch {
		// Comments or trailing commas.
	}
	try {
		const [statement] = analyzeModule(`(${text}\n)`, {
			path: 'config.js',
		}).program.body;
		return statement?.type === 'ExpressionStatement'
			? valueOf(statement.expression)
			: undefined;
	} catch {
		return undefined;
	}
}

function valueOf(node: Node | null): unknown {
	if (node?.type === 'ParenthesizedExpression') return valueOf(node.expression);
	if (node?.type === 'Literal') return node.value;
	if (node?.type === 'ArrayExpression') return node.elements.map(valueOf);
	if (node?.type !== 'ObjectExpression') return undefined;
	return Object.fromEntries(
		node.properties.flatMap((property) =>
			property.type === 'Property' && property.key.type === 'Literal'
				? [[String(property.key.value), valueOf(property.value)]]
				: [],
		),
	);
}
