// Each fence is typed by TypeScript's own language server, in a project that holds only that fence.
import { createHash } from 'node:crypto';
import {
	mkdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serverFS } from 'typescript/fs';
import { API, type Snapshot } from 'typescript/sync';
import { compileToVolarMappings } from '@markless/compiler/editor';
import { elementHover } from './html-elements.ts';
import { type Hover, type Position, TypeServer } from './type-server.ts';

/** The editor compile marks an element `unclosed` when it closed the tag for the author. */
function hasUnclosedElement(node: unknown, seen = new Set<unknown>()): boolean {
	if (!node || typeof node !== 'object' || seen.has(node)) return false;
	seen.add(node);
	if ((node as { unclosed?: unknown }).unclosed === true) return true;
	for (const [key, value] of Object.entries(node)) {
		if (key !== 'loc' && key !== 'metadata' && hasUnclosedElement(value, seen)) return true;
	}
	return false;
}

/** One resolved hover, in offsets into the fence source the caller passed in. */
export type QuickInfo = {
	readonly start: number;
	readonly length: number;
	/** The signature line an editor shows in bold, e.g. `(alias) function root(...): Element`. */
	readonly signature: string;
	/** The symbol's doc comment on one line, or empty when it has none. */
	readonly doc: string;
	/** Set for a tag, whose title is the tag in the code face and then this word, like `HTML element`. */
	readonly kind?: string;
};

export type QuickInfoService = {
	/** Every identifier in one fence that resolves to a type. Unknown languages give none. */
	queryFence(code: string, language: string): Promise<readonly QuickInfo[]>;
};

const SITE_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/** Whether a fence of this language has types to ask for, before paying for the program. */
export function hasQuickInfo(language: string): boolean {
	return language === 'tsui';
}

const PROJECT = join(SITE_ROOT, 'node_modules', '.cache', 'markless-hovers');
const CONFIG_FILE = join(PROJECT, 'tsconfig.json');
const FENCE_FILE = join(PROJECT, 'fence.tsui');

const CONFIG = JSON.stringify({
	contentMappers: [{ package: '@markless/compiler', extensions: ['.tsui'] }],
	compilerOptions: {
		allowImportingTsExtensions: true,
		jsx: 'preserve',
		lib: ['ES2023', 'DOM', 'DOM.Iterable'],
		module: 'ESNext',
		moduleResolution: 'Bundler',
		noEmit: true,
		// A relative import in a fence starts at the site root.
		rootDirs: ['.', SITE_ROOT],
		skipLibCheck: true,
		strict: true,
		target: 'ES2023',
		types: [],
	},
	files: ['fence.tsui'],
});

/** Several workers share the folder, so a file is swapped in whole and never rewritten. */
function writeOnce(path: string, text: string): void {
	try {
		if (readFileSync(path, 'utf8') === text) return;
	} catch {}
	writeFileSync(`${path}.${process.pid}`, text);
	renameSync(`${path}.${process.pid}`, path);
}

function prepareProject(): void {
	mkdirSync(PROJECT, { recursive: true });
	writeOnce(CONFIG_FILE, CONFIG);
	writeOnce(FENCE_FILE, '');
	// TypeScript looks for the content mapper only beside the config.
	try {
		symlinkSync(join(SITE_ROOT, 'node_modules'), join(PROJECT, 'node_modules'), 'dir');
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
	}
}

/** Identifier runs are the only positions worth asking the checker about. */
const IDENTIFIER = /[A-Za-z_$][\w$]*/g;

/** A doc comment as the plain sentences a tooltip reads: a closing link-only paragraph goes, other links keep their text, emphasis marks go, backticks stay. */
export function plainDoc(text: string): string {
	return flatten(
		text
			.replace(/\n\s*\n\s*\[[^\]]+\]\([^)]*\)\s*$/, '')
			.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
			.replace(/(\*\*|__)(.+?)\1/g, '$2'),
	);
}

function flatten(text: string): string {
	return text.replace(/\s+/g, ' ').trim();
}

/** What the service read from disk, so a cached answer can be checked against the disk later. */
export type QuickInfoInputRecorder = {
	read(path: string, text: string | undefined): void;
	fileExists(path: string, found: boolean): void;
	directoryExists(path: string, found: boolean): void;
	realpath(path: string, real: string): void;
	/** The service asked something the recorder cannot replay, such as a directory listing. */
	unrepeatable(): void;
};

let recorder: QuickInfoInputRecorder | undefined;

export function recordQuickInfoInputs(next: QuickInfoInputRecorder | undefined): void {
	recorder = next;
}

/** Loads each fence through the 7.1 API too, whose file system calls say what the types came from. */
class InputReader {
	#fence = '';
	#snapshot: Snapshot | undefined;
	readonly #api = new API({
		cwd: PROJECT,
		runExternalCode: true,
		fs: {
			readFile: (path) => {
				if (path === FENCE_FILE) return this.#fence;
				let text: string | undefined;
				try {
					text = readFileSync(path, 'utf8');
				} catch {}
				recorder?.read(path, text);
				return text;
			},
			fileExists: (path) => {
				const found = statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
				recorder?.fileExists(path, found);
				return found;
			},
			directoryExists: (path) => {
				const found = statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
				recorder?.directoryExists(path, found);
				return found;
			},
			realpath: (path) => {
				let real: string = path;
				try {
					real = realpathSync(path);
				} catch {}
				recorder?.realpath(path, real);
				return real;
			},
			getAccessibleEntries: () => {
				recorder?.unrepeatable();
				return serverFS.useOS;
			},
			stat: serverFS.useOS,
			writeFile: serverFS.error,
			removeFile: serverFS.error,
		},
	});

	/** False when the content mapper is down, which leaves the fence empty and its imports unread. */
	read(fence: string): boolean {
		this.#fence = fence;
		const previous = this.#snapshot;
		this.#snapshot = previous
			? previous.update({ fileNotifications: { changed: [FENCE_FILE] }, ensurePrograms: true })
			: this.#api.createSnapshot({ openProjects: [CONFIG_FILE], ensurePrograms: true });
		previous?.dispose();
		const program = this.#snapshot.getConfiguredProject(CONFIG_FILE)?.program;
		return Boolean(program?.getSourceFile(FENCE_FILE)?.text);
	}

	close(): void {
		this.#api.close();
	}
}

const READABLE_SIGNATURE_LENGTH = 90;

/** Folds the largest `{ ... }` body to `{ … }` until the line fits, so a type is shortened but never cut mid-way. */
export function readableSignature(text: string): string {
	let line = text;
	while (line.length > READABLE_SIGNATURE_LENGTH) {
		const largest = largestObjectBody(line);
		if (!largest) break;
		line = `${line.slice(0, largest.open + 1)} … ${line.slice(largest.close)}`;
	}
	return line;
}

function largestObjectBody(line: string): { open: number; close: number } | undefined {
	const opens: number[] = [];
	let largest: { open: number; close: number } | undefined;
	for (let at = 0; at < line.length; at++) {
		if (line[at] === '{') opens.push(at);
		else if (line[at] === '}' && opens.length > 0) {
			const open = opens.pop()!;
			if (line.slice(open + 1, at).trim() === '…') continue;
			if (!largest || at - open > largest.close - largest.open) largest = { open, close: at };
		}
	}
	return largest;
}

/** The signature on one line, without an alias's trailing import line, and the doc under it, without its tags, out of a hover's markdown. */
function readHover(hover: Hover): { readonly signature: string; readonly doc: string } | undefined {
	const block = /^```\w*\n([\s\S]*?)\n```/.exec(hover.contents.value);
	if (!block) return undefined;
	return {
		signature: readableSignature(flatten(block[1]!.replace(/\n(?:import|export) [^\n]*$/, ''))),
		doc: plainDoc(hover.contents.value.slice(block[0].length).split(/\n\*@\w/, 1)[0]!),
	};
}

function lineStartsOf(code: string): readonly number[] {
	return [0, ...[...code.matchAll(/\n/g)].map((match) => match.index + 1)];
}

const CANNOT_FIND_NAME = 2304;

/** Shows the server the fence. A fragment leaves out its `@markless/core` import, and without one every value it derives is `any`. */
async function showWithCoreImports(server: TypeServer, code: string): Promise<string> {
	await server.show(code);
	const lineStarts = lineStartsOf(code);
	const offsetOf = ({ line, character }: Position) => lineStarts[line]! + character;
	const missing = new Set<string>();
	for (const { code: problem, range } of await server.problems())
		if (Number(problem) === CANNOT_FIND_NAME)
			missing.add(code.slice(offsetOf(range.start), offsetOf(range.end)));
	if (missing.size === 0) return code;
	const imported = `${code}\nimport { ${[...missing].sort().join(', ')} } from '@markless/core';\n`;
	await server.show(imported);
	return imported;
}

/** A tag name written straight after `<` or `</`, which the checker reads as a property of the element table. */
function isIntrinsicTag(code: string, start: number, length: number, signature: string): boolean {
	if (!signature.startsWith('(property) ')) return false;
	const before = code.slice(Math.max(0, start - 2), start);
	return (before.endsWith('<') || before === '</') && code[start + length] !== '.';
}

/** Every hover in the fence the server shows; an import added behind it is not asked about. */
async function askFence(server: TypeServer, code: string): Promise<readonly QuickInfo[]> {
	const lineStarts = lineStartsOf(code);
	const offsetOf = ({ line, character }: Position) => lineStarts[line]! + character;
	let line = 0;
	const answers = await Promise.all(
		[...code.matchAll(IDENTIFIER)].map(({ index }) => {
			while (line + 1 < lineStarts.length && lineStarts[line + 1]! <= index) line += 1;
			return server.hover({ line, character: index - lineStarts[line]! });
		}),
	);
	const found = new Map<number, QuickInfo>();
	for (const answer of answers) {
		if (!answer?.range) continue;
		const info = readHover(answer);
		if (!info?.signature || info.signature.startsWith('module ')) continue;
		const start = offsetOf(answer.range.start);
		const length = offsetOf(answer.range.end) - start;
		if (length <= 0 || found.has(start)) continue;
		if (isIntrinsicTag(code, start, length, info.signature)) {
			const element = elementHover(code.slice(start, start + length));
			if (element) found.set(start, { ...element, length, start });
			continue;
		}
		// A module's own signature is its path on the build machine.
		const signature = info.signature.startsWith('(alias) module ')
			? `import ${code.slice(start, start + length)}`
			: info.signature;
		found.set(start, { doc: info.doc, length, signature, start });
	}
	return [...found.values()];
}

/** TypeScript gives the content mapper 5 s to start, and a server that lost it answers every hover with nothing and no error. */
async function mapsFences(server: TypeServer, shown: string): Promise<boolean> {
	// Written before the open fence, which may end half way and whose imports stay loaded.
	await server.show(`export const mapped = 1;\n${shown}`);
	return (await server.hover({ line: 0, character: 'export const '.length })) !== null;
}

const STARTS = 3;

/** The hovers of one fence, from a server that is known to compile it. */
async function askMapped(service: Shared, code: string): Promise<readonly QuickInfo[]> {
	for (let start = 1; start <= STARTS; start++) {
		const shown = await showWithCoreImports(service.server, code);
		const asked = askFence(service.server, code);
		const recorded = !recorder || (service.inputs ??= new InputReader()).read(shown);
		const found = await asked;
		const mapped = await mapsFences(service.server, shown);
		if (mapped && recorded) return found;
		if (!mapped) {
			service.server.stop();
			service.server = new TypeServer(PROJECT, FENCE_FILE);
		}
		if (!recorded) {
			service.inputs?.close();
			service.inputs = undefined;
		}
	}
	throw new Error(
		`TypeScript could not run the content mapper of @markless/compiler in ${STARTS} tries, so this example would lose its type tooltips:\n${code}`,
	);
}

type Shared = {
	server: TypeServer;
	inputs: InputReader | undefined;
	/** The one open file holds one fence at a time. */
	turn: Promise<unknown>;
};

let shared: Shared | undefined;

function startShared(): Shared {
	prepareProject();
	return { server: new TypeServer(PROJECT, FENCE_FILE), inputs: undefined, turn: Promise.resolve() };
}

/** Whether the author left a tag open, or the fence does not compile at all. */
function hasNoTypes(code: string): boolean {
	try {
		return hasUnclosedElement(compileToVolarMappings(code, FENCE_FILE, { loose: true }).sourceAst);
	} catch {
		return true;
	}
}

export function createQuickInfoService(): QuickInfoService {
	shared ??= startShared();
	const service = shared;
	const cache = new Map<string, Promise<readonly QuickInfo[]>>();

	return {
		queryFence(code: string, language: string): Promise<readonly QuickInfo[]> {
			if (!hasQuickInfo(language)) return Promise.resolve([]);
			const key = createHash('sha256').update(code).digest('hex');
			let answer = cache.get(key);
			if (!answer) {
				// A docs snippet that opens a tag without closing it describes a prop, not code to type.
				if (hasNoTypes(code)) answer = Promise.resolve([]);
				else {
					answer = service.turn.then(() => askMapped(service, code));
					service.turn = answer.catch(() => {});
				}
				cache.set(key, answer);
			}
			return answer;
		},
	};
}
