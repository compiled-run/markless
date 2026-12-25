// Turns compiled modules into loadable URLs: each module's import specifiers are
// rewritten to the URLs of the modules they name, and each dynamic import, computed
// ones included, becomes a call the host answers at run time.
import type { CompiledModule } from './protocol.ts';

export type LinkHost = {
	/** A URL that loads `code` as a module. */
	url(code: string): string;
	/** The URL of a runtime module the page provides, or undefined when `specifier` is not one. */
	runtime(specifier: string): Promise<string> | undefined;
	/** A JavaScript expression importing the module `expression` names; `specifier` is that name when spelled literally. */
	dynamicImport(expression: string, specifier?: string): string;
};

export type Linker = {
	/** The URL of the module `specifier` names, linking it on first use. */
	url(specifier: string): Promise<string>;
	/** CSS of every style module linked so far. */
	readonly styles: readonly string[];
};

/** The module id a specifier names: the compile step resolves every one, so only Rolldown's `\0` marks differ. */
export function moduleKey(specifier: string): string {
	return specifier.startsWith('\0') ? specifier.slice(1) : specifier;
}

export function createLinker(modules: readonly CompiledModule[], host: LinkHost): Linker {
	const byId = new Map(modules.map((module) => [module.id, module]));
	const urls = new Map<string, Promise<string>>();
	const imported = (module: CompiledModule) =>
		module.kind === 'style'
			? []
			: module.imports.filter((site) => !site.dynamic && !host.runtime(site.specifier)).map((site) => moduleKey(site.specifier));
	// Asked of the import graph, not of what is linking right now: two modules may wait on the same one at once without a cycle.
	function reaches(from: string, target: string, seen = new Set<string>()): boolean {
		if (from === target) return true;
		if (seen.has(from)) return false;
		seen.add(from);
		const module = byId.get(from);
		return module !== undefined && imported(module).some((next) => reaches(next, target, seen));
	}
	const styles: string[] = [];

	async function linkModule(module: CompiledModule): Promise<string> {
		if (module.kind === 'style') {
			styles.push(module.code);
			return host.url('');
		}
		const cycle = imported(module).find((key) => reaches(key, module.id));
		if (cycle !== undefined) throw new Error(`${cycle} imports itself through a cycle, which a Code block cannot run.`);
		let code = module.code;
		for (const site of [...module.imports].sort((a, b) => b.start - a.start)) {
			const replacement = site.dynamic
				? site.computed
					? host.dynamicImport(`(${site.specifier})`)
					: host.dynamicImport(JSON.stringify(site.specifier), site.specifier)
				: JSON.stringify(await url(site.specifier));
			code = code.slice(0, site.start) + replacement + code.slice(site.end);
		}
		return host.url(code);
	}

	function url(specifier: string): Promise<string> {
		const runtime = host.runtime(specifier);
		if (runtime) return runtime;
		const key = moduleKey(specifier);
		let linked = urls.get(key);
		if (linked) return linked;
		const module = byId.get(key);
		if (!module)
			return Promise.reject(
				new Error(
					`Cannot import "${specifier}". A Code block can import @markless/core, @markless/ui and the block's own .tsrx, .ts and .css files.`,
				),
			);
		linked = linkModule(module);
		urls.set(key, linked);
		return linked;
	}

	return { url, styles };
}

/** The CSS of every style module a block compiled; a child component's styles never pass through a link. */
export function blockStyles(modules: readonly CompiledModule[]): string {
	return modules
		.filter((module) => module.kind === 'style')
		.map((module) => module.code)
		.join('\n');
}
