// The persistent half of the compile memo: each compile result is written once under a hash of the compiler's
// own files and the whole compile input, so a later build or dev server reads it back instead of compiling.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { deserialize, serialize } from 'node:v8';
import { promisify } from 'node:util';
import { threadId } from 'node:worker_threads';
import * as zlib from 'node:zlib';
import { dirname, join } from 'pathe';
import type { CompileTsrxModuleResult, PersistentCompileStore } from '@markless/compiler';

// Past this the least recently used results are removed, keeping every result the current process used.
export const DEFAULT_COMPILE_CACHE_MAX_BYTES = 1024 * 1024 * 1024;

export type PersistentCompileCache = PersistentCompileStore & {
	/** Waits for every write this process started, then trims the store to its size budget. */
	flush(): Promise<void>;
	/** Waits for every write started so far, leaving the store open for more. */
	settle(): Promise<void>;
	/** Holds `flush` until a write started elsewhere, such as on a compile worker, has finished. */
	track(write: Promise<void>): void;
	/** Type-stripped emitted code, by the exact text and mode that was stripped. */
	readonly strippedCode: PersistentTextMemo;
};

export type PersistentTextMemo = {
	get(key: string): string | undefined;
	set(key: string, value: string): void;
};

/** Runtimes without zstd in `node:zlib` (older Node, some Bun releases) build without the cache. */
export function persistentCompileCacheAvailable(): boolean {
	return typeof zlib.zstdCompress === 'function' && typeof zlib.zstdDecompressSync === 'function';
}

export function createPersistentCompileCache(input: {
	readonly directory: string;
	readonly fingerprint: string;
	readonly maxBytes?: number;
}): PersistentCompileCache {
	const used = new Set<string>();
	const writes = new Set<Promise<void>>();
	let flushed = false;
	const settle = async () => {
		while (writes.size) await Promise.all(writes);
	};
	const strippedCode = persistentTextMemo(
		join(input.directory, 'stripped-code.bin'),
		`${input.fingerprint}\0${stripperVersion()}`,
	);
	const pathOf = (source: string, key: string) => {
		const entry = compileStoreEntry(input.directory, input.fingerprint, source, key);
		used.add(entry.hash);
		return entry.path;
	};
	const unlinkedPathOf = (source: string, unlinkedKey: string) => pathOf(source, `unlinked\0${unlinkedKey}`);
	const readEntry = (path: string) => {
		let bytes: Buffer;
		try {
			bytes = readFileSync(path);
		} catch {
			return undefined;
		}
		try {
			const result = deserialize(
				zlib.zstdDecompressSync(bytes),
			) as CompileTsrxModuleResult;
			const now = new Date();
			void utimes(path, now, now).catch(() => {});
			return result;
		} catch {
			return undefined;
		}
	};
	return {
		read: (source, key) => readEntry(pathOf(source, key)),
		noteUnlinked(source, unlinkedKey, key) {
			if (flushed) return;
			const { hash } = compileStoreEntry(input.directory, input.fingerprint, source, key);
			const pending = writeStoreFile(unlinkedPathOf(source, unlinkedKey), hash).finally(() =>
				writes.delete(pending),
			);
			writes.add(pending);
		},
		readUnlinked(source, unlinkedKey) {
			let hash: string;
			try {
				hash = readFileSync(unlinkedPathOf(source, unlinkedKey), 'utf8');
			} catch {
				return undefined;
			}
			used.add(hash);
			return readEntry(storePath(input.directory, hash));
		},
		write(source, key, result) {
			// A compile that outlives its build would otherwise write after `flush` has resolved.
			if (flushed) return;
			const path = pathOf(source, key);
			let bytes: Buffer;
			try {
				bytes = serialize(result);
			} catch {
				return;
			}
			const pending = writeCompileStoreEntry(path, bytes).finally(() =>
				writes.delete(pending),
			);
			writes.add(pending);
		},
		track(write) {
			if (flushed) return;
			const pending = write.finally(() => writes.delete(pending));
			writes.add(pending);
		},
		strippedCode,
		settle,
		async flush() {
			await settle();
			flushed = true;
			await strippedCode.save();
			await trim(input.directory, input.maxBytes ?? DEFAULT_COMPILE_CACHE_MAX_BYTES, used);
		},
	};
}

/** Where one compile result lives: a hash of the compiler's fingerprint and the whole compile input. */
export function compileStoreEntry(
	directory: string,
	fingerprint: string,
	source: string,
	key: string,
): { readonly hash: string; readonly path: string } {
	const hash = createHash('sha256')
		.update(fingerprint)
		.update('\0')
		.update(key)
		.update('\0')
		.update(source)
		.digest('hex');
	return { hash, path: storePath(directory, hash) };
}

function storePath(directory: string, hash: string): string {
	return join(directory, hash.slice(0, 2), `${hash}.bin`);
}

/** Writes one serialized result; a failed write only costs a recompile next time. */
export async function writeCompileStoreEntry(path: string, bytes: Uint8Array): Promise<void> {
	try {
		await writeStoreFile(path, await promisify(zlib.zstdCompress)(bytes));
	} catch {}
}

async function writeStoreFile(path: string, content: Uint8Array | string): Promise<void> {
	try {
		await mkdir(dirname(path), { recursive: true });
		const partial = `${path}.${process.pid}.${threadId}.tmp`;
		await writeFile(partial, content);
		await rename(partial, path);
	} catch {}
}

// One file for every entry: thousands of small strips cost more to open one by one than to strip again.
// Each save keeps only the entries this build asked for, so the file tracks the app instead of growing.
function persistentTextMemo(path: string, fingerprint: string) {
	let stored: Map<string, string> | undefined;
	const kept = new Map<string, string>();
	let changed = false;
	const hashOf = (key: string) =>
		createHash('sha256').update(fingerprint).update('\0').update(key).digest('base64');
	const load = () => {
		if (stored) return stored;
		try {
			stored = new Map(
				deserialize(zlib.zstdDecompressSync(readFileSync(path))) as [string, string][],
			);
		} catch {
			stored = new Map();
		}
		return stored;
	};
	return {
		get(key: string) {
			const hash = hashOf(key);
			let value = kept.get(hash);
			if (value === undefined) {
				const loaded = load();
				value = loaded.get(hash);
				// Moved, not copied: the build holds the text it reads, so the loaded map must not hold it too.
				if (value !== undefined) {
					loaded.delete(hash);
					kept.set(hash, value);
				}
			}
			return value;
		},
		set(key: string, value: string) {
			kept.set(hashOf(key), value);
			changed = true;
		},
		async save() {
			if (!changed && load().size === 0) return;
			const packed = await promisify(zlib.zstdCompress)(serialize([...kept]));
			await mkdir(dirname(path), { recursive: true });
			const partial = `${path}.${process.pid}.tmp`;
			await writeFile(partial, packed);
			await rename(partial, path);
		},
	};
}

async function trim(directory: string, maxBytes: number, used: ReadonlySet<string>): Promise<void> {
	const files: { path: string; hash: string; bytes: number; mtime: number }[] = [];
	let total = 0;
	for (const shard of await readdir(directory).catch(() => [] as string[])) {
		for (const name of await readdir(join(directory, shard)).catch(() => [] as string[])) {
			const path = join(directory, shard, name);
			const info = await stat(path).catch(() => undefined);
			if (!info?.isFile()) continue;
			total += info.size;
			files.push({ path, hash: name.split('.')[0]!, bytes: info.size, mtime: info.mtimeMs });
		}
	}
	if (total <= maxBytes) return;
	files.sort((a, b) => a.mtime - b.mtime);
	for (const file of files) {
		if (total <= maxBytes) break;
		if (used.has(file.hash)) continue;
		await rm(file.path, { force: true });
		total -= file.bytes;
	}
}

/** A hash of every file the compiler's output depends on: its own package, the serializer it embeds, and its parsers. */
export function compilerFingerprint(): string {
	const hash = createHash('sha256');
	const compiler = packageDirectory(createRequire(import.meta.url), '@markless/compiler');
	const fromCompiler = createRequire(join(compiler, 'package.json'));
	const serializer = packageDirectory(fromCompiler, '@markless/serializer');
	for (const directory of [compiler, serializer]) hashPackage(hash, directory);
	const manifest = (from: NodeJS.Require, name: string) => {
		const path = join(packageDirectory(from, name), 'package.json');
		hash.update(readFileSync(path));
		return createRequire(path);
	};
	manifest(manifest(fromCompiler, '@markless/yuku'), 'yuku');
	manifest(fromCompiler, 'yuku-css');
	return hash.digest('hex');
}

// The type strip runs oxc through rolldown, so a rolldown upgrade invalidates every stored strip.
function stripperVersion(): string {
	try {
		return readFileSync(
			join(packageDirectory(createRequire(import.meta.url), 'rolldown'), 'package.json'),
			'utf8',
		);
	} catch {
		return 'rolldown:missing';
	}
}

// Packages that do not export their package.json are found from their entry file upward.
function packageDirectory(require: NodeJS.Require, name: string): string {
	let directory = dirname(require.resolve(name));
	while (!existsSync(join(directory, 'package.json')) && dirname(directory) !== directory)
		directory = dirname(directory);
	return directory;
}

function hashPackage(hash: ReturnType<typeof createHash>, directory: string): void {
	hash.update(readFileSync(join(directory, 'package.json')));
	for (const sub of ['src', 'dist']) {
		const root = join(directory, sub);
		if (!existsSync(root)) continue;
		for (const name of (readdirSync(root, { recursive: true }) as string[]).sort()) {
			const path = join(root, name);
			if (!statSync(path).isFile()) continue;
			hash.update(name).update('\0').update(readFileSync(path));
		}
	}
}
