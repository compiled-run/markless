// Finalize rewrites code after Rolldown fixed names, so hashed names are re-derived from the shipped bytes.
import type { NormalizedOutputOptions } from 'rolldown';
import { withoutMachinePaths } from './machine-paths.ts';
import type { PackOwnership } from './native-packing.ts';
import { packOfPart, packOfPiece, startupPackOfLazy } from './route-pack-groups.ts';
import { isBinaryFileType } from './tracked-files.ts';
import { DEBUGGING_PLAYBOOK_HINT } from '@markless/compiler';

export type HashCharacters = 'base64' | 'base36' | 'hex';

export type ContentHashNameOptions = {
	readonly hashCharacters?: HashCharacters | undefined;
	/** The output's asset name pattern; without it no asset is renamed. */
	readonly assetFileNames?: AssetFileNames | undefined;
};

export type AssetFileNames = NormalizedOutputOptions['assetFileNames'];

export type StaleChunkName = {
	readonly fileName: string;
	readonly expected: string;
};

type Chunk = {
	readonly type: 'chunk';
	fileName: string;
	code: string;
	readonly preliminaryFileName?: string;
	readonly name?: string;
	readonly facadeModuleId?: string | null;
	readonly moduleIds?: readonly string[];
	imports?: readonly string[];
	dynamicImports?: readonly string[];
	sourcemapFileName?: string | null;
};

type Asset = {
	readonly type: 'asset';
	fileName: string;
	source: string | Uint8Array;
	readonly names?: readonly string[];
	readonly originalFileNames?: readonly string[];
};

// An asset whose text names a hashed file: its bytes change when that file is renamed.
type ListingAsset = Asset & { source: string };

type HashedFile = Chunk | ListingAsset;

type HashedName = {
	readonly directory: string;
	readonly parts: readonly string[];
	readonly lengths: readonly number[];
};

type Scan = {
	readonly segments: readonly string[];
	readonly refs: readonly HashedFile[];
};

type Plan = {
	readonly chunks: readonly Chunk[];
	readonly names: ReadonlyMap<HashedFile, string>;
	readonly scans: ReadonlyMap<HashedFile, Scan>;
	readonly matcher: RegExp | undefined;
};

const PLACEHOLDER = /!~\{[\w$]+\}~/g;
const HAS_PLACEHOLDER = /!~\{[\w$]+\}~/;
const HASH_CHARACTER = '[A-Za-z0-9_-]';

/**
 * Renames every hashed chunk, and every hashed asset that names one, to the hash of its final bytes and rewrites every
 * chunk, asset and import list that mentions a renamed file. Returns the renames as old file name -> new file name.
 */
export async function renameChunksToContentHashes(
	bundle: Record<string, unknown>,
	options: ContentHashNameOptions = {},
): Promise<Map<string, string>> {
	const plan = await planContentHashNames(bundle, options);
	const renames = new Map<string, string>();
	for (const [file, next] of plan.names) {
		if (file.fileName !== next) renames.set(file.fileName, next);
	}
	if (renames.size === 0) return renames;

	const basenameRenames = new Map<string, string>();
	for (const [previous, next] of renames) basenameRenames.set(basename(previous), basename(next));

	for (const chunk of plan.chunks) {
		const scan = plan.scans.get(chunk)!;
		if (scan.refs.length > 0) {
			const code = joinScan(scan, (ref) => basename(plan.names.get(ref) ?? ref.fileName));
			if (code !== chunk.code) chunk.code = code;
		}
		const imports = chunk.imports?.map((name) => renames.get(name) ?? name);
		if (imports && imports.some((name, index) => name !== chunk.imports![index]))
			chunk.imports = imports;
		const dynamicImports = chunk.dynamicImports?.map((name) => renames.get(name) ?? name);
		if (
			dynamicImports &&
			dynamicImports.some((name, index) => name !== chunk.dynamicImports![index])
		)
			chunk.dynamicImports = dynamicImports;
	}

	const assets = Object.values(bundle).filter(isTextAsset);
	for (const chunk of plan.chunks) {
		const next = plan.names.get(chunk);
		if (!next || next === chunk.fileName) continue;
		const map = assets.find((asset) => asset.fileName === `${chunk.fileName}.map`);
		if (map) {
			map.fileName = `${next}.map`;
			chunk.sourcemapFileName = map.fileName;
		}
		chunk.fileName = next;
	}
	for (const asset of assets) {
		if (typeof asset.source !== 'string' || !plan.matcher) continue;
		const source = asset.source.replace(
			plan.matcher,
			(match) => basenameRenames.get(match) ?? match,
		);
		if (source !== asset.source) asset.source = source;
		const next = renames.get(asset.fileName);
		if (next) asset.fileName = next;
	}
	return renames;
}

/** Lists hashed chunks whose file name is not the hash of their final bytes. */
export async function staleContentHashNames(
	bundle: Record<string, unknown>,
	options: ContentHashNameOptions = {},
): Promise<StaleChunkName[]> {
	const plan = await planContentHashNames(bundle, options);
	const stale: StaleChunkName[] = [];
	for (const chunk of plan.chunks) {
		// A plugin may emit its own list after the rename, under the name Rolldown gave those final bytes.
		const expected = plan.names.get(chunk);
		if (expected && chunk.fileName !== expected)
			stale.push({ fileName: chunk.fileName, expected });
	}
	return stale.sort((a, b) => compare(a.fileName, b.fileName));
}

async function planContentHashNames(
	bundle: Record<string, unknown>,
	options: ContentHashNameOptions,
): Promise<Plan> {
	const chunks = Object.values(bundle)
		.filter(isChunk)
		.sort((a, b) => compare(identity(a), identity(b)) || compare(a.fileName, b.fileName));
	const hashed = new Map<HashedFile, HashedName>();
	for (const chunk of chunks) {
		const name = hashedName(chunk);
		if (name) hashed.set(chunk, name);
	}
	const byBasename = new Map<string, HashedFile>();
	for (const chunk of hashed.keys()) byBasename.set(basename(chunk.fileName), chunk);
	const assets = Object.values(bundle).filter(isTextAsset);
	const matcher = includeListingAssets(assets, hashed, byBasename, options.assetFileNames);

	const scans = new Map<HashedFile, Scan>();
	for (const file of new Set<HashedFile>([...chunks, ...hashed.keys()]))
		scans.set(file, scanReferences(textOf(file), matcher, byBasename));

	const names = new Map<HashedFile, string>();
	const taken = new Set(
		[...chunks, ...assets]
			.filter((file) => !hashed.has(file as HashedFile))
			.map((file) => file.fileName),
	);
	const characters = options.hashCharacters ?? 'base64';
	for (const component of dependencyFirstComponents([...hashed.keys()], scans)) {
		const members = new Set(component);
		const local = new Map<HashedFile, string>();
		for (const member of component) {
			const scan = scans.get(member)!;
			local.set(
				member,
				await digestHex(
					[
						joinScan(scan, () => '\0'),
						...scan.refs.map((ref) =>
							members.has(ref) ? '\0cycle' : (names.get(ref) ?? ref.fileName),
						),
					].join('\0'),
				),
			);
		}
		const ordered = [...component].sort(
			(a, b) =>
				compare(local.get(a)!, local.get(b)!) ||
				compare(identity(a), identity(b)) ||
				compare(a.fileName, b.fileName),
		);
		const position = new Map(ordered.map((member, index) => [member, index]));
		const unit = await digestHex(
			ordered
				.map((member) =>
					[
						local.get(member),
						...scans
							.get(member)!
							.refs.filter((ref) => members.has(ref))
							.map((ref) => position.get(ref)),
					].join(','),
				)
				.join('\0'),
		);
		for (const member of ordered) {
			let attempt = 0;
			let fileName: string;
			do {
				const hash = await digest(`${unit}\0${position.get(member)}\0${attempt++}`);
				fileName = hashedFileName(hashed.get(member)!, hash, characters);
			} while (taken.has(fileName));
			taken.add(fileName);
			names.set(member, fileName);
		}
	}
	return { chunks, names, scans, matcher };
}

// Adds every hashed asset that names a file already in `hashed`, until none is left; returns the matcher for them all.
function includeListingAssets(
	assets: readonly Asset[],
	hashed: Map<HashedFile, HashedName>,
	byBasename: Map<string, HashedFile>,
	assetFileNames: AssetFileNames | undefined,
): RegExp | undefined {
	let matcher = basenameMatcher(hashed.values());
	if (!matcher || !assetFileNames) return matcher;
	let candidates = assets
		.filter((asset): asset is ListingAsset => typeof asset.source === 'string')
		.flatMap((asset) => {
			const name = hashedAssetName(asset, assetFileNames);
			return name ? [{ asset, name, text: asset.source }] : [];
		})
		.sort((a, b) => compare(a.asset.fileName, b.asset.fileName));
	for (;;) {
		const listing = candidates.filter(
			({ text }) => scanReferences(text, matcher, byBasename).refs.length > 0,
		);
		if (listing.length === 0) return matcher;
		for (const { asset, name } of listing) {
			hashed.set(asset, name);
			byBasename.set(basename(asset.fileName), asset);
		}
		candidates = candidates.filter((candidate) => !listing.includes(candidate));
		matcher = basenameMatcher(hashed.values());
	}
}

// Rolldown keeps no preliminary name for an asset, so its hash is found by the pattern and the name it was emitted with.
function hashedAssetName(asset: ListingAsset, pattern: AssetFileNames): HashedName | undefined {
	if (!asset.names?.length) return undefined;
	const text =
		typeof pattern === 'function'
			? pattern({
					type: 'asset',
					names: [...asset.names],
					originalFileNames: [...(asset.originalFileNames ?? [])],
					source: asset.source,
				})
			: pattern;
	const slash = asset.fileName.lastIndexOf('/');
	for (const name of asset.names) {
		const extension = /\.[^./]*$/.exec(name)?.[0] ?? '';
		const values: Record<string, string> = {
			name: name.slice(0, name.length - extension.length),
			ext: extension.slice(1),
			extname: extension,
		};
		const lengths: number[] = [];
		const expected = text
			.split(/(\[(?:name|extname|ext|hash(?::\d+)?)\])/)
			.map((part) => {
				if (!part.startsWith('[') || !part.endsWith(']')) return escapeRegExp(part);
				const [token, length = DEFAULT_HASH_LENGTH] = part.slice(1, -1).split(':');
				if (token !== 'hash') return withSanitizedCharacters(values[token!]!);
				lengths.push(Number(length));
				return `(${HASH_CHARACTER}{${Number(length)}})`;
			})
			.join('');
		const match = new RegExp(`^${expected}$`, 'du').exec(asset.fileName);
		const spans = match?.indices?.slice(1) ?? [];
		if (spans.length === 0 || spans.some((span) => span![0] <= slash)) continue;
		const parts: string[] = [];
		let cursor = slash + 1;
		for (const span of spans) {
			parts.push(asset.fileName.slice(cursor, span![0]));
			cursor = span![1];
		}
		parts.push(asset.fileName.slice(cursor));
		return { directory: asset.fileName.slice(0, slash + 1), parts, lengths };
	}
	return undefined;
}

const DEFAULT_HASH_LENGTH = 8;

// Rolldown replaces characters a file name cannot hold.
function withSanitizedCharacters(name: string): string {
	return [...name]
		.map((character) => (/[\w./-]/.test(character) ? escapeRegExp(character) : '[^/]'))
		.join('');
}

function textOf(file: HashedFile): string {
	return file.type === 'chunk' ? file.code : file.source;
}

function hashedName(chunk: Chunk): HashedName | undefined {
	const preliminary = chunk.preliminaryFileName;
	if (!preliminary) return undefined;
	const slash = preliminary.lastIndexOf('/');
	const directory = preliminary.slice(0, slash + 1);
	const file = preliminary.slice(slash + 1);
	if (HAS_PLACEHOLDER.test(directory)) return undefined;
	const placeholders = [...file.matchAll(PLACEHOLDER)];
	if (placeholders.length === 0) return undefined;
	const parts: string[] = [];
	let cursor = 0;
	for (const placeholder of placeholders) {
		parts.push(file.slice(cursor, placeholder.index));
		cursor = placeholder.index + placeholder[0].length;
	}
	parts.push(file.slice(cursor));
	if (!chunk.fileName.startsWith(directory)) return undefined;
	return { directory, parts, lengths: placeholders.map((placeholder) => placeholder[0].length) };
}

function hashedFileName(name: HashedName, hash: Uint8Array, characters: HashCharacters): string {
	const encoded = encodeHash(hash, characters);
	let fileName = name.directory + name.parts[0];
	for (let index = 0; index < name.lengths.length; index++)
		fileName += encoded.slice(0, name.lengths[index]) + name.parts[index + 1];
	return fileName;
}

function basenameMatcher(names: Iterable<HashedName>): RegExp | undefined {
	const patterns = new Set<string>();
	for (const name of names) {
		let pattern = escapeRegExp(name.parts[0]!);
		for (let index = 0; index < name.lengths.length; index++)
			pattern += `${HASH_CHARACTER}{${name.lengths[index]}}${escapeRegExp(name.parts[index + 1]!)}`;
		patterns.add(pattern);
	}
	if (patterns.size === 0) return undefined;
	return new RegExp([...patterns].sort().join('|'), 'g');
}

function scanReferences(
	code: string,
	matcher: RegExp | undefined,
	byBasename: ReadonlyMap<string, HashedFile>,
): Scan {
	if (!matcher) return { segments: [code], refs: [] };
	const segments: string[] = [];
	const refs: HashedFile[] = [];
	let cursor = 0;
	for (const match of code.matchAll(matcher)) {
		const ref = byBasename.get(match[0]);
		if (!ref) continue;
		segments.push(code.slice(cursor, match.index));
		refs.push(ref);
		cursor = match.index + match[0].length;
	}
	segments.push(code.slice(cursor));
	return { segments, refs };
}

function joinScan(scan: Scan, name: (ref: HashedFile) => string): string {
	let code = scan.segments[0]!;
	for (let index = 0; index < scan.refs.length; index++)
		code += name(scan.refs[index]!) + scan.segments[index + 1]!;
	return code;
}

// Tarjan's algorithm, iterative; components come out after every component they reference.
function dependencyFirstComponents(
	nodes: readonly HashedFile[],
	scans: ReadonlyMap<HashedFile, Scan>,
): HashedFile[][] {
	const nodeSet = new Set(nodes);
	const edges = new Map<HashedFile, HashedFile[]>();
	for (const node of nodes)
		edges.set(node, [...new Set(scans.get(node)!.refs.filter((ref) => nodeSet.has(ref)))]);
	const index = new Map<HashedFile, number>();
	const low = new Map<HashedFile, number>();
	const onStack = new Set<HashedFile>();
	const stack: HashedFile[] = [];
	const components: HashedFile[][] = [];
	let counter = 0;
	for (const root of nodes) {
		if (index.has(root)) continue;
		const work: [HashedFile, number][] = [[root, 0]];
		index.set(root, counter);
		low.set(root, counter++);
		stack.push(root);
		onStack.add(root);
		while (work.length > 0) {
			const frame = work[work.length - 1]!;
			const [node, next] = frame;
			const targets = edges.get(node)!;
			if (next < targets.length) {
				frame[1]++;
				const target = targets[next]!;
				if (!index.has(target)) {
					index.set(target, counter);
					low.set(target, counter++);
					stack.push(target);
					onStack.add(target);
					work.push([target, 0]);
				} else if (onStack.has(target)) {
					low.set(node, Math.min(low.get(node)!, index.get(target)!));
				}
				continue;
			}
			work.pop();
			const parent = work[work.length - 1]?.[0];
			if (parent) low.set(parent, Math.min(low.get(parent)!, low.get(node)!));
			if (low.get(node) !== index.get(node)) continue;
			const component: HashedFile[] = [];
			let member: HashedFile;
			do {
				member = stack.pop()!;
				onStack.delete(member);
				component.push(member);
			} while (member !== node);
			components.push(component);
		}
	}
	return components;
}

async function digest(text: string): Promise<Uint8Array> {
	return new Uint8Array(
		await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)),
	);
}

/** The base64url content hash a file emitted outside the chunk graph is named by. */
export async function contentHash(text: string): Promise<string> {
	return encodeHash(await digest(text), 'base64');
}

async function digestHex(text: string): Promise<string> {
	return encodeHash(await digest(text), 'hex');
}

function encodeHash(hash: Uint8Array, characters: HashCharacters): string {
	if (characters === 'hex')
		return [...hash].map((byte) => byte.toString(16).padStart(2, '0')).join('');
	if (characters === 'base36') {
		let value = 0n;
		for (const byte of hash) value = (value << 8n) | BigInt(byte);
		return value.toString(36);
	}
	let binary = '';
	for (const byte of hash) binary += String.fromCharCode(byte);
	return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function identity(file: HashedFile): string {
	if (file.type === 'asset') return (file.names ?? []).join('\0');
	const chunk = file;
	return [chunk.name ?? '', chunk.facadeModuleId ?? '', ...(chunk.moduleIds ?? [])].join('\0');
}

function basename(fileName: string): string {
	return fileName.slice(fileName.lastIndexOf('/') + 1);
}

function compare(a: string, b: string): number {
	return a < b ? -1 : a > b ? 1 : 0;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isChunk(output: unknown): output is Chunk {
	return (
		!!output &&
		typeof output === 'object' &&
		(output as Chunk).type === 'chunk' &&
		typeof (output as Chunk).fileName === 'string' &&
		typeof (output as Chunk).code === 'string'
	);
}

// Each hook that reads `source` gets its own copy of the bytes, so a binary file, which lists no chunk names, is left unread.
const isTextAsset = (output: unknown): output is Asset =>
	isAsset(output) && !isBinaryFileType(output.fileName);

function isAsset(output: unknown): output is Asset {
	return (
		!!output &&
		typeof output === 'object' &&
		(output as Asset).type === 'asset' &&
		typeof (output as Asset).fileName === 'string'
	);
}

export function staleChunkNamesMessage(stale: readonly StaleChunkName[]): string {
	return `Markless emitted chunks whose file names are not the hash of their final bytes, so browsers holding the previous deploy in an immutable cache would keep the old code under the same name:\n${stale
		.map((entry) => `- ${entry.fileName} (bytes hash to ${entry.expected})`)
		.join(
			'\n',
		)}\nA plugin rewrote chunk code after the Markless finalize pass renamed chunks. ${DEBUGGING_PLAYBOOK_HINT}`;
}

// Chunks name each other through stable specifiers; the document's import map carries the hashed names.
export const MARKLESS_IMPORT_MAP_ASSET = '.vite/markless-import-map.json';
export const MARKLESS_CHUNK_SPECIFIER_PREFIX = '@markless/c/';
const SPECIFIER_KEY_LENGTH = 8;
const PATH_CHARACTER = /[\w\-./~%@+]/;

export type ChunkImportMapOptions = {
	readonly publicPath: (fileName: string) => string;
	readonly root?: string | undefined;
	/** Names this build among the builds one document may hold (its package name and base); empty for an unnamed app at `/`. */
	readonly app?: string | undefined;
	readonly isRoute?: ((moduleId: string) => boolean) | undefined;
	readonly packs?: PackOwnership | undefined;
};

export type ChunkSpecifiers = {
	/** Returns `{ imports }` for the chunks' current (final) file names. */
	importMap(): { readonly imports: Record<string, string> };
};

/**
 * Rewrites every quoted reference to a hashed chunk three or more pages load (`./chunk-x.js`, `/base/build/chunk-x.js`)
 * into a stable bare specifier, so a shared chunk's new bytes rename only itself. A chunk one or two pages load keeps
 * its path and renames those pages' chunks, which keeps the document's import map to the widely shared chunks.
 * References in any other shape keep the file name and stay covered by the content-hash rename.
 */
export async function specifyChunkReferences(
	bundle: Record<string, unknown>,
	options: ChunkImportMapOptions,
): Promise<ChunkSpecifiers> {
	const chunks = Object.values(bundle)
		.filter(isChunk)
		.sort((a, b) => compare(a.fileName, b.fileName));
	const hashed = new Map<Chunk, HashedName>();
	for (const chunk of chunks) {
		const name = hashedName(chunk);
		if (name) hashed.set(chunk, name);
	}
	const byBasename = new Map<string, Chunk>();
	for (const chunk of hashed.keys()) byBasename.set(basename(chunk.fileName), chunk);
	const matcher = basenameMatcher(hashed.values());
	const keys = await specifierKeys([...hashed.keys()], options.root, options.app);
	const specified = new Set<Chunk>();
	if (matcher) {
		const references = new Map<Chunk, { target: Chunk; start: number; end: number }[]>();
		const importers = new Map<Chunk, Set<Chunk>>();
		for (const chunk of chunks) {
			const found: { target: Chunk; start: number; end: number }[] = [];
			let cursor = 0;
			for (const match of chunk.code.matchAll(matcher)) {
				const target = byBasename.get(match[0]);
				if (!target) continue;
				const span = quotedReference(chunk, target, match.index, match[0].length, options);
				if (!span || span.start < cursor) continue;
				found.push({ target, ...span });
				cursor = span.end;
				if (target !== chunk) {
					const set = importers.get(target) ?? new Set();
					set.add(chunk);
					importers.set(target, set);
				}
			}
			references.set(chunk, found);
		}
		const named = namedBySpecifier(chunks, references, importers, options);
		for (const chunk of chunks) {
			let code = '';
			let cursor = 0;
			for (const { target, start, end } of references.get(chunk)!) {
				if (!named(target)) continue;
				code += chunk.code.slice(cursor, start) + keys.get(target)!;
				cursor = end;
				specified.add(target);
			}
			if (cursor > 0) chunk.code = code + chunk.code.slice(cursor);
		}
	}
	return {
		importMap() {
			const imports: Record<string, string> = {};
			for (const chunk of [...specified].sort((a, b) => compare(keys.get(a)!, keys.get(b)!)))
				imports[keys.get(chunk)!] = options.publicPath(chunk.fileName);
			return { imports };
		},
	};
}

const SHARED = '\0shared';

// The page a module belongs to: generated `virtual:markless:<kind>:<file>` modules and `?markless-*` variants count as their file.
function moduleSourceFile(id: string, root: string | undefined): string {
	let bare = id.startsWith('\0') ? id.slice(1) : id;
	const virtual = /^virtual:markless:[\w-]+:(.*)$/.exec(bare);
	if (virtual) {
		bare = virtual[1]!.replace(/:\d+$/, '');
		try {
			bare = decodeURIComponent(bare);
		} catch {}
	}
	return withoutMachinePaths(bare.replace(/[?#].*$/, ''), root);
}

function chunkModuleIds(chunk: Chunk): readonly string[] {
	return chunk.moduleIds?.length
		? chunk.moduleIds
		: chunk.facadeModuleId
			? [chunk.facadeModuleId]
			: [];
}

// A chunk this many pages load goes through the import map; one fewer pages load is named by path, so changing it renames those pages' chunks.
const MAPPED_PAGE_COUNT = 3;

// The pages a chunk was planned for: one route pack, or a shared pack serving a few routes; else the one page file all its modules come from.
function chunkPages(chunk: Chunk, options: SpecifierOwnership): readonly string[] | undefined {
	const ids = chunkModuleIds(chunk);
	const { packs, isRoute, root } = options;
	if (packs) {
		const names = new Set(
			ids.map((id) => packOfPart(packOfPiece(startupPackOfLazy(packs.packOf(id) ?? '')))),
		);
		const [pack] = names;
		if (names.size === 1 && pack) {
			const page = /^(?:route|navigation):(?!shared(?::|$))(.+)$/.exec(pack)?.[1];
			if (page) return [page];
			const routes = pack.startsWith('shared:') ? packs.packRoutes(pack) : undefined;
			return routes?.length && routes.length < MAPPED_PAGE_COUNT ? routes : [SHARED];
		}
	}
	const sources = new Set(ids.map((id) => moduleSourceFile(id, root)));
	const [only] = sources;
	return sources.size === 1 && isRoute?.(only!) ? [only!] : undefined;
}

type SpecifierOwnership = {
	readonly isRoute?: ((moduleId: string) => boolean) | undefined;
	readonly packs?: PackOwnership | undefined;
	readonly root?: string | undefined;
};

// A chunk fewer than MAPPED_PAGE_COUNT pages load is named by its path; one more pages load, or the runtime, goes through the map.
function namedBySpecifier(
	chunks: readonly Chunk[],
	references: ReadonlyMap<Chunk, readonly { readonly target: Chunk }[]>,
	importers: ReadonlyMap<Chunk, ReadonlySet<Chunk>>,
	options: SpecifierOwnership,
): (target: Chunk) => boolean {
	if (!options.isRoute && !options.packs) return () => true;
	const pages = new Map<Chunk, readonly string[]>();
	for (const chunk of chunks) {
		const owners = chunkPages(chunk, options);
		if (owners) pages.set(chunk, owners);
	}
	// A page index (route table, route preload lists) names several pages' chunks; naming them does not share them.
	const hubs = new Set<Chunk>();
	for (const chunk of chunks) {
		const named = new Set<string>();
		for (const { target } of references.get(chunk) ?? []) {
			const owners = pages.get(target);
			if (owners?.length === 1 && owners[0] !== SHARED) named.add(owners[0]!);
		}
		if (named.size > 1) hubs.add(chunk);
	}
	const loadedBy = (chunk: Chunk) =>
		[...(importers.get(chunk) ?? [])].filter((importer) => !hubs.has(importer));
	const owners = new Map<Chunk, Set<string>>();
	for (const chunk of chunks) {
		const own = pages.get(chunk);
		owners.set(chunk, new Set(own ?? (loadedBy(chunk).length === 0 ? [SHARED] : [])));
	}
	for (let changed = true; changed;) {
		changed = false;
		for (const chunk of chunks) {
			const set = owners.get(chunk)!;
			if (set.has(SHARED)) continue;
			const before = set.size;
			for (const importer of loadedBy(chunk))
				for (const owner of owners.get(importer)!) set.add(owner);
			if (set.size === before) continue;
			changed = true;
			if (set.size >= MAPPED_PAGE_COUNT || set.has(SHARED)) {
				set.clear();
				set.add(SHARED);
			}
		}
	}
	return (target) => {
		const ids = chunkModuleIds(target);
		if (ids.length && ids.every((id) => options.packs?.pageOwn?.(id))) return false;
		return owners.get(target)!.size === 0 || owners.get(target)!.has(SHARED);
	};
}

// The quoted path must resolve to the target from the importing chunk, so strings that merely contain a name stay put.
function quotedReference(
	importer: Chunk,
	target: Chunk,
	index: number,
	length: number,
	options: ChunkImportMapOptions,
): { start: number; end: number } | undefined {
	const code = importer.code;
	let start = index;
	while (start > 0 && PATH_CHARACTER.test(code[start - 1]!)) start--;
	const end = index + length;
	const quote = code[start - 1];
	if (quote !== '"' && quote !== "'" && quote !== '`') return undefined;
	const escaped = code[start - 2] === '\\';
	const close = escaped ? `\\${quote}` : quote;
	if (!code.startsWith(close, end)) return undefined;
	const path = code.slice(start, end);
	const resolved =
		path.startsWith('./') || path.startsWith('../')
			? joinPath(importer.fileName, path)
			: path.startsWith('/')
				? path === options.publicPath(target.fileName)
					? target.fileName
					: undefined
				: undefined;
	return resolved === target.fileName ? { start, end } : undefined;
}

function joinPath(from: string, path: string): string {
	const parts = from.split('/').slice(0, -1);
	for (const part of path.split('/')) {
		if (part === '.' || part === '') continue;
		if (part === '..') parts.pop();
		else parts.push(part);
	}
	return parts.join('/');
}

// Keys follow what a chunk is (pack name, facade, then members on a tie), never the hash Rolldown gave it.
async function specifierKeys(
	chunks: readonly Chunk[],
	root: string | undefined,
	app: string | undefined,
): Promise<Map<Chunk, string>> {
	const portable = (id: string) => withoutMachinePaths(id, root);
	const identities = new Map<string, Chunk[]>();
	for (const chunk of chunks) {
		const identity = [portable(chunk.name ?? ''), portable(chunk.facadeModuleId ?? '')].join(
			'\0',
		);
		const group = identities.get(identity) ?? [];
		group.push(chunk);
		identities.set(identity, group);
	}
	const named: [string, Chunk][] = [];
	for (const [identity, group] of identities) {
		if (group.length === 1) {
			named.push([identity, group[0]!]);
			continue;
		}
		for (const chunk of group)
			named.push([
				[identity, ...(chunk.moduleIds ?? []).map(portable).sort()].join('\0'),
				chunk,
			]);
	}
	named.sort(([a], [b]) => compare(a, b));
	const keys = new Map<Chunk, string>();
	const taken = new Set<string>();
	for (const [identity, chunk] of named) {
		const hash = encodeHash(await digest(app ? `${app}\0${identity}` : identity), 'base64');
		let key = hash.slice(0, SPECIFIER_KEY_LENGTH);
		for (let attempt = 1; taken.has(key); attempt++)
			key = `${hash.slice(0, SPECIFIER_KEY_LENGTH)}${attempt}`;
		taken.add(key);
		keys.set(chunk, `${MARKLESS_CHUNK_SPECIFIER_PREFIX}${key}`);
	}
	return keys;
}

export function importMapScript(importMap: { readonly imports: Record<string, string> }): string {
	return `<script type="importmap">${JSON.stringify(importMap).replaceAll('<', '\\u003c')}</script>`;
}

// The map must precede every module script and modulepreload; after <meta charset> keeps the charset in the first 1024 bytes.
export function insertImportMapScript(html: string, script: string): string {
	const head = /<head(?:\s[^>]*)?>/i.exec(html);
	if (!head) return `${script}${html}`;
	const headEnd = html.search(/<\/head>/i);
	const afterHead = head.index + head[0].length;
	const charset = /<meta\s[^>]*charset[^>]*>(?:<\/meta>)?/i.exec(html.slice(afterHead));
	const at =
		charset && (headEnd === -1 || afterHead + charset.index < headEnd)
			? afterHead + charset.index + charset[0].length
			: afterHead;
	return `${html.slice(0, at)}${script}${html.slice(at)}`;
}

/** Lists chunk specifiers the emitted import map does not resolve to an emitted chunk. */
export function unmappedChunkSpecifiers(bundle: Record<string, unknown>): string[] {
	const chunks = Object.values(bundle).filter(isChunk);
	const pattern = new RegExp(
		`(?<=["'\`])${escapeRegExp(MARKLESS_CHUNK_SPECIFIER_PREFIX)}[\\w-]+(?=\\\\?["'\`])`,
		'g',
	);
	const used = new Set<string>();
	for (const chunk of chunks)
		for (const [specifier] of chunk.code.matchAll(pattern)) used.add(specifier);
	if (used.size === 0) return [];
	const asset = Object.values(bundle).find(
		(output): output is Asset =>
			isAsset(output) && output.fileName === MARKLESS_IMPORT_MAP_ASSET,
	);
	const imports = asset
		? ((JSON.parse(String(asset.source)) as { imports?: Record<string, string> }).imports ?? {})
		: {};
	const files = new Set(chunks.map((chunk) => chunk.fileName));
	return [...used]
		.filter((specifier) => {
			const url = imports[specifier];
			return (
				!url || ![...files].some((file) => url === `/${file}` || url.endsWith(`/${file}`))
			);
		})
		.sort();
}
