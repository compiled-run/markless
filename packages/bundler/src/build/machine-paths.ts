import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, normalize } from 'pathe';

const rootsByBuildRoot = new Map<string, string[]>();

// The checkout's absolute paths: the build root and the workspace it sits in, as spelled and as resolved.
export function machinePathRoots(root: string): string[] {
	const cached = rootsByBuildRoot.get(root);
	if (cached) return cached;
	const roots = new Set<string>();
	for (const start of [normalize(root), realpathOrSelf(root)]) {
		roots.add(start);
		for (
			let directory = start;
			dirname(directory) !== directory;
			directory = dirname(directory)
		) {
			if (
				existsSync(join(directory, 'pnpm-workspace.yaml')) ||
				existsSync(join(directory, '.git'))
			) {
				roots.add(directory);
				break;
			}
		}
	}
	const found = [...roots].filter((path) => path !== '/');
	rootsByBuildRoot.set(root, found);
	return found;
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
	const spells = spellingSearch(machinePathSpellings(moduleIds, roots), roots);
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
					: item.source instanceof Uint8Array
						? new TextDecoder().decode(item.source)
						: undefined;
		if (contents && spells(contents)) leaks.push(fileName);
	}
	return leaks.sort();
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
): (text: string) => boolean {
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
	return (text) => {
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
			const end = id.indexOf(':', at + root.length);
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

function realpathOrSelf(path: string): string {
	try {
		return normalize(realpathSync(path));
	} catch {
		return normalize(path);
	}
}
