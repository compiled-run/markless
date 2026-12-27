// A server read in a child holds only while every caller passes values the server knows. Callers are complete once the
// client graph is, so the check runs at its end; a read some caller breaks is compiled again as browser code.
import { moduleNameUses, untracedReadIn, type ModuleNameUses } from '@markless/compiler';
import { isAppModule } from './build/byte-attribution.ts';
import { CALL_REACH_RESOLVE } from './hooks/call-reach.ts';
import type { LinkResolveContext } from './link-driver.ts';
import type { ChildReadRefusal, PropFlowRegistry } from './prop-flow.ts';
import { marklessVirtualModuleSourceFile } from './transform.ts';
import { TSRX_SOURCE_FILE, normalizeVirtualId, pathname } from './virtual-ids.ts';

export type ChildReadGraph = LinkResolveContext & {
	getModuleIds(): IterableIterator<string>;
	getModuleInfo(id: string): {
		readonly importers: readonly string[];
		readonly dynamicImporters: readonly string[];
	} | null;
};

const SCRIPT_FILE = /\.[cm]?[jt]sx?$/;

export async function refusedChildReads(
	context: ChildReadGraph,
	propFlow: PropFlowRegistry,
	root: string | undefined,
	/** False while the graph may still gain modules, so a component without a caller may yet get one. */
	whole: boolean,
	textOf: (file: string) => Promise<string | undefined>,
): Promise<ReadonlyArray<ChildReadRefusal>> {
	const reads = propFlow.childReads();
	if (reads.length === 0) return [];
	const callers = callerSearch(context, propFlow, root, textOf);
	const refused: ChildReadRefusal[] = [];
	for (const read of reads) {
		const proof = propFlow.childRead(read.source, read.graphNodeId, whole);
		let reason = typeof proof === 'string' ? proof : undefined;
		if (typeof proof !== 'string') {
			for (const { source, where, passes, entries } of proof.computed) {
				const name = untracedReadIn(entries, (await textOf(source)) ?? '', source);
				if (name === undefined) continue;
				reason = `${where} passes \`${passes}\` a value that reads \`${name}\`, which the build cannot trace to a constant, the page address or loaded data`;
				break;
			}
			for (const { source, componentName } of proof.components)
				reason ??= await callers.unseen(source, componentName);
		}
		if (reason !== undefined) refused.push({ ...read, reason });
	}
	return refused;
}

/** Finds code that could render a component without the build recording what it passes. */
function callerSearch(
	context: ChildReadGraph,
	propFlow: PropFlowRegistry,
	root: string | undefined,
	textOf: (file: string) => Promise<string | undefined>,
) {
	const fileOf = (id: string) => marklessVirtualModuleSourceFile(normalizeVirtualId(id), root) ?? pathname(id);
	const importersOf = new Map<string, Set<string>>();
	// Files that import it in code of their own, not only in a module Markless generated for them.
	const writtenImporters = new Map<string, Set<string>>();
	for (const id of context.getModuleIds()) {
		const info = context.getModuleInfo(id);
		const file = fileOf(id);
		const importers = importersOf.get(file) ?? new Set<string>();
		const written = writtenImporters.get(file) ?? new Set<string>();
		for (const importer of [...(info?.importers ?? []), ...(info?.dynamicImporters ?? [])]) {
			importers.add(fileOf(importer));
			if (marklessVirtualModuleSourceFile(normalizeVirtualId(importer), root) === null) written.add(fileOf(importer));
		}
		importersOf.set(file, importers);
		writtenImporters.set(file, written);
	}
	const usesByFile = new Map<string, Promise<ModuleNameUses | undefined>>();
	const readUses = async (file: string): Promise<ModuleNameUses | undefined> => {
		if (!TSRX_SOURCE_FILE.test(file) && !SCRIPT_FILE.test(file)) return undefined;
		try {
			const text = await textOf(file);
			return text === undefined ? undefined : moduleNameUses(text, file);
		} catch {
			return undefined;
		}
	};
	const usesOf = (file: string): Promise<ModuleNameUses | undefined> => {
		let uses = usesByFile.get(file);
		if (!uses) usesByFile.set(file, (uses = readUses(file)));
		return uses;
	};
	const resolvesTo = async (specifier: string, importer: string, file: string) => {
		const resolved = await context.resolve(specifier, importer, {
			skipSelf: true,
			custom: { [CALL_REACH_RESOLVE]: true },
		});
		const id = typeof resolved === 'string' ? resolved : resolved?.id;
		return id !== undefined && fileOf(id) === file;
	};

	// `name` as `file` exports it; `component` is the file that declares it.
	const usedOutsideMarkup = async (
		file: string,
		name: string,
		component: { readonly source: string; readonly isPage: boolean },
		seen: Set<string>,
	): Promise<string | undefined> => {
		if (seen.has(`${file}\0${name}`)) return undefined;
		seen.add(`${file}\0${name}`);
		for (const importer of importersOf.get(file) ?? []) {
			if (importer === file) continue;
			const uses = await usesOf(importer);
			// A Markdown page records each component it renders.
			if (!uses && propFlow.recorded(importer)) continue;
			let named = false;
			for (const entry of uses?.imports ?? []) {
				if (!(await resolvesTo(entry.specifier, importer, file))) continue;
				named = true;
				if (entry.name !== name && entry.name !== '*') continue;
				if (entry.asValue) return `${importer} uses it outside markup, where the build cannot see what it is given`;
				if (entry.asTag && !propFlow.rendersOnly(importer, entry.specifier, entry.name, component.source))
					return `${importer} renders it in a way the build cannot follow`;
			}
			for (const entry of uses?.exports ?? []) {
				if (!entry.from || !(await resolvesTo(entry.from.specifier, importer, file))) continue;
				named = true;
				if (entry.from.name !== '*' && entry.from.name !== name) continue;
				if (entry.from.name === '*' && entry.name !== null)
					return `${importer} exports it inside \`${entry.name}\`, where the build cannot see what it is given`;
				const found = await usedOutsideMarkup(importer, entry.name ?? name, component, seen);
				if (found) return found;
			}
			// The router's own modules import pages in code it generates.
			if (!named && writtenImporters.get(file)?.has(importer) && !(component.isPage && file === component.source && !isAppModule(importer, root)))
				return `${importer} imports it in a way the build cannot follow`;
		}
		return undefined;
	};

	return {
		async unseen(source: string, componentName: string): Promise<string | undefined> {
			const uses = await usesOf(source);
			const unseen = (why: string) => `<${componentName}> in ${source} may have a caller the build cannot see: ${why}`;
			if (!uses) return unseen('its file could not be read');
			if (uses.valueNames.includes(componentName)) return unseen(`${source} uses it outside markup`);
			const isPage = propFlow.isPage(source, componentName);
			for (const { name, local } of uses.exports) {
				if (local !== componentName || name === null) continue;
				const found = await usedOutsideMarkup(source, name, { source, isPage }, new Set());
				if (found) return unseen(found);
			}
			return undefined;
		},
	};
}
