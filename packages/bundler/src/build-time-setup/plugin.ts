import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RolldownMagicString } from 'rolldown';
import type { Plugin, ResolvedConfig } from 'vite';
import { MARKLESS_BUILD_TIME_SETUP_REPORT } from '../build/chunking.ts';
import { machinePathRoots } from '../build/machine-paths.ts';
import { exportWritersOf, type AppGraphContext, type ExportWriters } from '../hooks/export-writers.ts';
import { importedModuleConstants } from '../hooks/module-constants.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import { moduleIdFor } from '../module-id.ts';
import {
	setupCalls,
	type ImportedConstants,
	type MessageFields,
	type PostedMessages,
	type SetupCall,
} from './candidates.ts';
import { decideSetupCalls, type InsideDecision, type SetupDecideOptions, type SetupDecision } from './decide.ts';
import { sourceHashOf, type InsideSite } from './inside-calls.ts';
import type { StoredOrComputed, StoredWhenReady } from './stored-setup-runtime.ts';

const APP_SCRIPT = /\.[cm]?[jt]sx?$/;
const RUNTIME_SPECIFIER = '\0markless:stored-setup';
const RUNTIME_FILE = fileURLToPath(
	new URL(
		import.meta.url.endsWith('.ts') ? './stored-setup-runtime.ts' : './stored-setup-runtime.js',
		import.meta.url,
	),
);
// What emitted code imports to read one stored result; each names the result by its key.
const READER_SPECIFIER = 'markless:build-result/';
const READER_ID = `\0${READER_SPECIFIER}`;
// What emitted code imports for a call whose arguments come from fixed sets: it picks a stored result by their values.
const VALUES_SPECIFIER = 'markless:build-results-by-values/';
const VALUES_ID = `\0${VALUES_SPECIFIER}`;
// One stored combination's reader, made only when the page picks it, so other combinations are never fetched.
const MAKER_SPECIFIER = 'markless:build-result-maker/';
const MAKER_ID = `\0${MAKER_SPECIFIER}`;
const READER_NAME = '__marklessBuildResult';
// What the module of a function the build runs imports for a call inside it: the result stored per the function's arguments.
const INSIDE_SPECIFIER = 'markless:build-results-inside/';
const INSIDE_ID = `\0${INSIDE_SPECIFIER}`;
const INSIDE_NAME = '__marklessInside';
// What a page imports to start a worker that asks it for its link: only pages that start such a worker.
const WORKER_LINK_SPECIFIER = 'markless:worker-link';
const WORKER_LINK_ID = `\0${WORKER_LINK_SPECIFIER}`;
const WORKER_LINK_NAME = '__marklessLinkWorker';
// What a worker module that reads such a result imports first, so it takes the page's port before app code listens.
const WORKER_LISTEN_SPECIFIER = 'markless:worker-listen';
const WORKER_LISTEN_ID = `\0${WORKER_LISTEN_SPECIFIER}`;

/** The calls in a browser module the build ran ahead of time, by where each starts, with the module that reads its result. */
export type BuildResultsFor = (
	context: LinkResolveContext,
	file: string,
	source: string,
) => Promise<Readonly<Record<string, string>> | undefined>;

type ChosenCall = {
	readonly call: SetupCall;
	readonly specifier: string;
	/** The call stays in the page beside its stored result, and the page picks one by its link. */
	readonly computable: boolean;
};
type StoredResult = {
	readonly chosen: 'file' | 'inline';
	readonly bytes: Uint8Array;
	readonly link?: StoredOrComputed;
	readonly ready?: StoredWhenReady;
};
type Span = { readonly start: number; readonly end: number };
/** A module's chosen calls, and the starts of the workers it must link because they ask the page for its link. */
type ModuleChoice = { readonly calls: ChosenCall[]; readonly linkedStarts: readonly Span[] };

/**
 * Runs, at build time, calls whose inputs the build knows and whose reach reads nothing of the page, and has each
 * chosen call read its stored result instead. A module with no chosen call is left exactly as it was.
 */
export function buildTimeSetup(
	/** The page build's decisions, which a Web Worker's bundle adds to: one report, one decision per module. */
	shared: BuildDecisions = newBuildDecisions(),
	page = true,
): Plugin & {
	readonly api: {
		readonly buildResultsFor: BuildResultsFor;
		/** Whether a module of the bundle reads a stored result the page may fetch or compute, by its link. */
		readonly readsStoredOrComputed: (moduleId: string) => boolean;
		/** This pass for one Web Worker's bundle, adding to the page build's decisions and report. */
		readonly inWorker: () => Plugin;
	};
} {
	let config: ResolvedConfig;
	const { decisions, chosenByModule, storedByKey, byValuesByKey, postedToWorker, workerDecidedFrom, linkedWorkers, insideByModule, insideByKey } = shared;
	// Modules finish deciding in whatever order the build transforms them; the report lists them by place.
	const byPlace = (a: ReportedDecision, b: ReportedDecision) =>
		a.file === b.file ? a.start - b.start : a.file < b.file ? -1 : 1;

	const isAppModule = (file: string) =>
		file.startsWith(`${config.root}/`) && !file.includes('/node_modules/');

	const decideOptions = (): SetupDecideOptions => ({
		publicDir: config.publicDir,
		workDir: join(config.cacheDir, 'markless-build-time-setup'),
		// The report is client output: it names modules root-relative, as every id written there must.
		display: (path: string) => moduleIdFor(path, config.root),
		env: config.env,
	});

	// Each module is decided once per source, however many times and environments transform it.
	const chosenCalls = (context: LinkResolveContext, file: string, source: string, asWorker = !page) => {
		// A worker's module is decided with the messages the pages that start it post, which a page's own copy lacks.
		const messages = asWorker ? receivedMessages(postedToWorker.get(file)) : undefined;
		const memo = `${file}\n${sha256(source)}${messages ? `\n${JSON.stringify(messages)}` : ''}`;
		let chosen = chosenByModule.get(memo);
		if (!chosen) chosenByModule.set(memo, (chosen = decideModule(context, file, source, messages, asWorker)));
		return chosen;
	};

	const decideModule = async (
		context: LinkResolveContext,
		file: string,
		source: string,
		messages: MessageFields | undefined,
		asWorker: boolean,
	): Promise<ModuleChoice> => {
		// Each pass reads further into the arguments, so it may name another module's constants.
		let imported: ImportedConstants = {};
		let found = setupCalls(source, file, imported, messages);
		while (found.importedConstants.length > 0) {
			imported = { ...imported, ...(await importedModuleConstants(context, file, found.importedConstants)) };
			found = setupCalls(source, file, imported, messages);
		}
		const linkedStarts = await linkedWorkerStarts(context, file, await recordPosted(context, file, found.posted));
		const { calls } = found;
		if (messages && calls.some((call) => call.finite))
			workerDecidedFrom.set(file, (workerDecidedFrom.get(file) ?? new Set()).add(JSON.stringify(messages)));
		if (calls.length === 0) return { calls: [], linkedStarts };
		const options = {
			...decideOptions(),
			exportWriters: () =>
				(shared.exportWriters.index ??= entryIds(context, shared.exportWriters.inputs ?? []).then((entries) =>
					exportWritersOf(context as AppGraphContext, entries, config.root),
				)),
		};
		const decided = await decideSetupCalls(context, file, calls, options);
		const chosen: ChosenCall[] = [];
		// The later calls read when ready whose files a call's picked combination starts fetching, by that call.
		const ahead = new Map<number, string[]>();
		// The readers of calls made inside a call, started when the page computes that call's picked combination.
		const inside = new Map<number, string[]>();
		for (const [index, made] of decided.entries()) {
			const call = calls[index]!;
			const decision = APP_SCRIPT.test(file) ? made : withoutLinkChoice(made);
			decisions.push(reportedDecision(decision, options.display(file), call.start));
			for (const inner of APP_SCRIPT.test(file) ? (decision.inside ?? []) : []) {
				decisions.push(reportedInside(inner, options.display(inner.site.module)));
				if (!inner.chosen || !inner.key || !inner.stored) continue;
				const { cost } = inner;
				const ready = inner.chosen === 'file';
				storedByKey.set(inner.key, {
					chosen: inner.chosen,
					bytes: inner.stored,
					...(ready
						? { ready: { resultBytes: cost!.resultGzipBytes, computeMs: cost!.computeMs!, decodeMs: cost!.decodeMs!, aheadBytes: cost!.aheadBytes! } }
						: {}),
				});
				const maker = `${MAKER_SPECIFIER}${inner.key}`;
				insideSiteOf(inner.site, ready && !call.finite).entries.push([JSON.stringify(inner.site.parameters.map((_, at) => call.args[at] ?? null)), maker]);
				if (ready && call.finite) inside.set(index, [...(inside.get(index) ?? []), maker]);
			}
			if (!decision.chosen || !decision.stored || !decision.key) continue;
			const cost = decision.cost;
			const link: StoredOrComputed | undefined =
				cost?.pays === 'link' && cost.computeMs !== undefined
					? {
								resultBytes: cost.resultGzipBytes,
								inputBytes: cost.inputGzipBytes,
								computeMs: cost.computeMs,
								decodeMs: cost.decodeMs ?? 0,
							}
					: undefined;
			const ready: StoredWhenReady | undefined =
				cost?.pays === 'ready' && decision.headStart !== undefined
					? { resultBytes: cost.resultGzipBytes, computeMs: cost.computeMs!, decodeMs: cost.decodeMs!, aheadBytes: cost.aheadBytes! }
					: undefined;
			storedByKey.set(decision.key, {
				chosen: decision.chosen,
				bytes: decision.stored,
				...(link ? { link } : {}),
				...(ready ? { ready } : {}),
			});
			chosen.push({ call, specifier: `${READER_SPECIFIER}${decision.key}`, computable: link !== undefined || ready !== undefined });
			if (ready && call.finite)
				ahead.set(decision.headStart!, [...(ahead.get(decision.headStart!) ?? []), `${MAKER_SPECIFIER}${decision.key}`]);
		}
		if (asWorker && (chosen.some(({ computable }) => computable) || decided.some(({ inside: inner }) => inner?.some(({ chosen }) => chosen === 'file'))))
			linkedWorkers.add(file);
		const starts = [...new Set([...ahead.keys(), ...inside.keys()])].map((index) => ({
			call: calls[index]!,
			makers: ahead.get(index) ?? [],
			inside: inside.get(index) ?? [],
		}));
		return { calls: byValues(chosen, starts), linkedStarts };
	};

	const computableByValues = (specifier: string) => {
		if (!specifier.startsWith(VALUES_SPECIFIER)) return false;
		const set = byValuesByKey.get(specifier.slice(VALUES_SPECIFIER.length))!;
		return set.entries.some(([, , computable]) => computable) || set.ahead.length > 0;
	};

	// One reader per call site inside a function the build runs, whichever module's decisions store its results.
	const insideSiteOf = (site: InsideSite, atLoad: boolean) => {
		let sites = insideByModule.get(site.module);
		if (!sites) insideByModule.set(site.module, (sites = new Map()));
		let known = sites.get(site.start);
		if (!known) sites.set(site.start, (known = { site, entries: [], atLoad }));
		return known;
	};

	// Vite bundles a worker inside the transform of the module that starts it, after this pass: so the worker is decided
	// here first, from its file, and its start is linked when it will ask the page. Its own bundle then finds the decision.
	const linkedWorkerStarts = async (
		context: LinkResolveContext,
		file: string,
		started: readonly (readonly [worker: string, start: Span | undefined])[],
	): Promise<Span[]> => {
		const linked: Span[] = [];
		for (const [worker, start] of started) {
			if (!start || !APP_SCRIPT.test(file)) continue;
			await chosenCalls(context, worker, await readFile(worker, 'utf8'), true);
			if (linkedWorkers.has(worker)) linked.push(start);
		}
		return linked;
	};

	// The chosen combinations of one call whose arguments come from fixed sets become one call that picks by value. A
	// combination that starts later calls' fetches (`starts`) is picked by value too, even when it is not stored itself.
	const byValues = (
		chosen: readonly ChosenCall[],
		starts: readonly { readonly call: SetupCall; readonly makers: readonly string[]; readonly inside: readonly string[] }[],
	): ChosenCall[] => {
		type ValueSet = { call: SetupCall; chosen: ChosenCall[]; starts: (typeof starts)[number][] };
		const sets = new Map<number, ValueSet>();
		const single: ChosenCall[] = [];
		const setOf = (call: SetupCall) => {
			let set = sets.get(call.start);
			if (!set) sets.set(call.start, (set = { call, chosen: [], starts: [] }));
			return set;
		};
		for (const made of chosen) {
			if (!made.call.finite) single.push(made);
			else setOf(made.call).chosen.push(made);
		}
		for (const start of starts) setOf(start.call).starts.push(start);
		const valuesOf = (variant: SetupCall, indices: readonly number[]) =>
			JSON.stringify([...(variant.keyValues ?? []), ...indices.map((index) => variant.args[index])]);
		for (const { call, chosen: variants, starts: picked } of sets.values()) {
			const indices = call.finite!.indices;
			const entries = variants.map(
				({ call: variant, specifier, computable }) =>
					[valuesOf(variant, indices), specifier.replace(READER_SPECIFIER, MAKER_SPECIFIER), computable] as const,
			);
			const ahead = picked.map(({ call: variant, makers, inside }) => [valuesOf(variant, indices), makers, inside] as const);
			const key = sha256(JSON.stringify(ahead.length > 0 ? [indices, entries, ahead] : [indices, entries]))
				.toString('hex')
				.slice(0, 16);
			byValuesByKey.set(key, { indices, entries, ahead });
			single.push({ call, specifier: `${VALUES_SPECIFIER}${key}`, computable: false });
		}
		return single.toSorted((a, b) => a.call.start - b.call.start);
	};

	// Vite bundles a worker when it transforms the module that starts it, after this pass has read that module.
	const recordPosted = async (context: LinkResolveContext, file: string, posted: readonly PostedMessages[]) => {
		const started: [string, Span | undefined][] = [];
		for (const { specifier, fields, start } of posted) {
			const resolved = await context.resolve(specifier, file, { skipSelf: true });
			const id = typeof resolved === 'string' ? resolved : resolved?.id;
			if (!id) continue;
			let starters = postedToWorker.get(id);
			if (!starters) postedToWorker.set(id, (starters = new Map()));
			starters.set(file, starters.has(file) ? mergedFields(starters.get(file)!, fields) : fields);
			started.push([id, start]);
		}
		return started;
	};

	const buildResultsFor: BuildResultsFor = async (context, file, source) => {
		if (!config || !isAppModule(file)) return undefined;
		const { calls: chosen } = await chosenCalls(context, file, source);
		if (chosen.length === 0) return undefined;
		return Object.fromEntries(chosen.map(({ call, specifier }) => [call.start, specifier]));
	};

	return {
		name: 'markless:build-time-setup',
		apply: 'build',
		enforce: 'pre',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		api: {
			buildResultsFor,
			readsStoredOrComputed: (moduleId) => {
				if (moduleId === WORKER_LINK_ID) return true;
				const prefix = [READER_ID, MAKER_ID].find((reader) => moduleId.startsWith(reader));
				return prefix !== undefined && storedByKey.get(moduleId.slice(prefix.length))?.link !== undefined;
			},
			inWorker: () => buildTimeSetup(shared, false),
		},
		configResolved(resolved) {
			config = resolved;
		},
		buildStart(options) {
			if (page) shared.exportWriters.inputs = typeof options.input === 'string' ? [options.input] : Object.values(options.input ?? {});
		},
		resolveId(source) {
			if (source === RUNTIME_SPECIFIER) return RUNTIME_FILE;
			if (source === WORKER_LINK_SPECIFIER) return WORKER_LINK_ID;
			if (source === WORKER_LISTEN_SPECIFIER) return WORKER_LISTEN_ID;
			return [READER_SPECIFIER, VALUES_SPECIFIER, MAKER_SPECIFIER, INSIDE_SPECIFIER].some((prefix) => source.startsWith(prefix))
				? `\0${source}`
				: null;
		},
		load(id) {
			if (id === WORKER_LINK_ID) return `export { linkWorker as default } from ${JSON.stringify(RUNTIME_SPECIFIER)};\n`;
			if (id === WORKER_LISTEN_ID) return `import { listenForPage } from ${JSON.stringify(RUNTIME_SPECIFIER)};\nlistenForPage();\n`;
			if (id.startsWith(INSIDE_ID)) {
				const site = insideByKey.get(id.slice(INSIDE_ID.length));
				return site ? insideModule(site) : null;
			}
			if (id.startsWith(VALUES_ID)) {
				const set = byValuesByKey.get(id.slice(VALUES_ID.length));
				return set ? byValuesModule(set) : null;
			}
			const maker = id.startsWith(MAKER_ID);
			if (!maker && !id.startsWith(READER_ID)) return null;
			const key = id.slice((maker ? MAKER_ID : READER_ID).length);
			const stored = storedByKey.get(key);
			if (!stored) return null;
			// A worker's bundle has no file modules, and a file module would be fetched before the page decides.
			if (maker || stored.link || stored.ready || !page) {
				const read = emittedReader(stored, !page, () =>
					this.emitFile({ type: 'asset', name: `${key}.bin`, source: stored.bytes }),
				);
				// A result read when ready is one reader that the call it takes a result from starts, and the call itself reads.
				if (maker && stored.ready) return `${read.imports}let read;\nexport default () => (read ??= ${read.expression});\n`;
				return `${read.imports}export default ${maker ? `() => ${read.expression}` : read.expression};\n`;
			}
			return readerModule(join(decideOptions().workDir, 'results'), key, stored);
		},
		transform: {
			filter: { id: { include: APP_SCRIPT, exclude: [/node_modules/, /\?/, /^\0/] } },
			async handler(code, id) {
				if (!isAppModule(id)) return null;
				const { calls: chosen, linkedStarts } = await chosenCalls(this as unknown as LinkResolveContext, id, code);
				// Calls inside a function the build ran, where its module is the code the build analysed.
				const inner = [...(insideByModule.get(id)?.values() ?? [])].filter(({ site }) => site.sourceHash === sourceHashOf(code));
				if (chosen.length === 0 && linkedStarts.length === 0 && inner.length === 0) return null;
				const output = new RolldownMagicString(code);
				const innerImports = inner.map((known, index) => {
					const key = sha256(JSON.stringify([known.site.module, known.site.start, known.entries, known.atLoad])).toString('hex').slice(0, 16);
					insideByKey.set(key, known);
					output.appendLeft(known.site.start, `${INSIDE_NAME}${index}(`);
					output.prependRight(known.site.calleeEnd, `${known.site.parameters.map((name) => `, ${name}`).join('')})`);
					return `import ${INSIDE_NAME}${index} from ${JSON.stringify(`${INSIDE_SPECIFIER}${key}`)};\n`;
				});
				for (const { start, end } of linkedStarts) {
					output.appendLeft(start, `${WORKER_LINK_NAME}(`);
					output.prependRight(end, ')');
				}
				// A call inside another call's arguments goes with it when that call reads its result instead.
				const replaced = chosen.filter(({ call, computable }) => !computable && !call.finite).map(({ call }) => call);
				const imports = chosen.map(({ call, specifier, computable }, index) => {
					if (replaced.some((outer) => outer !== call && outer.start <= call.start && call.end <= outer.end))
						return '';
					if (call.finite) {
						// The page's own argument values pick the result, so the call keeps its arguments as written.
						output.appendLeft(call.start, `${READER_NAME}${index}(`);
						output.prependRight(call.finite.calleeEnd, `${(call.finite.keys ?? []).map((key) => `, ${key}`).join('')})`);
					} else if (computable) {
						output.appendLeft(call.start, `${READER_NAME}${index}(() => `);
						output.prependRight(call.end, ')');
					} else output.overwrite(call.start, call.end, `${READER_NAME}${index}()`);
					return `import ${READER_NAME}${index} from ${JSON.stringify(specifier)};\n`;
				});
				output.prepend(
					`${innerImports.join('')}${!page && chosen.some(({ computable, specifier }) => computable || computableByValues(specifier)) ? `import ${JSON.stringify(WORKER_LISTEN_SPECIFIER)};\n` : ''}${linkedStarts.length > 0 ? `import ${WORKER_LINK_NAME} from ${JSON.stringify(WORKER_LINK_SPECIFIER)};\n` : ''}${imports.join('')}`,
				);
				return {
					code: output.toString(),
					map: output.generateMap({ hires: true }).toString(),
				};
			},
		},
		generateBundle() {
			if (!page) return;
			// Whether the build fails reads every start it saw, never the order it saw them in.
			for (const [worker, decidedFrom] of workerDecidedFrom) {
				const starters = postedToWorker.get(worker)!;
				const received = JSON.stringify(receivedMessages(starters));
				const posted = new Set([...starters.values()].map((fields) => JSON.stringify(fields)));
				if (posted.size > 1 || [...decidedFrom].some((messages) => messages !== received))
					this.error(
						`${moduleIdFor(worker, config.root)} took its calls' values from the messages posted to it, but ${[...starters.keys()].map((file) => moduleIdFor(file, config.root)).toSorted().join(', ')} start it and post different values, and the build bundles a worker once, when it first reaches one of them: what it stores would depend on that order. Post the same listed values from each, or start it from one module.`,
					);
			}
			if (decisions.length === 0) return;
			const calls = decisions.toSorted(byPlace).map(({ file: _file, start: _start, ...call }) => call);
			const stored = calls.filter((decision) => decision.chosen);
			if (stored.length > 0)
				config.logger.info(
					`Markless computed ${stored.length} result${stored.length === 1 ? '' : 's'} at build time: ${stored.map((decision) => decision.call).join('; ')}. Report: ${MARKLESS_BUILD_TIME_SETUP_REPORT}`,
				);
			this.emitFile({
				type: 'asset',
				fileName: MARKLESS_BUILD_TIME_SETUP_REPORT,
				source: rootRelative(
					JSON.stringify({ version: 1, calls }, null, '\t'),
					config.root,
				),
			});
		},
	};
}

type BuildDecisions = {
	readonly decisions: ReportedDecision[];
	readonly chosenByModule: Map<string, Promise<ModuleChoice>>;
	readonly storedByKey: Map<string, StoredResult>;
	readonly byValuesByKey: Map<string, ByValues>;
	/** The fields of the messages each module that starts a worker posts it, by the worker module's resolved id. */
	readonly postedToWorker: Map<string, Map<string, MessageFields | null>>;
	/** The messages each worker module that stores a result per message value was decided with. */
	readonly workerDecidedFrom: Map<string, Set<string>>;
	/** The worker modules that read a result they may fetch or compute, so their script starts are linked to the page. */
	readonly linkedWorkers: Set<string>;
	/** Calls inside functions the build ran, stored per the function's arguments, by the function's module and the call's start. */
	readonly insideByModule: Map<string, Map<number, InsideReaders>>;
	/** The same readers by the key of the module that reads them. */
	readonly insideByKey: Map<string, InsideReaders>;
	/** The whole app's writes into exported literals, read once the first call is planned. */
	readonly exportWriters: { index?: Promise<ExportWriters>; inputs?: readonly string[] };
};

const newBuildDecisions = (): BuildDecisions => ({
	decisions: [],
	chosenByModule: new Map(),
	storedByKey: new Map(),
	byValuesByKey: new Map(),
	postedToWorker: new Map(),
	workerDecidedFrom: new Map(),
	linkedWorkers: new Set(),
	insideByModule: new Map(),
	insideByKey: new Map(),
	exportWriters: {},
});

/** One call site's stored results, by the JSON of the arguments its function was called with. */
type InsideReaders = {
	readonly site: InsideSite;
	readonly entries: [values: string, maker: string][];
	/** The function is called with one set of values, known when its module loads: the reader starts then. */
	readonly atLoad: boolean;
};

function insideModule({ entries, atLoad }: InsideReaders): string {
	const imports = entries.map(([, specifier], index) => `import m${index} from ${JSON.stringify(specifier)};\n`);
	const table = entries.map(([values], index) => `[${JSON.stringify(values)}, m${index}]`);
	return `${imports.join('')}import { storedInside } from ${JSON.stringify(RUNTIME_SPECIFIER)};\nexport default storedInside([${table.join(', ')}]${atLoad ? ', true' : ''});\n`;
}

function reportedInside({ site, stored: _stored, cost: _cost, key: _key, ...reported }: InsideDecision, file: string): ReportedDecision {
	return { ...reported, file, start: site.start };
}

async function entryIds(context: LinkResolveContext, inputs: readonly string[]): Promise<string[]> {
	const entries = await Promise.all(inputs.map((input) => context.resolve(input)));
	return entries.flatMap((entry) => (typeof entry === 'string' ? [entry] : entry && !entry.external ? [entry.id] : []));
}

// The messages a worker receives from every module seen to start it, merged in one order whatever order they came in.
function receivedMessages(starters: ReadonlyMap<string, MessageFields | null> | undefined): MessageFields | undefined {
	if (!starters) return undefined;
	const [first, ...rest] = [...starters.keys()].toSorted().map((file) => starters.get(file)!);
	return rest.reduce<MessageFields | null>((all, fields) => mergedFields(all, fields), first ?? null) ?? {};
}

// Two places post to one worker: a field either leaves out, or does not list, is unknown; an unknown message knows none.
function mergedFields(before: MessageFields | null, fields: MessageFields | null): MessageFields | null {
	if (!before || !fields) return null;
	const names = new Set([...Object.keys(before), ...Object.keys(fields)]);
	return Object.fromEntries(
		[...names].map((name) => {
			const [a, b] = [before[name], fields[name]];
			return [name, a && b ? [...new Set([...a, ...b])] : null];
		}),
	);
}

// The compiler writes a .tsrx page's reads without the call beside them, so there the call stays in the browser.
function withoutLinkChoice(decision: SetupDecision): SetupDecision {
	if (decision.cost?.pays !== 'link' && decision.cost?.pays !== 'ready') return decision;
	const { stored: _stored, ...declined } = decision;
	return {
		...declined,
		chosen: false,
		reasons: [
			...decision.reasons,
			{
				basis: 'proven',
				text: 'a .tsrx page cannot yet keep the call beside its stored result, so the call runs in the browser',
			},
		],
	};
}

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest();

// A stored result read from an emitted file, or carried inline: the reader's imports and the expression it exports.
function emittedReader(
	stored: StoredResult,
	inWorker: boolean,
	emit: () => string,
): { imports: string; expression: string } {
	const runtime = JSON.stringify(RUNTIME_SPECIFIER);
	if (stored.chosen === 'inline')
		return {
			imports: `import { inlineSetup } from ${runtime};\n`,
			expression: `() => inlineSetup(${JSON.stringify(Buffer.from(stored.bytes).toString('base64'))})`,
		};
	const url = `import.meta.ROLLUP_FILE_URL_${emit()}`;
	const integrity = JSON.stringify(`sha256-${sha256(stored.bytes).toString('base64')}`);
	const known = stored.link ?? stored.ready;
	const reader = stored.ready
		? inWorker
			? 'storedWhenReadyInWorker'
			: 'storedWhenReady'
		: !stored.link
			? 'storedSetupFile'
			: inWorker
				? 'storedOrComputedInWorker'
				: 'storedOrComputed';
	return {
		imports: `import { ${reader} } from ${runtime};\n`,
		expression: `${reader}(${url}, ${integrity}${known ? `, ${JSON.stringify(known)}` : ''})`,
	};
}

type ByValues = {
	readonly indices: readonly number[];
	/** Each stored combination: its values as JSON, its reader, and whether that reader keeps the call beside it. */
	readonly entries: readonly (readonly [string, string, boolean])[];
	/**
	 * Each combination that starts readers: later calls' read when ready, started when it is picked, and calls inside it,
	 * started when the page computes it. Its values as JSON and their makers.
	 */
	readonly ahead: readonly (readonly [string, readonly string[], readonly string[]])[];
};

function byValuesModule({ indices, entries, ahead }: ByValues): string {
	const imports = entries.map(([, specifier], index) => `import r${index} from ${JSON.stringify(specifier)};\n`);
	const table = entries.map(([values, , computable], index) => `[${JSON.stringify(values)}, r${index}, ${computable}]`);
	const later = ahead.flatMap(([, makers, inside]) => [...makers, ...inside]);
	const laterImports = later.map((specifier, index) => `import a${index} from ${JSON.stringify(specifier)};\n`);
	let next = 0;
	const named = (makers: readonly string[]) => `[${makers.map(() => `a${next++}`).join(', ')}]`;
	const starts = ahead.map(([values, makers, inside]) => `[${JSON.stringify(values)}, ${named(makers)}, ${named(inside)}]`);
	return `${imports.join('')}${laterImports.join('')}import { storedByValues } from ${JSON.stringify(RUNTIME_SPECIFIER)};\nexport default storedByValues(${JSON.stringify(indices)}, [${table.join(', ')}]${starts.length > 0 ? `, [${starts.join(', ')}]` : ''});\n`;
}

// A reason can quote an error that names a file by its path on this machine; the report names it from the app root.
function rootRelative(report: string, root: string): string {
	let text = report;
	for (const path of machinePathRoots(root))
		text = text.replaceAll(`${path}/`, `${relative(root, path) || '.'}/`);
	return text;
}

// What the report keeps: no result bytes, no measured times and no reuse of an earlier build's runs, which vary
// between builds of one tree.
function reportedDecision(
	{ stored: _stored, cost: _cost, runsReused: _reused, headStart: _headStart, inside: _inside, ...reported }: SetupDecision,
	file: string,
	start: number,
): ReportedDecision {
	return { ...reported, file, start };
}

type ReportedDecision = Omit<SetupDecision, 'stored' | 'cost' | 'runsReused' | 'headStart' | 'inside'> & {
	readonly file: string;
	readonly start: number;
};

/**
 * The module that reads one stored result. A sync result travels inside it. An async result is a file the module
 * imports, so the file is fetched with the code that imports it: a handler's result with that handler's code.
 */
function readerModule(resultsDir: string, key: string, stored: StoredResult): string {
	const runtime = JSON.stringify(RUNTIME_SPECIFIER);
	if (stored.chosen === 'inline')
		return `import { inlineSetup } from ${runtime};\nexport default () => inlineSetup(${JSON.stringify(Buffer.from(stored.bytes).toString('base64'))});\n`;
	mkdirSync(resultsDir, { recursive: true });
	const file = join(resultsDir, `${key}.bin`);
	writeFileSync(file, stored.bytes);
	const integrity = `sha256-${sha256(stored.bytes).toString('base64')}`;
	return `import url from ${JSON.stringify(file)};\nimport { storedSetupFile } from ${runtime};\nexport default storedSetupFile(url, ${JSON.stringify(integrity)});\n`;
}
