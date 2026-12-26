import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, link, mkdir, open, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join, relative } from 'pathe';
import type { Plugin, ResolvedConfig } from 'vite';
import { marklessRuntimeSpecifierId } from '../build/delegate-loader.ts';
import {
	FILE_MODULE_META,
	fileAnnouncementSource,
	type FileModule,
} from '../build/tracked-files.ts';

/** Whether Vite loaded a module as one of its asset types (its own record on the module). */
export function isViteAssetModule(meta: Readonly<Record<string, unknown>> | undefined): boolean {
	return meta?.['vite:asset'] === true;
}

/** The file a module stands for, when Markless made it a file module. */
export function fileModuleOf(
	meta: Readonly<Record<string, unknown>> | undefined,
): FileModule | undefined {
	return meta?.[FILE_MODULE_META] as FileModule | undefined;
}

type Hashed = { readonly size: number; readonly mtimeMs: number; readonly hash: string };

const SNIFF_BYTES = 8192;
const HASH_CACHE = 'node_modules/.cache/markless/file-hashes.json';

/**
 * An imported file whose type Vite does not know (a model, a binary data file) becomes a file module when no plugin
 * loads it and its bytes are not text: its value is the URL of the file under build/assets/, named by its content, and
 * the file is linked into the output when the bundle is written. Vite's own asset types and `?url` requests stay Vite's.
 */
export function fileModulesPlugins(): Plugin[] {
	let config: ResolvedConfig;
	let cache = new Map<string, Hashed>();
	let cacheChanged = false;
	const written = new Map<string, string>();
	let fetchAheadModule: string | undefined;

	const hashOf = async (file: string) => {
		const { size, mtimeMs } = await stat(file);
		const known = cache.get(file);
		if (known && known.size === size && known.mtimeMs === mtimeMs) return known;
		const hash = createHash('sha256');
		for await (const chunk of createReadStream(file)) hash.update(chunk as Buffer);
		const hashed = { size, mtimeMs, hash: hash.digest('base64url').slice(0, 10) };
		cache.set(file, hashed);
		cacheChanged = true;
		return hashed;
	};

	const isText = async (file: string) => {
		const handle = await open(file, 'r');
		try {
			const { buffer, bytesRead } = await handle.read(
				Buffer.alloc(SNIFF_BYTES),
				0,
				SNIFF_BYTES,
				0,
			);
			const head = buffer.subarray(0, bytesRead);
			if (head.includes(0)) return false;
			try {
				new TextDecoder('utf-8', { fatal: true }).decode(head, {
					stream: bytesRead === SNIFF_BYTES,
				});
				return true;
			} catch {
				return false;
			}
		} finally {
			await handle.close();
		}
	};

	// The environment a file module is built for: where the app root is, its public base, and whether it runs in the browser.
	type Target = { readonly root: string; readonly base: string; readonly consumer: string };

	async function fileModule(environment: Target, id: string, file: string) {
		const source = relative(environment.root, file);
		if (config.command === 'serve') {
			const url = source.startsWith('..') ? `/@fs${file}` : `/${source}`;
			return { code: `export default ${JSON.stringify(url)};\n` };
		}
		const { size, hash } = await hashOf(file);
		const extension = extname(file);
		const fileName = `build/assets/${basename(file, extension)}-${hash}${extension}`;
		written.set(fileName, file);
		const url = `${environment.base}${fileName}`;
		const meta: FileModule = { source, fileName, bytes: size };
		const client = environment.consumer === 'client';
		fetchAheadModule ??= marklessRuntimeSpecifierId('@markless/web/fns/fetch-ahead');
		const announcement =
			client && fetchAheadModule ? fileAnnouncementSource(id, fetchAheadModule) : undefined;
		return {
			code: `export default ${JSON.stringify(url)};\n${announcement ?? ''}`,
			moduleSideEffects: !!announcement,
			meta: { [FILE_MODULE_META]: meta },
		};
	}

	// A module id as a file on disk and its request query; virtual and relative ids are not files.
	const requestOf = (id: string) => {
		if (id.startsWith('\0')) return undefined;
		const [file, query = ''] = id.split('?');
		return isAbsolute(file!) ? { file: file!, query: new URLSearchParams(query) } : undefined;
	};

	return [
		{
			name: 'markless:file-modules',
			enforce: 'pre',
			async configResolved(resolved) {
				config = resolved;
				if (config.command !== 'build') return;
				try {
					cache = new Map(
						Object.entries(
							JSON.parse(await readFile(join(config.root, HASH_CACHE), 'utf8')),
						),
					);
				} catch {
					cache = new Map();
				}
			},
			// A root path names a file in public/ when no module answers it; the file is tracked like any other.
			resolveId: {
				order: 'post',
				async handler(source) {
					if (!source.startsWith('/') || !config.publicDir) return null;
					const [path, query] = source.split('?');
					const file = join(config.publicDir, path!);
					return (await stat(file).catch(() => undefined))?.isFile()
						? `${file}${query ? `?${query}` : ''}`
						: null;
				},
			},
			// A file Vite loads as an asset keeps Vite's name, the one CSS url() gets too; it only learns to fetch itself.
			transform: {
				order: 'post',
				handler(code, id) {
					if (config.command !== 'build' || this.environment.config.consumer !== 'client') return null;
					if (!isViteAssetModule(this.getModuleInfo(id)?.meta)) return null;
					fetchAheadModule ??= marklessRuntimeSpecifierId('@markless/web/fns/fetch-ahead');
					const announcement = fetchAheadModule && fileAnnouncementSource(id, fetchAheadModule);
					return announcement ? { code: `${code}\n${announcement}`, map: null, moduleSideEffects: true } : null;
				},
			},
			async writeBundle(options) {
				if (this.environment.config.consumer !== 'client' || !options.dir) return;
				for (const [fileName, file] of written) {
					const target = join(options.dir, fileName);
					if (await stat(target).catch(() => undefined)) continue;
					await mkdir(dirname(target), { recursive: true });
					await link(file, target).catch(() => copyFile(file, target));
				}
				if (!cacheChanged) return;
				const path = join(config.root, HASH_CACHE);
				await mkdir(dirname(path), { recursive: true });
				await writeFile(path, JSON.stringify(Object.fromEntries(cache)));
				cacheChanged = false;
			},
		},
		{
			name: 'markless:binary-file-modules',
			// Last: only a module no other plugin loaded, and only when its bytes are not text.
			load: {
				order: 'post',
				async handler(id) {
					const request = requestOf(id);
					if (!request || [...request.query.keys()].length) return null;
					if (!(await stat(request.file).catch(() => undefined))?.isFile()) return null;
					if (await isText(request.file)) return null;
					return fileModule(this.environment.config, id, request.file);
				},
			},
		},
	];
}
