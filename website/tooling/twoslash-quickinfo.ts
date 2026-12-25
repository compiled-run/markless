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
import { type Hover, TypeServer } from './type-server.ts';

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
};

export type QuickInfoService = {
	/** Every identifier in one fence that resolves to a type. Unknown languages give none. */
	queryFence(code: string, language: string): Promise<readonly QuickInfo[]>;
};

const SITE_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));

/** Whether a fence of this language has types to ask for, before paying for the program. */
export function hasQuickInfo(language: string): boolean {
	return language === 'tsrx';
}

const PROJECT = join(SITE_ROOT, 'node_modules', '.cache', 'markless-hovers');
const CONFIG_FILE = join(PROJECT, 'tsconfig.json');
const FENCE_FILE = join(PROJECT, 'fence.tsrx');

const CONFIG = JSON.stringify({
	contentMappers: [{ package: '@tsrx/content-mapper', extensions: ['.tsrx'] }],
	tsrx: { compiler: '@markless/compiler/editor' },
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
	files: ['fence.tsrx'],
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

	read(fence: string): void {
		this.#fence = fence;
		const previous = this.#snapshot;
		this.#snapshot = previous
			? previous.update({ fileNotifications: { changed: [FENCE_FILE] }, ensurePrograms: true })
			: this.#api.createSnapshot({ openProjects: [CONFIG_FILE], ensurePrograms: true });
		previous?.dispose();
	}
}

/** The first line of the signature and the doc under it, without its tags, out of a hover's markdown. */
function readHover(hover: Hover): { readonly signature: string; readonly doc: string } | undefined {
	const block = /^```\w*\n([\s\S]*?)\n```/.exec(hover.contents.value);
	if (!block) return undefined;
	return {
		signature: flatten(block[1]!.split('\n', 1)[0]!),
		doc: plainDoc(hover.contents.value.slice(block[0].length).split(/\n\*@\w/, 1)[0]!),
	};
}

async function askFence(server: TypeServer, code: string): Promise<readonly QuickInfo[]> {
	await server.show(code);
	const lineStarts = [0, ...[...code.matchAll(/\n/g)].map((match) => match.index + 1)];
	const offsetOf = (position: { line: number; character: number }) =>
		lineStarts[position.line]! + position.character;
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
		// A module's own signature is its path on the build machine.
		const signature = info.signature.startsWith('(alias) module ')
			? `import ${code.slice(start, start + length)}`
			: info.signature;
		found.set(start, { doc: info.doc, length, signature, start });
	}
	return [...found.values()];
}

type Shared = {
	readonly server: TypeServer;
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
				answer = hasNoTypes(code)
					? Promise.resolve([])
					: service.turn.then(async () => {
							const asked = askFence(service.server, code);
							if (recorder) (service.inputs ??= new InputReader()).read(code);
							return asked;
						});
				service.turn = answer.catch(() => {});
				cache.set(key, answer);
			}
			return answer;
		},
	};
}
