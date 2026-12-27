import { dirname, join, relative } from 'pathe';
import { chunkDynamicImports, mayContainDynamicImport, parseChunkCode } from './chunk-ast.ts';
import { isAuthoredLazyImport } from './interaction-closures.ts';

export type DynamicImportPreloadChunk = {
	readonly fileName: string;
	code: string;
	readonly imports: readonly string[];
	readonly moduleIds: readonly string[];
};

export const PRELOAD_DEPENDENCIES = '__marklessPreloadDependencies';
const PRELOADED = '__marklessPreloaded';
// The helper's only free names; it reads the document off globalThis so a chunk's `document` cannot shadow it.
const HELPER_GLOBALS = ['globalThis', 'Set'];
const preloadDependenciesSource = (name: string) =>
	`function ${name}(loading,dependencies){const page=globalThis.document;if(page?.head){const preloaded=globalThis.${PRELOADED}??=new Set;for(const dependency of dependencies){const href=import.meta.resolve?.(dependency);if(!href||preloaded.has(href))continue;preloaded.add(href);const link=page.createElement("link");link.rel="modulepreload";link.crossOrigin="anonymous";link.href=href;page.head.appendChild(link)}}return loading}`;

// A chunk named `.shared.js` is `.shared.js` relative to its importer, which a browser reads as a bare specifier.
const isRelativeSpecifier = (path: string) => path.startsWith('./') || path.startsWith('../');

/** The helper's name; undefined when the chunk binds one of its globals anywhere, which leaves the chunk as it was. */
function unusedHelperName(fileName: string, code: string): string | undefined {
	const { bindings } = parseChunkCode(fileName, code).file;
	return bindings.some((binding) => HELPER_GLOBALS.includes(binding.name))
		? undefined
		: unusedName(fileName, code, PRELOAD_DEPENDENCIES);
}

/** `base`, or `base` with a number: a name no identifier in the chunk uses, so nothing collides with or shadows it. */
export function unusedName(fileName: string, code: string, base: string): string {
	const { bindings, references } = parseChunkCode(fileName, code).file;
	const used = new Set([...bindings, ...references].map(({ name }) => name));
	let name = base;
	for (let suffix = 1; used.has(name); suffix++) name = `${base}${suffix}`;
	return name;
}

/**
 * A dynamic import() fetches its target, and only once the target arrives does the browser see the
 * target's static imports: one round trip per level. Each import() whose target statically needs a
 * chunk the importer has not already loaded requests those chunks in the same task. Only imports of
 * modules the author wrote qualify: the framework's own lazy chunks follow the route preload plan.
 */
export function preloadDynamicImportDependencies(
	chunks: readonly DynamicImportPreloadChunk[],
): void {
	const byFileName = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
	const closures = new Map<string, ReadonlySet<string>>();
	const staticClosure = (fileName: string): ReadonlySet<string> => {
		const known = closures.get(fileName);
		if (known) return known;
		const reached = new Set<string>();
		const pending = [fileName];
		while (pending.length) {
			for (const dependency of byFileName.get(pending.pop()!)?.imports ?? []) {
				if (reached.has(dependency) || !byFileName.has(dependency)) continue;
				reached.add(dependency);
				pending.push(dependency);
			}
		}
		closures.set(fileName, reached);
		return reached;
	};
	for (const chunk of chunks) {
		if (!mayContainDynamicImport(chunk.code)) continue;
		const sites = chunkDynamicImports(chunk.fileName, chunk.code);
		if (!sites?.length) continue;
		const loaded = staticClosure(chunk.fileName);
		const edits: {
			readonly start: number;
			readonly end: number;
			readonly specifiers: string;
		}[] = [];
		for (const site of sites) {
			if (!site.plain || !site.specifier || !isRelativeSpecifier(site.specifier)) continue;
			const target = join(dirname(chunk.fileName), site.specifier);
			const targetChunk = byFileName.get(target);
			if (target === chunk.fileName || !targetChunk?.moduleIds.length) continue;
			if (!targetChunk.moduleIds.every(isAuthoredLazyImport)) continue;
			const needed = [...staticClosure(target)]
				.filter((fileName) => fileName !== chunk.fileName && !loaded.has(fileName))
				.sort();
			if (!needed.length) continue;
			const specifiers = needed.map((fileName) => {
				const path = relative(dirname(chunk.fileName), fileName);
				return JSON.stringify(isRelativeSpecifier(path) ? path : `./${path}`);
			});
			edits.push({ start: site.start, end: site.end, specifiers: specifiers.join(',') });
		}
		if (!edits.length) continue;
		const name = unusedHelperName(chunk.fileName, chunk.code);
		if (!name) continue;
		let code = chunk.code;
		for (const edit of edits.sort((a, b) => b.start - a.start))
			code = `${code.slice(0, edit.start)}${name}(${code.slice(edit.start, edit.end)},[${edit.specifiers}])${code.slice(edit.end)}`;
		chunk.code = `${code}\n${preloadDependenciesSource(name)}`;
	}
}
