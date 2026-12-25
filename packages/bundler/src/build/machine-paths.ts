import { dirname, join, normalize } from 'pathe';

/** The file at an absolute path, spelled with its links followed; undefined when there is none. */
export type FileLookup = (file: string) => Promise<string | undefined>;

const rootsByBuildRoot = new Map<string, string[]>();

/** The checkout's absolute paths: the build root and the workspace it sits in, as spelled and as resolved. */
export function machinePathRoots(root: string): string[] {
	return rootsByBuildRoot.get(root) ?? [normalize(root)].filter((path) => path !== '/');
}

/** Asks the bundler where the checkout starts, before anything spells a path; answers the root with its links followed. */
export async function learnMachinePathRoots(root: string, lookup: FileLookup): Promise<string> {
	const spelled = normalize(root);
	const resolved = await resolvedFolder(spelled, lookup);
	const roots = new Set<string>();
	for (const start of new Set([spelled, resolved])) {
		roots.add(start);
		const checkout = await checkoutAbove(start, lookup);
		if (checkout) roots.add(checkout);
	}
	rootsByBuildRoot.set(
		root,
		[...roots].filter((path) => path !== '/'),
	);
	return resolved;
}

// `.git` is a folder in a clone and a file in a worktree; a lookup answers for files.
const CHECKOUT_FILES = ['pnpm-workspace.yaml', '.git', '.git/HEAD'];

async function checkoutAbove(start: string, lookup: FileLookup): Promise<string | undefined> {
	for (const folder of foldersFrom(start))
		for (const file of CHECKOUT_FILES) if (await lookup(join(folder, file))) return folder;
	return undefined;
}

// A folder is resolved through a file in it, or in the nearest folder above that has one.
async function resolvedFolder(folder: string, lookup: FileLookup): Promise<string> {
	for (const above of foldersFrom(folder))
		for (const file of ['package.json', ...CHECKOUT_FILES]) {
			const found = await lookup(join(above, file));
			if (found) return `${found.slice(0, -file.length - 1)}${folder.slice(above.length)}`;
		}
	return folder;
}

function* foldersFrom(start: string): Generator<string> {
	for (let folder = start; dirname(folder) !== folder; folder = dirname(folder)) yield folder;
}

/** `text` with every checkout path removed, as spelled raw, URI-encoded, or as a bundler-minted identifier. */
export function withoutMachinePaths(text: string, root: string | undefined): string {
	if (!root) return text;
	let stripped = text;
	// Paths under a root first, then a root spelled bare, as a query value like `?markless-router-root=<root>&` carries it.
	for (const suffix of ['/', '']) {
		for (const path of machinePathRoots(root)) {
			const encoded = encodeURIComponent(`${path}${suffix}`);
			for (const spelling of [
				`${path}${suffix}`,
				encoded,
				encoded.replaceAll('%', '_'),
				asIdentifier(encoded),
				asIdentifier(`${path}${suffix}`),
			])
				stripped = stripped.split(spelling).join('');
		}
	}
	return stripped;
}

interface Spelling {
	readonly text: string;
	// Characters that, beside the spelling, show it is the tail or head of a longer root-relative id.
	readonly inside: RegExp;
}

const PATH_CHARACTER = /[\w$.@~+%-]/;
const IDENTIFIER_CHARACTER = /[A-Za-z0-9$]/;

/**
 * Emitted files that spell one of the build's own module ids by its absolute path on this machine: raw,
 * URI-encoded, or inside a bundler-minted identifier. Only a whole module path counts, so a short root such as
 * `/src` never matches the `src` segments of root-relative ids.
 */
export function machinePathLeaks(
	bundle: Readonly<Record<string, unknown>>,
	roots: readonly string[],
	moduleIds: Iterable<string>,
): string[] {
	const { spells, needles } = spellingSearch(machinePathSpellings(moduleIds, roots), roots);
	const leaks: string[] = [];
	for (const [fileName, output] of Object.entries(bundle)) {
		const item = output as {
			type?: string;
			code?: string;
			source?: string | Uint8Array;
			map?: { toString(): string } | null;
		};
		const map = item.type === 'chunk' ? item.map?.toString() : undefined;
		if (map && spells(map)) leaks.push(`${fileName}.map`);
		const contents =
			item.type === 'chunk'
				? item.code
				: typeof item.source === 'string'
					? item.source
					: item.source instanceof Uint8Array && holdsAny(item.source, needles)
						? new TextDecoder().decode(item.source)
						: undefined;
		if (contents && spells(contents)) leaks.push(fileName);
	}
	return leaks.sort();
}

const WINDOW_BYTES = 1 << 20;

// Decoding a large binary file as one text costs seconds and twice its size in memory, so its bytes are searched in windows first.
function holdsAny(bytes: Uint8Array, needles: readonly string[]): boolean {
	const oneCharacterPerByte = new TextDecoder('latin1');
	const encoder = new TextEncoder();
	const spelled = needles.map((needle) => oneCharacterPerByte.decode(encoder.encode(needle)));
	const overlap = Math.max(0, ...spelled.map((needle) => needle.length - 1));
	for (let at = 0; at < bytes.length; at += WINDOW_BYTES) {
		const text = oneCharacterPerByte.decode(bytes.subarray(at, at + WINDOW_BYTES + overlap));
		if (spelled.some((needle) => text.includes(needle))) return true;
	}
	return false;
}

function machinePathSpellings(moduleIds: Iterable<string>, roots: readonly string[]): Spelling[] {
	const paths = new Set<string>();
	const encodedValues = new Set<string>();
	for (const id of moduleIds) {
		const queryAt = id.indexOf('?');
		const file = queryAt === -1 ? id : id.slice(0, queryAt);
		for (const candidate of new Set([file, decodedOrSelf(file)])) {
			const path = machinePathIn(candidate, roots);
			if (path) paths.add(withoutExtension(path));
		}
		// A root rides in a query value, as `?markless-router-root=<root>&` does, and a source map names it so.
		if (queryAt !== -1)
			for (const value of id.slice(queryAt + 1).split('&')) {
				const raw = value.slice(value.indexOf('=') + 1);
				if (raw !== value && machinePathIn(decodedOrSelf(raw), roots) !== null)
					encodedValues.add(encodeURIComponent(decodedOrSelf(raw)));
			}
	}
	const spellings: Spelling[] = [];
	for (const path of paths) {
		const encoded = encodeURIComponent(path);
		spellings.push(
			{ text: path, inside: PATH_CHARACTER },
			{ text: encoded, inside: PATH_CHARACTER },
			{ text: asIdentifier(path), inside: IDENTIFIER_CHARACTER },
			{ text: asIdentifier(encoded), inside: IDENTIFIER_CHARACTER },
		);
	}
	for (const encoded of encodedValues)
		spellings.push(
			{ text: encoded, inside: PATH_CHARACTER },
			{ text: asIdentifier(encoded), inside: IDENTIFIER_CHARACTER },
		);
	return spellings;
}

interface AnchoredSpellings {
	readonly anchor: string;
	// Where the anchor sits inside each spelling of this group.
	readonly offset: number;
	readonly byLength: Map<number, Map<string, RegExp[]>>;
}

// Every spelling contains a spelling of a root, so each file is searched once per root spelling, not once per module id.
function spellingSearch(
	spellings: readonly Spelling[],
	roots: readonly string[],
): { readonly spells: (text: string) => boolean; readonly needles: readonly string[] } {
	const anchors = [
		...new Set(
			roots.flatMap((root) => {
				const encoded = encodeURIComponent(root);
				return [root, encoded, asIdentifier(root), asIdentifier(encoded)];
			}),
		),
	];
	const groups = new Map<string, AnchoredSpellings>();
	const unanchored: Spelling[] = [];
	for (const spelling of spellings) {
		let anchor: string | undefined;
		let offset = -1;
		for (const candidate of anchors) {
			const at = spelling.text.indexOf(candidate);
			if (at !== -1 && (offset === -1 || at < offset)) [anchor, offset] = [candidate, at];
		}
		if (anchor === undefined) {
			unanchored.push(spelling);
			continue;
		}
		const key = `${offset}:${anchor}`;
		let group = groups.get(key);
		if (!group) groups.set(key, (group = { anchor, offset, byLength: new Map() }));
		let texts = group.byLength.get(spelling.text.length);
		if (!texts) group.byLength.set(spelling.text.length, (texts = new Map()));
		const insides = texts.get(spelling.text);
		if (insides) insides.push(spelling.inside);
		else texts.set(spelling.text, [spelling.inside]);
	}
	const spells = (text: string) => {
		for (const { anchor, offset, byLength } of groups.values())
			for (let hit = text.indexOf(anchor); hit !== -1; hit = text.indexOf(anchor, hit + 1)) {
				const at = hit - offset;
				if (at < 0) continue;
				for (const [length, texts] of byLength) {
					const insides = texts.get(text.slice(at, at + length));
					if (insides?.some((inside) => wholeAt(text, at, length, inside))) return true;
				}
			}
		return unanchored.some((spelling) => spellsAt(text, spelling));
	};
	// Every spelling contains one of these.
	const needles = [
		...new Set([...groups.values()].map(({ anchor }) => anchor)),
		...unanchored.map(({ text }) => text),
	];
	return { spells, needles };
}

function spellsAt(text: string, { text: spelling, inside }: Spelling): boolean {
	for (let at = text.indexOf(spelling); at !== -1; at = text.indexOf(spelling, at + 1))
		if (wholeAt(text, at, spelling.length, inside)) return true;
	return false;
}

function wholeAt(text: string, at: number, length: number, inside: RegExp): boolean {
	const before = text[at - 1];
	const after = text[at + length];
	if (before !== undefined && inside.test(before)) return false;
	return after === undefined || after === '.' || after === '%' || !inside.test(after);
}

function asIdentifier(value: string): string {
	return value.replace(/[^\w$]/g, '_');
}

// The absolute path a module id names under a checkout root, starting on a path boundary.
function machinePathIn(id: string, roots: readonly string[]): string | null {
	for (const root of roots) {
		const prefix = root === id ? root : `${root}/`;
		for (let at = id.indexOf(prefix); at !== -1; at = id.indexOf(prefix, at + 1)) {
			const before = id[at - 1];
			if (before !== undefined && PATH_CHARACTER.test(before)) continue;
			const end = id.indexOf(':', at);
			return end === -1 ? id.slice(at) : id.slice(at, end);
		}
	}
	return null;
}

function withoutExtension(path: string): string {
	const slash = path.lastIndexOf('/');
	const dot = path.lastIndexOf('.');
	return dot > slash + 1 ? path.slice(0, dot) : path;
}

function decodedOrSelf(value: string): string {
	try {
		return decodeURIComponent(value);
	} catch {
		return value;
	}
}
