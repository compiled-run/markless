import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RolldownMagicString } from 'rolldown';
import type { Plugin, ResolvedConfig } from 'vite';
import { MARKLESS_BUILD_TIME_SETUP_REPORT } from '../build/chunking.ts';
import { machinePathRoots } from '../build/machine-paths.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import { moduleIdFor } from '../module-id.ts';
import { setupCalls, type SetupCall } from './candidates.ts';
import { decideSetupCalls, type SetupDecideOptions, type SetupDecision } from './decide.ts';
import type { StoredOrComputed } from './stored-setup-runtime.ts';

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
};

/**
 * Runs, at build time, calls whose inputs the build knows and whose reach reads nothing of the page, and has each
 * chosen call read its stored result instead. A module with no chosen call is left exactly as it was.
 */
export function buildTimeSetup(): Plugin & {
	readonly api: { readonly buildResultsFor: BuildResultsFor };
} {
	let config: ResolvedConfig;
	const decisions: ReportedDecision[] = [];
	// Modules finish deciding in whatever order the build transforms them; the report lists them by place.
	const byPlace = (a: ReportedDecision, b: ReportedDecision) =>
		a.file === b.file ? a.start - b.start : a.file < b.file ? -1 : 1;
	const chosenByModule = new Map<string, Promise<ChosenCall[]>>();
	const storedByKey = new Map<string, StoredResult>();
	const byValuesByKey = new Map<string, ByValues>();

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
	const chosenCalls = (context: LinkResolveContext, file: string, source: string) => {
		const memo = `${file}\n${sha256(source)}`;
		let chosen = chosenByModule.get(memo);
		if (!chosen) chosenByModule.set(memo, (chosen = decideModule(context, file, source)));
		return chosen;
	};

	const decideModule = async (context: LinkResolveContext, file: string, source: string) => {
		const { calls } = setupCalls(source, file);
		if (calls.length === 0) return [];
		const options = decideOptions();
		const decided = await decideSetupCalls(context, file, calls, options);
		const chosen: ChosenCall[] = [];
		for (const [index, made] of decided.entries()) {
			const call = calls[index]!;
			const decision = APP_SCRIPT.test(file) ? made : withoutLinkChoice(made);
			decisions.push(reportedDecision(decision, options.display(file), call.start));
			if (!decision.chosen || !decision.stored || !decision.key) continue;
			const cost = decision.cost;
			const link: StoredOrComputed | undefined =
				cost?.pays === 'link' && cost.computeMs !== undefined
					? { resultBytes: cost.resultGzipBytes, inputBytes: cost.inputGzipBytes, computeMs: cost.computeMs }
					: undefined;
			storedByKey.set(decision.key, { chosen: decision.chosen, bytes: decision.stored, ...(link ? { link } : {}) });
			chosen.push({ call, specifier: `${READER_SPECIFIER}${decision.key}`, computable: link !== undefined });
		}
		return byValues(chosen);
	};

	// The chosen combinations of one call whose arguments come from fixed sets become one call that picks by value.
	const byValues = (chosen: readonly ChosenCall[]): ChosenCall[] => {
		const sets = new Map<number, ChosenCall[]>();
		const single: ChosenCall[] = [];
		for (const made of chosen) {
			if (!made.call.finite) single.push(made);
			else sets.set(made.call.start, [...(sets.get(made.call.start) ?? []), made]);
		}
		for (const variants of sets.values()) {
			const { call } = variants[0]!;
			const indices = call.finite!.indices;
			const entries = variants.map(
				({ call: variant, specifier, computable }) =>
					[
						JSON.stringify(indices.map((index) => variant.args[index])),
						specifier.replace(READER_SPECIFIER, MAKER_SPECIFIER),
						computable,
					] as const,
			);
			const key = sha256(JSON.stringify([indices, entries])).toString('hex').slice(0, 16);
			byValuesByKey.set(key, { indices, entries });
			single.push({ call, specifier: `${VALUES_SPECIFIER}${key}`, computable: false });
		}
		return single.toSorted((a, b) => a.call.start - b.call.start);
	};

	const buildResultsFor: BuildResultsFor = async (context, file, source) => {
		if (!config || !isAppModule(file)) return undefined;
		const chosen = await chosenCalls(context, file, source);
		if (chosen.length === 0) return undefined;
		return Object.fromEntries(chosen.map(({ call, specifier }) => [call.start, specifier]));
	};

	return {
		name: 'markless:build-time-setup',
		apply: 'build',
		enforce: 'pre',
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		api: { buildResultsFor },
		configResolved(resolved) {
			config = resolved;
		},
		resolveId(source) {
			if (source === RUNTIME_SPECIFIER) return RUNTIME_FILE;
			return [READER_SPECIFIER, VALUES_SPECIFIER, MAKER_SPECIFIER].some((prefix) => source.startsWith(prefix))
				? `\0${source}`
				: null;
		},
		load(id) {
			if (id.startsWith(VALUES_ID)) {
				const set = byValuesByKey.get(id.slice(VALUES_ID.length));
				return set ? byValuesModule(set) : null;
			}
			if (id.startsWith(MAKER_ID)) {
				const key = id.slice(MAKER_ID.length);
				const stored = storedByKey.get(key);
				if (!stored) return null;
				const runtime = JSON.stringify(RUNTIME_SPECIFIER);
				if (stored.chosen === 'inline')
					return `import { inlineSetup } from ${runtime};\nexport default () => () => inlineSetup(${JSON.stringify(Buffer.from(stored.bytes).toString('base64'))});\n`;
				const ref = this.emitFile({ type: 'asset', name: `${key}.bin`, source: stored.bytes });
				const integrity = JSON.stringify(`sha256-${sha256(stored.bytes).toString('base64')}`);
				const make = stored.link
					? `storedOrComputed(import.meta.ROLLUP_FILE_URL_${ref}, ${integrity}, ${JSON.stringify(stored.link)})`
					: `storedSetupFile(import.meta.ROLLUP_FILE_URL_${ref}, ${integrity})`;
				return `import { ${stored.link ? 'storedOrComputed' : 'storedSetupFile'} } from ${runtime};\nexport default () => ${make};\n`;
			}
			if (!id.startsWith(READER_ID)) return null;
			const key = id.slice(READER_ID.length);
			const stored = storedByKey.get(key);
			if (!stored) return null;
			// Not a file module: those are fetched ahead with the code that imports them, and this page decides first.
			if (stored.link) {
				const ref = this.emitFile({ type: 'asset', name: `${key}.bin`, source: stored.bytes });
				const integrity = `sha256-${sha256(stored.bytes).toString('base64')}`;
				return `import { storedOrComputed } from ${JSON.stringify(RUNTIME_SPECIFIER)};\nexport default storedOrComputed(import.meta.ROLLUP_FILE_URL_${ref}, ${JSON.stringify(integrity)}, ${JSON.stringify(stored.link)});\n`;
			}
			return readerModule(join(decideOptions().workDir, 'results'), key, stored);
		},
		transform: {
			filter: { id: { include: APP_SCRIPT, exclude: [/node_modules/, /\?/, /^\0/] } },
			async handler(code, id) {
				if (!isAppModule(id)) return null;
				const chosen = await chosenCalls(this as unknown as LinkResolveContext, id, code);
				if (chosen.length === 0) return null;
				const output = new RolldownMagicString(code);
				// A call inside another call's arguments goes with it when that call reads its result instead.
				const replaced = chosen.filter(({ computable }) => !computable).map(({ call }) => call);
				const imports = chosen.map(({ call, specifier, computable }, index) => {
					if (replaced.some((outer) => outer !== call && outer.start <= call.start && call.end <= outer.end))
						return '';
					if (call.finite) {
						// The page's own argument values pick the result, so the call keeps its arguments as written.
						output.appendLeft(call.start, `${READER_NAME}${index}(`);
						output.prependRight(call.finite.calleeEnd, ')');
					} else if (computable) {
						output.appendLeft(call.start, `${READER_NAME}${index}(() => `);
						output.prependRight(call.end, ')');
					} else output.overwrite(call.start, call.end, `${READER_NAME}${index}()`);
					return `import ${READER_NAME}${index} from ${JSON.stringify(specifier)};\n`;
				});
				output.prepend(imports.join(''));
				return {
					code: output.toString(),
					map: output.generateMap({ hires: true }).toString(),
				};
			},
		},
		generateBundle() {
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

// The compiler writes a .tsrx page's reads without the call beside them, so there the call stays in the browser.
function withoutLinkChoice(decision: SetupDecision): SetupDecision {
	if (decision.cost?.pays !== 'link') return decision;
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

type ByValues = {
	readonly indices: readonly number[];
	/** Each stored combination: its values as JSON, its reader, and whether that reader keeps the call beside it. */
	readonly entries: readonly (readonly [string, string, boolean])[];
};

function byValuesModule({ indices, entries }: ByValues): string {
	const imports = entries.map(([, specifier], index) => `import r${index} from ${JSON.stringify(specifier)};\n`);
	const table = entries.map(([values, , computable], index) => `[${JSON.stringify(values)}, r${index}, ${computable}]`);
	return `${imports.join('')}import { storedByValues } from ${JSON.stringify(RUNTIME_SPECIFIER)};\nexport default storedByValues(${JSON.stringify(indices)}, [${table.join(', ')}]);\n`;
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
	{ stored: _stored, cost: _cost, runsReused: _reused, ...reported }: SetupDecision,
	file: string,
	start: number,
): ReportedDecision {
	return { ...reported, file, start };
}

type ReportedDecision = Omit<SetupDecision, 'stored' | 'cost' | 'runsReused'> & {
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
