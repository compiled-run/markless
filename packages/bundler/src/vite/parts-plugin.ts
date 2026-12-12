import { readFileSync } from 'node:fs';
import { RolldownMagicString } from 'rolldown';
import type { GeneratedSymbolModule } from '@markless/compiler';
import type { Plugin, ResolvedConfig } from 'vite';
import { isAppModule } from '../build/byte-attribution.ts';
import { runtimeModuleIdFromOrigin } from '../build/bundle-graph.ts';
import {
	PARTS_META,
	isPartImport,
	isStepModule,
	type PartFacts,
	type PartLoad,
	type StepParts,
	type UnnamedLoad,
} from '../build/parts.ts';
import { fetchedAhead, fileMediaType, trackedFileAs } from '../build/tracked-files.ts';
import { dynamicImportsRun, type DynamicImportsRun } from '../hooks/call-reach.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import { isMarklessRuntimeModule, pathname } from '../virtual-ids.ts';
import { fileModuleOf, isViteAssetModule } from './tracked-files-plugin.ts';

type SymbolKind = GeneratedSymbolModule['kind'];
type ModuleLoader = {
	load(options: { id: string }): Promise<{
		readonly id: string;
		readonly importedIds: readonly string[];
		readonly dynamicallyImportedIds: readonly string[];
		readonly code: string | null;
		readonly meta: Readonly<Record<string, unknown>>;
	}>;
};
type StepContext = LinkResolveContext & ModuleLoader;

const RUNS_ON_INPUT: SymbolKind = 'event-handler';

/**
 * A module the app loads with `import()` is a part (specs/framework/17-parts.md). Each compiled step records the parts
 * its code loads, with the files and waits of every part reachable from them; a control's handler also imports the
 * files of the parts it loads itself, so they are fetched at the visitor's intent along with its code.
 */
export function partsPlugin(symbolKind: (id: string) => SymbolKind | undefined): Plugin {
	let config: ResolvedConfig;
	let factsByPart = new Map<string, Promise<PartFacts>>();
	let lineOf = lineNumbers();
	const isApp = (id: string) => isAppModule(id, config.root);
	// The app modules call reach reads, as the client build compiled them: code a source holds for the server alone is gone.
	const clientCode = (context: ModuleLoader) => async (file: string) =>
		isApp(file) ? ((await context.load({ id: file })).code ?? undefined) : undefined;

	// The build's own record of what a module loads: an import() in a branch the client build drops is not there.
	const clientLoads = async (context: ModuleLoader, step: string, importer: string, part: string) =>
		importer === step || (await context.load({ id: importer })).dynamicallyImportedIds.includes(part);

	const partLoadsOf = async (context: ModuleLoader, step: string, run: DynamicImportsRun) => {
		const loads: PartLoad[] = [];
		for (const site of run.imports) {
			if (!site.target || !isPartImport(config.root, site.module, site.target)) continue;
			if (!(await clientLoads(context, step, site.module, site.target))) continue;
			loads.push({
				part: site.target,
				specifier: site.specifier,
				importer: site.module,
				...lineOf(site.module, site.offset),
				...(site.awaited ? { awaited: true as const } : {}),
				...(site.awaitedReads ? { awaitedReads: site.awaitedReads } : {}),
			});
		}
		return loads;
	};
	const unnamedOf = (run: DynamicImportsRun): UnnamedLoad[] =>
		run.unnamed
			.filter((site) => isStepModule(site.module) || isApp(site.module))
			.map((site) => ({ importer: site.module, ...lineOf(site.module, site.offset) }));

	const factsOf = (context: StepContext, part: string): Promise<PartFacts> => {
		let facts = factsByPart.get(part);
		if (!facts) {
			facts = (async () => {
				const [closure, run] = await Promise.all([
					staticClosure(context, part),
					dynamicImportsRun(context, { id: part }, clientCode(context)),
				]);
				return { ...closure, loads: await partLoadsOf(context, '', run), unnamed: unnamedOf(run) };
			})();
			factsByPart.set(part, facts);
		}
		return facts;
	};

	const reachableParts = async (context: StepContext, loads: readonly PartLoad[]) => {
		const parts: Record<string, PartFacts> = {};
		const pending = loads.map((load) => load.part);
		while (pending.length) {
			const part = pending.pop()!;
			if (part in parts) continue;
			parts[part] = await factsOf(context, part);
			pending.push(...parts[part]!.loads.map((load) => load.part));
		}
		return Object.fromEntries(Object.entries(parts).sort(([a], [b]) => (a < b ? -1 : 1)));
	};

	return {
		name: 'markless:parts',
		apply: 'build',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		configResolved(resolved) {
			config = resolved;
		},
		buildStart() {
			factsByPart = new Map();
			lineOf = lineNumbers();
		},
		transform: {
			order: 'post',
			async handler(code, id) {
				if (!isStepModule(id)) return null;
				const context = this as unknown as StepContext;
				const run = await dynamicImportsRun(context, { id, code }, clientCode(context));
				const loads = await partLoadsOf(context, id, run);
				const unnamed = unnamedOf(run);
				if (!loads.length && !unnamed.length) return null;
				const step: StepParts = { loads, parts: await reachableParts(context, loads), unnamed };
				const meta = { [PARTS_META]: step };
				const announced = symbolKind(id) === RUNS_ON_INPUT ? filesFetchedAhead(step) : [];
				if (!announced.length) return { code, map: null, meta };
				const output = new RolldownMagicString(code);
				output.prepend(announced.map((file) => `import ${JSON.stringify(file)};\n`).join(''));
				return {
					code: output.toString(),
					map: output.generateMap({ hires: true }).toString(),
					meta,
				};
			},
		},
	};
}

// The files code reads in the parts a step's own code loads; images and fonts stay with the browser.
function filesFetchedAhead(step: StepParts): string[] {
	const files = new Set<string>();
	for (const load of step.loads)
		for (const file of step.parts[load.part]?.files ?? [])
			if (fetchedAhead(trackedFileAs(fileMediaType(file)))) files.add(file);
	return [...files].sort();
}

// Framework runtime and generated modules hold no part's files, and a generated step module may still be in its own transform.
function walksInto(id: string): boolean {
	return (
		!id.startsWith('\0') &&
		!isMarklessRuntimeModule(id) &&
		runtimeModuleIdFromOrigin(pathname(id)) === undefined
	);
}

/** The modules a part's static imports reach, as the build loaded them, and the file modules among them. */
async function staticClosure(context: ModuleLoader, part: string) {
	const seen = new Set<string>([part]);
	const files: string[] = [];
	let wave = [part];
	while (wave.length) {
		const loaded = await Promise.all(wave.map((id) => context.load({ id })));
		wave = [];
		for (const info of loaded) {
			if (fileModuleOf(info.meta) || isViteAssetModule(info.meta)) {
				files.push(info.id);
				continue;
			}
			for (const imported of info.importedIds) {
				if (seen.has(imported) || !walksInto(imported)) continue;
				seen.add(imported);
				wave.push(imported);
			}
		}
	}
	return { modules: [...seen].sort(), files: files.sort() };
}

// A line number for a place in a file on disk; generated step modules have none a reader could open.
function lineNumbers() {
	const sources = new Map<string, string | null>();
	const sourceOf = (module: string) => {
		if (!sources.has(module))
			sources.set(module, module.startsWith('\0') ? null : readSource(module));
		return sources.get(module);
	};
	return (module: string, offset: number): { line?: number } => {
		const source = sourceOf(module);
		if (!source) return {};
		let line = 1;
		for (let index = source.indexOf('\n'); index >= 0 && index < offset; index = source.indexOf('\n', index + 1))
			line++;
		return { line };
	};
}

function readSource(file: string): string | null {
	try {
		return readFileSync(file, 'utf8');
	} catch {
		return null;
	}
}
