import { dirname, join, relative } from 'pathe';
import { chunkDynamicImports, mayContainDynamicImport } from './chunk-ast.ts';
import { unusedName } from './dynamic-import-preloads.ts';

type StyledChunk = {
	readonly type: 'chunk';
	readonly fileName: string;
	readonly imports: readonly string[];
	readonly facadeModuleId?: string | null;
	code: string;
	readonly viteMetadata?: { readonly importedCss?: Set<string> };
};

/** Per chunk that carries CSS: its stylesheets. */
export type ChunkStylesheets = ReadonlyMap<string, readonly string[]>;

const LOADER = '__marklessWithStylesheets';
// Free names are read off globalThis, so no binding of the chunk shadows them. The document says what is loaded: a link
// without a sheet is still loading (a failed one has a sheet), unless it is disabled. A link that fails is taken out, so
// the next try loads it again. A page that listens for Vite's documented vite:preloadError hears of the failure.
const loaderSource = (name: string) =>
	`function ${name}(load,sheets){const g=globalThis,page=g.document;if(!page?.head)return load();return g.Promise.all(sheets.map(sheet=>{const href=new g.URL(sheet,import.meta.url).href;let link=[...page.querySelectorAll("link[rel~=stylesheet]:not([disabled])")].find(link=>link.href===href);if(!link){const nonce=page.querySelector("meta[property=csp-nonce]");link=page.createElement("link");link.rel="stylesheet";link.crossOrigin="";if(nonce)link.nonce=nonce.nonce||nonce.getAttribute("nonce");link.href=href;page.head.append(link)}if(!link.sheet)return new g.Promise((done,fail)=>{link.addEventListener("load",done);link.addEventListener("error",()=>{link.remove();fail(new g.Error("Unable to load the stylesheet "+href))})})})).then(()=>load()).catch(error=>{const event=new g.Event("vite:preloadError",{cancelable:true});event.payload=error;g.dispatchEvent(event);if(!event.defaultPrevented)throw error})}`;

/** Read before Vite deletes the chunks that hold nothing but CSS. */
export function chunkStylesheets(bundle: Readonly<Record<string, unknown>>): ChunkStylesheets {
	return new Map(
		Object.values(bundle).flatMap((output) => {
			if (!isStyledChunk(output)) return [];
			const sheets = [...(output.viteMetadata?.importedCss ?? [])];
			return sheets.length ? [[output.fileName, sheets] as const] : [];
		}),
	);
}

/**
 * Settles what Vite leaves to its preload helper: an import() of a chunk Vite deleted because it held only CSS
 * resolves at once, and, unless the host's documents link every stylesheet, an import() whose target needs a
 * stylesheet the page may not have waits for it.
 */
export function settleLazyStylesheets(
	bundle: Readonly<Record<string, unknown>>,
	written: ChunkStylesheets,
	documentStylesheets: boolean,
): void {
	const chunks = new Map(
		Object.values(bundle)
			.filter(isStyledChunk)
			.map((chunk) => [chunk.fileName, chunk]),
	);
	const deleted = [...written.keys()].some((fileName) => !chunks.has(fileName));
	if (written.size === 0 || (documentStylesheets && !deleted)) return;
	const closures = new Map<string, ReadonlySet<string>>();
	const sheetsOf = (fileName: string): ReadonlySet<string> => {
		const known = closures.get(fileName);
		if (known) return known;
		const sheets = new Set<string>();
		const seen = new Set([fileName]);
		for (const reached of seen) {
			const chunk = chunks.get(reached);
			for (const imported of chunk?.imports ?? []) seen.add(imported);
			for (const sheet of chunk?.viteMetadata?.importedCss ?? written.get(reached) ?? [])
				sheets.add(sheet);
		}
		closures.set(fileName, sheets);
		return sheets;
	};
	// Vite links an HTML file's static stylesheets in it, so every page has the ones all HTML files share.
	const [first, ...others] = [...chunks.values()].filter((chunk) =>
		chunk.facadeModuleId?.endsWith('.html'),
	);
	const onEveryPage = [...(first ? sheetsOf(first.fileName) : [])].filter((sheet) =>
		others.every((page) => sheetsOf(page.fileName).has(sheet)),
	);
	for (const chunk of chunks.values()) {
		if (!mayContainDynamicImport(chunk.code)) continue;
		const present = new Set([...onEveryPage, ...sheetsOf(chunk.fileName)]);
		const edits: { readonly start: number; readonly end: number; readonly text: string }[] = [];
		let name: string | undefined;
		for (const site of chunkDynamicImports(chunk.fileName, chunk.code) ?? []) {
			if (!site.plain || !site.specifier?.startsWith('.')) continue;
			const target = join(dirname(chunk.fileName), site.specifier);
			const gone = !chunks.has(target) && written.has(target);
			const source = gone ? 'Promise.resolve({})' : chunk.code.slice(site.start, site.end);
			const missing = documentStylesheets
				? []
				: [...sheetsOf(target)].filter((sheet) => !present.has(sheet));
			if (!gone && !missing.length) continue;
			// The documents link what a chunk's metadata lists; Vite hands on a deleted chunk's stylesheets to static importers only.
			if (gone && documentStylesheets)
				for (const sheet of sheetsOf(target)) chunk.viteMetadata?.importedCss?.add(sheet);
			if (missing.length) name ??= unusedName(chunk.fileName, chunk.code, LOADER);
			const sheets = missing.map((sheet) => {
				const path = relative(dirname(chunk.fileName), sheet);
				return path.startsWith('.') ? path : `./${path}`;
			});
			edits.push({
				start: site.start,
				end: site.end,
				text: missing.length ? `${name}(()=>${source},${JSON.stringify(sheets)})` : source,
			});
		}
		if (!edits.length) continue;
		let code = chunk.code;
		for (const edit of edits.sort((a, b) => b.start - a.start))
			code = code.slice(0, edit.start) + edit.text + code.slice(edit.end);
		chunk.code = name ? `${code}\n${loaderSource(name)}` : code;
	}
}

function isStyledChunk(output: unknown): output is StyledChunk {
	if (!output || typeof output !== 'object') return false;
	const { type, code } = output as { readonly type?: unknown; readonly code?: unknown };
	return type === 'chunk' && typeof code === 'string';
}
