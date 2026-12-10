// Files an app imports as URLs (specs/framework/15-static-assets.md): which closures reach them, when each is fetched.
import { gzipSync } from 'node:zlib';
import { joinURL } from 'ufo';
import { relative } from 'pathe';
import { MARKLESS_ASSETS } from './chunking.ts';
import type { InteractionConsumerKind, RouteInteractionClosures } from './interaction-closures.ts';

export { MARKLESS_ASSETS };

export type TrackedFileAs = 'image' | 'font' | 'fetch';

export const FILE_FETCHED = {
	headPreload: 'first render (head preload)',
	clientRender: 'client render',
	importerRuns: 'when the code importing it runs',
	intent: 'control intent: ',
} as const;

export type TrackedFileUse = {
	readonly route: string;
	readonly consumer: string;
	readonly kind: InteractionConsumerKind;
};

export type TrackedFile = {
	/** Source path, relative to the app root. */
	readonly file: string;
	/** Emitted name under the client output; absent (and sizes 0) when the file was inlined as a `data:` URL. */
	readonly emitted?: string;
	readonly bytes: number;
	readonly gzipBytes: number;
	readonly mediaType?: string;
	readonly as: TrackedFileAs;
	readonly inlined: boolean;
	readonly usedBy: readonly TrackedFileUse[];
	/** Per route that reaches the file: when it is fetched there. */
	readonly fetched: Readonly<Record<string, readonly string[]>>;
	/** Per route: bytes the file adds before the page's first input. */
	readonly firstLoadBytes: Readonly<Record<string, number>>;
};

export type TrackedFilesRecord = {
	readonly version: 1;
	readonly files: readonly TrackedFile[];
};

export type EmittedFile = { readonly fileName: string; readonly source: string | Uint8Array };

// Media types of the files a browser decodes or a module fetches; anything else is fetched untyped.
const MEDIA_TYPES: Readonly<Record<string, string>> = {
	avif: 'image/avif',
	gif: 'image/gif',
	ico: 'image/x-icon',
	jpeg: 'image/jpeg',
	jpg: 'image/jpeg',
	png: 'image/png',
	svg: 'image/svg+xml',
	webp: 'image/webp',
	otf: 'font/otf',
	ttf: 'font/ttf',
	woff: 'font/woff',
	woff2: 'font/woff2',
	aac: 'audio/aac',
	flac: 'audio/flac',
	m4a: 'audio/mp4',
	mp3: 'audio/mpeg',
	ogg: 'audio/ogg',
	opus: 'audio/ogg',
	wav: 'audio/wav',
	mp4: 'video/mp4',
	webm: 'video/webm',
	csv: 'text/csv',
	glb: 'model/gltf-binary',
	gltf: 'model/gltf+json',
	json: 'application/json',
	txt: 'text/plain',
};

export function fileMediaType(path: string): string | undefined {
	const name = path.split(/[?#]/)[0]!;
	const dot = name.lastIndexOf('.');
	return dot < 0 ? undefined : MEDIA_TYPES[name.slice(dot + 1).toLowerCase()];
}

export function trackedFileAs(mediaType: string | undefined): TrackedFileAs {
	if (mediaType?.startsWith('image/')) return 'image';
	if (mediaType?.startsWith('font/')) return 'font';
	return 'fetch';
}

/** The record of every file module the client build reached, joined to the file Vite emitted for it. */
export function trackedFilesRecord(input: {
	readonly root: string;
	readonly fileModules: ReadonlySet<string>;
	readonly closures: readonly RouteInteractionClosures[];
	// Emitted files by the source path Vite recorded for them (`originalFileNames`, relative to the root).
	readonly emitted: ReadonlyMap<string, EmittedFile>;
}): TrackedFilesRecord | undefined {
	if (input.fileModules.size === 0) return undefined;
	const bySource = new Map<string, string[]>();
	for (const id of input.fileModules) {
		const file = relative(input.root, id.split('?')[0]!);
		(bySource.get(file) ?? bySource.set(file, []).get(file)!).push(id);
	}
	const files: TrackedFile[] = [];
	for (const [file, ids] of [...bySource].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
		const emitted = input.emitted.get(file);
		const bytes =
			emitted === undefined
				? undefined
				: typeof emitted.source === 'string'
					? new TextEncoder().encode(emitted.source)
					: emitted.source;
		const mediaType = fileMediaType(file);
		const as = trackedFileAs(mediaType);
		const usedBy: TrackedFileUse[] = [];
		const fetched: Record<string, string[]> = {};
		const firstLoadBytes: Record<string, number> = {};
		for (const route of input.closures) {
			const reaching = route.consumers.filter((consumer) =>
				ids.some((id) => consumer.modules.includes(id)),
			);
			if (!reaching.length) continue;
			for (const consumer of reaching)
				usedBy.push({ route: route.route, consumer: consumer.key, kind: consumer.kind });
			const boot = reaching.some((consumer) => consumer.kind === 'boot');
			const when = new Set<string>();
			if (boot)
				when.add(
					as === 'font' || !emitted
						? FILE_FETCHED.importerRuns
						: FILE_FETCHED.headPreload,
				);
			else
				for (const consumer of reaching)
					when.add(
						consumer.kind === 'render'
							? FILE_FETCHED.clientRender
							: `${FILE_FETCHED.intent}${consumer.key}`,
					);
			fetched[route.route] = [...when];
			firstLoadBytes[route.route] = boot && emitted ? (bytes?.byteLength ?? 0) : 0;
		}
		files.push({
			file,
			...(emitted ? { emitted: emitted.fileName } : {}),
			bytes: bytes?.byteLength ?? 0,
			gzipBytes: bytes ? gzipSync(bytes).length : 0,
			...(mediaType ? { mediaType } : {}),
			as,
			inlined: !emitted,
			usedBy,
			fetched: usedBy.length ? fetched : { '*': [FILE_FETCHED.importerRuns] },
			firstLoadBytes,
		});
	}
	return { version: 1, files };
}

export function trackedFilesFromBundle(
	bundle: Readonly<Record<string, unknown>>,
): TrackedFilesRecord | undefined {
	const asset = bundle[MARKLESS_ASSETS] as
		| { readonly type?: string; readonly source?: string | Uint8Array }
		| undefined;
	if (asset?.type !== 'asset' || asset.source === undefined) return undefined;
	return JSON.parse(
		typeof asset.source === 'string' ? asset.source : new TextDecoder().decode(asset.source),
	) as TrackedFilesRecord;
}

export type TrackedFilePreload = {
	readonly href: string;
	readonly as: TrackedFileAs;
	readonly type?: string;
	readonly crossOrigin?: 'anonymous';
	readonly fetchPriority?: 'low';
};

/** Per route: the head preloads for files its first render's code needs, in the record's order. */
export function routeFilePreloads(
	record: TrackedFilesRecord | undefined,
	base: string,
): Record<string, TrackedFilePreload[]> {
	const routes: Record<string, TrackedFilePreload[]> = {};
	for (const file of record?.files ?? []) {
		if (!file.emitted) continue;
		for (const [route, when] of Object.entries(file.fetched)) {
			if (!when.includes(FILE_FETCHED.headPreload)) continue;
			(routes[route] ??= []).push({
				href: joinURL(base, file.emitted),
				as: file.as,
				...(file.as === 'image' && file.mediaType ? { type: file.mediaType } : {}),
				...(file.as === 'fetch' ? { crossOrigin: 'anonymous', fetchPriority: 'low' } : {}),
			});
		}
	}
	return routes;
}

/**
 * Appended to a file module of the client build: evaluating it (with the code that imports it, at that code's
 * intent or first run) starts a low-priority fetch of the file. The module imports itself for its own URL.
 */
export function fileAnnouncementSource(id: string, fetchAheadModule: string): string | undefined {
	const as = trackedFileAs(fileMediaType(id));
	if (as === 'font') return undefined;
	return `\nimport __marklessFile from ${JSON.stringify(id)};\nimport { fetchAhead as __marklessFetchAhead } from ${JSON.stringify(fetchAheadModule)};\n__marklessFetchAhead(__marklessFile, ${JSON.stringify(as)});\n`;
}
