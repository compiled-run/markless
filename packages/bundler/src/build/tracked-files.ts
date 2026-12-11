// Files an app imports (specs/framework/15-static-assets.md): which closures reach them, and when each is fetched.
import { joinURL } from 'ufo';
import { MARKLESS_ASSETS } from './chunking.ts';
import type {
	InteractionConsumer,
	InteractionConsumerKind,
	RouteInteractionClosures,
} from './interaction-closures.ts';
import type { PartFileUse } from './parts.ts';

export { MARKLESS_ASSETS };

/** Module meta key under which the build records that a module stands for a file. */
export const FILE_MODULE_META = 'markless:file';

/** A file module: its source path (relative to the root), its content-named output path, and its size. */
export type FileModule = {
	readonly source: string;
	readonly fileName: string;
	readonly bytes: number;
};

export type TrackedFileAs = 'image' | 'font' | 'fetch';

export const FILE_FETCHED = {
	headPreload: 'first render (head preload)',
	byBrowser: 'when markup or CSS shows it',
	clientRender: 'client render',
	importerRuns: 'when the code importing it runs',
	intent: 'control intent: ',
	idle: 'idle, when the connection allows',
} as const;

export type TrackedFileUse = {
	readonly route: string;
	readonly consumer: string;
	readonly kind: InteractionConsumerKind;
	/** The consumer's place in its route's list: the order the page's controls come in. */
	readonly order: number;
	/** Set when the consumer reaches the file only through a part it loads with `import()`: that part's module. */
	readonly part?: string;
	/** For a part's file: how many parts lie between the consumer and the file. */
	readonly depth?: number;
};

export type TrackedFile = {
	/** Source path, relative to the app root. */
	readonly file: string;
	/** Content-named path under the client output. */
	readonly emitted: string;
	readonly bytes: number;
	readonly mediaType?: string;
	readonly as: TrackedFileAs;
	readonly usedBy: readonly TrackedFileUse[];
	/** Per route that reaches the file: when it is fetched there. */
	readonly fetched: Readonly<Record<string, readonly string[]>>;
	/** Per route: bytes the file adds before the page's first input. */
	readonly firstLoadBytes: Readonly<Record<string, number>>;
};

export type TrackedFilesRecord = {
	readonly version: 2;
	readonly files: readonly TrackedFile[];
};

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

/**
 * Only files code reads are fetched ahead. An image is fetched by the browser when markup or CSS shows it, and a font
 * when text in its face is shown; fetching either ahead risks bytes for a value the page never shows.
 */
export const fetchedAhead = (as: TrackedFileAs) => as === 'fetch';

/** When a page fetches a file, from the consumers of that page that reach it. */
function fetchedOn(reaching: readonly InteractionConsumer[], as: TrackedFileAs): string[] {
	if (!fetchedAhead(as))
		return [as === 'image' ? FILE_FETCHED.byBrowser : FILE_FETCHED.importerRuns];
	if (reaching.some((consumer) => consumer.kind === 'boot')) return [FILE_FETCHED.headPreload];
	const when = new Set<string>();
	for (const consumer of reaching) {
		if (consumer.kind === 'render') when.add(FILE_FETCHED.clientRender);
		else {
			when.add(`${FILE_FETCHED.intent}${consumer.key}`);
			when.add(FILE_FETCHED.idle);
		}
	}
	return [...when];
}

// A file reached only through a part waits for idle: what a step's code may load later is never fetched with the page.
function fetchedThroughParts(as: TrackedFileAs): string[] {
	if (fetchedAhead(as)) return [FILE_FETCHED.idle];
	return [as === 'image' ? FILE_FETCHED.byBrowser : FILE_FETCHED.importerRuns];
}

/** The record of every file module the client build reached. */
export function trackedFilesRecord(input: {
	readonly fileModules: ReadonlyMap<string, FileModule>;
	readonly closures: readonly RouteInteractionClosures[];
	/** Files steps reach through the parts they load (specs/framework/17-parts.md). */
	readonly partUses?: readonly PartFileUse[];
	readonly display?: (id: string) => string;
}): TrackedFilesRecord | undefined {
	if (input.fileModules.size === 0) return undefined;
	const idsBySource = new Map<string, { file: FileModule; ids: string[] }>();
	for (const [id, file] of input.fileModules) {
		const entry = idsBySource.get(file.source) ?? { file, ids: [] };
		entry.ids.push(id);
		idsBySource.set(file.source, entry);
	}
	const modulesOf = memberships();
	const partUsesOf = new Map<string, PartFileUse[]>();
	for (const use of input.partUses ?? []) {
		const uses = partUsesOf.get(use.file) ?? [];
		uses.push(use);
		partUsesOf.set(use.file, uses);
	}
	const files: TrackedFile[] = [];
	for (const [source, { file, ids }] of [...idsBySource].sort(([a], [b]) => (a < b ? -1 : 1))) {
		const mediaType = fileMediaType(source);
		const as = trackedFileAs(mediaType);
		const usedBy: TrackedFileUse[] = [];
		const fetched: Record<string, string[]> = {};
		const firstLoadBytes: Record<string, number> = {};
		for (const route of input.closures) {
			const reaching = route.consumers.filter((consumer) =>
				ids.some((id) => modulesOf(consumer).has(id)),
			);
			const throughParts = ids
				.flatMap((id) => partUsesOf.get(id) ?? [])
				.filter((use) => use.route === route.route && !reaching.some((consumer) => consumer.key === use.consumer));
			if (!reaching.length && !throughParts.length) continue;
			for (const consumer of reaching)
				usedBy.push({
					route: route.route,
					consumer: consumer.key,
					kind: consumer.kind,
					order: route.consumers.indexOf(consumer),
				});
			for (const use of throughParts)
				usedBy.push({
					route: route.route,
					consumer: use.consumer,
					kind: use.kind,
					order: use.order,
					part: input.display?.(use.part) ?? use.part,
					depth: use.depth,
				});
			const when = new Set([
				...(reaching.length ? fetchedOn(reaching, as) : []),
				...(throughParts.length ? fetchedThroughParts(as) : []),
			]);
			fetched[route.route] = [...when];
			firstLoadBytes[route.route] = fetched[route.route]!.includes(FILE_FETCHED.headPreload)
				? file.bytes
				: 0;
		}
		files.push({
			file: source,
			emitted: file.fileName,
			bytes: file.bytes,
			...(mediaType ? { mediaType } : {}),
			as,
			usedBy,
			fetched: usedBy.length ? fetched : { '*': [FILE_FETCHED.importerRuns] },
			firstLoadBytes,
		});
	}
	return { version: 2, files };
}

// Many files test one consumer's closure, so each closure becomes a set once.
function memberships() {
	const sets = new WeakMap<object, ReadonlySet<string>>();
	return (consumer: { readonly modules: readonly string[] }) => {
		let set = sets.get(consumer);
		if (!set) sets.set(consumer, (set = new Set(consumer.modules)));
		return set;
	};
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
	readonly as: 'fetch';
	readonly crossOrigin: 'anonymous';
	readonly fetchPriority: 'low';
};

/** Per route: head preloads for the files its first render's code reads. */
export function routeFilePreloads(
	record: TrackedFilesRecord | undefined,
	base: string,
): Record<string, TrackedFilePreload[]> {
	const routes: Record<string, TrackedFilePreload[]> = {};
	for (const file of record?.files ?? [])
		for (const [route, when] of Object.entries(file.fetched))
			if (when.includes(FILE_FETCHED.headPreload))
				(routes[route] ??= []).push({
					href: joinURL(base, file.emitted),
					as: 'fetch',
					crossOrigin: 'anonymous',
					fetchPriority: 'low',
				});
	return routes;
}

/** A file a page may fetch at idle: its URL and size, so the page can stay within its budget. */
export type IdleFile = readonly [href: string, bytes: number];

/**
 * Per route: the files only its controls reach, and the files of the parts its steps load, in the order of the first
 * step that reaches each (nearer parts first), for the page to fetch at idle when the connection allows.
 */
export function routeIdleFiles(
	record: TrackedFilesRecord | undefined,
	base: string,
): Record<string, IdleFile[]> {
	const byRoute = new Map<
		string,
		{ readonly file: IdleFile; readonly order: number; readonly depth: number }[]
	>();
	for (const file of record?.files ?? []) {
		if (!fetchedAhead(file.as)) continue;
		for (const [route, when] of Object.entries(file.fetched)) {
			if (!when.includes(FILE_FETCHED.idle)) continue;
			const first = file.usedBy
				.filter((use) => use.route === route)
				.sort((a, b) => a.order - b.order || (a.depth ?? 0) - (b.depth ?? 0))[0]!;
			const listed = byRoute.get(route) ?? [];
			listed.push({
				file: [joinURL(base, file.emitted), file.bytes],
				order: first.order,
				depth: first.depth ?? 0,
			});
			byRoute.set(route, listed);
		}
	}
	const routes: Record<string, IdleFile[]> = {};
	for (const [route, listed] of byRoute)
		routes[route] = listed
			.sort((a, b) => a.order - b.order || a.depth - b.depth)
			.map(({ file }) => file);
	return routes;
}

/**
 * Appended to a file module of the client build: evaluating it, with the code that imports it (a control's handler at
 * intent, or the code its step runs), starts a low-priority fetch of the file. The module imports itself for its URL.
 */
export function fileAnnouncementSource(id: string, fetchAheadModule: string): string | undefined {
	if (!fetchedAhead(trackedFileAs(fileMediaType(id)))) return undefined;
	return `import __marklessFile from ${JSON.stringify(id)};\nimport { fetchAhead as __marklessFetchAhead } from ${JSON.stringify(fetchAheadModule)};\n__marklessFetchAhead(__marklessFile);\n`;
}
