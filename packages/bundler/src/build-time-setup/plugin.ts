import { join, relative } from 'pathe';
import { RolldownMagicString } from 'rolldown';
import type { Plugin, ResolvedConfig } from 'vite';
import { MARKLESS_BUILD_TIME_SETUP_REPORT } from '../build/chunking.ts';
import { machinePathRoots } from '../build/machine-paths.ts';
import { base64Of, integrityOf } from '../content-hash.ts';
import { filePathFrom } from '../file-url.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import { moduleIdFor } from '../module-id.ts';
import type { ModuleSources } from '../module-sources.ts';
import { setupCalls, type SetupCall } from './candidates.ts';
import { decideSetupCalls, type SetupDecideOptions, type SetupDecision } from './decide.ts';
import { writeWorkFile } from './run-process.ts';

const APP_SCRIPT = /\.[cm]?[jt]sx?$/;
const RUNTIME_SPECIFIER = '\0markless:stored-setup';
const RUNTIME_FILE = filePathFrom(
	new URL(
		import.meta.url.endsWith('.ts') ? './stored-setup-runtime.ts' : './stored-setup-runtime.js',
		import.meta.url,
	).href,
);
// What emitted code imports to read one stored result; each names the result by its key.
const READER_SPECIFIER = 'markless:build-result/';
const READER_ID = `\0${READER_SPECIFIER}`;
const READER_NAME = '__marklessBuildResult';
// A call that reaches a whole client library has tens of thousands of proven reasons, and a store has a call per component.
const REPORTED_REASONS = 20;

/** The calls in a browser module the build ran ahead of time, by where each starts, with the module that reads its result. */
export type BuildResultsFor = (
	context: LinkResolveContext,
	file: string,
	source: string,
) => Promise<Readonly<Record<string, string>> | undefined>;

type ChosenCall = { readonly call: SetupCall; readonly specifier: string };
type StoredResult = { readonly chosen: 'file' | 'inline'; readonly bytes: Uint8Array };

/**
 * Runs, at build time, calls whose inputs the build knows and whose reach reads nothing of the page, and has each
 * chosen call read its stored result instead. A module with no chosen call is left exactly as it was.
 */
export function buildTimeSetup(sources: ModuleSources): Plugin & {
	readonly api: { readonly buildResultsFor: BuildResultsFor };
} {
	let config: ResolvedConfig;
	const decisions: ReportedDecision[] = [];
	// Modules finish deciding in whatever order the build transforms them; the report lists them by place.
	const byPlace = (a: ReportedDecision, b: ReportedDecision) =>
		a.file === b.file ? a.start - b.start : a.file < b.file ? -1 : 1;
	const chosenByModule = new Map<string, Map<string, Promise<ChosenCall[]>>>();
	const storedByKey = new Map<string, StoredResult>();

	const isAppModule = (file: string) =>
		file.startsWith(`${config.root}/`) && !file.includes('/node_modules/');

	const decideOptions = (): SetupDecideOptions => ({
		publicDir: config.publicDir,
		workDir: join(config.cacheDir, 'markless-build-time-setup'),
		tell: (message) => config.logger.info(`Markless: ${message}.`),
		// The report is client output: it names modules root-relative, as every id written there must.
		display: (path: string) => moduleIdFor(path, config.root),
		env: config.env,
		sources,
	});

	// Each module is decided once per source, however many times and environments transform it.
	const chosenCalls = (context: LinkResolveContext, file: string, source: string) => {
		let bySource = chosenByModule.get(file);
		if (!bySource) chosenByModule.set(file, (bySource = new Map()));
		let chosen = bySource.get(source);
		if (!chosen) bySource.set(source, (chosen = decideModule(context, file, source)));
		return chosen;
	};

	const decideModule = async (context: LinkResolveContext, file: string, source: string) => {
		const { calls } = setupCalls(source, file);
		if (calls.length === 0) return [];
		const options = decideOptions();
		const decided = await decideSetupCalls(context, file, calls, options);
		const chosen: ChosenCall[] = [];
		for (const [index, decision] of decided.entries()) {
			const call = calls[index]!;
			decisions.push(reportedDecision(decision, options.display(file), call.start));
			if (!decision.chosen || !decision.stored || !decision.key) continue;
			storedByKey.set(decision.key, { chosen: decision.chosen, bytes: decision.stored });
			chosen.push({ call, specifier: `${READER_SPECIFIER}${decision.key}` });
		}
		return chosen;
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
		sharedDuringBuild: true,
		applyToEnvironment: (environment) => environment.config.consumer === 'client',
		api: { buildResultsFor },
		configResolved(resolved) {
			config = resolved;
		},
		resolveId(source) {
			if (source === RUNTIME_SPECIFIER) return RUNTIME_FILE;
			return source.startsWith(READER_SPECIFIER) ? `\0${source}` : null;
		},
		load(id) {
			if (!id.startsWith(READER_ID)) return null;
			const key = id.slice(READER_ID.length);
			const stored = storedByKey.get(key);
			if (!stored) return null;
			return readerModule(join(decideOptions().workDir, 'results'), key, stored);
		},
		transform: {
			filter: { id: { include: APP_SCRIPT, exclude: [/node_modules/, /\?/, /^\0/] } },
			async handler(code, id) {
				if (!isAppModule(id)) return null;
				const chosen = await chosenCalls(this as unknown as LinkResolveContext, id, code);
				if (chosen.length === 0) return null;
				const output = new RolldownMagicString(code);
				const imports = chosen.map(({ call, specifier }, index) => {
					output.overwrite(call.start, call.end, `${READER_NAME}${index}()`);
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

// A reason can quote an error that names a file by its path on this machine; the report names it from the app root.
function rootRelative(report: string, root: string): string {
	let text = report;
	for (const path of machinePathRoots(root))
		text = text.replaceAll(`${path}/`, `${relative(root, path) || '.'}/`);
	return text;
}

// What the report keeps: no result bytes, no measured times and no reuse of an earlier build's runs, which vary
// between builds of one tree.
export function reportedDecision(
	{ stored: _stored, cost: _cost, runsReused: _reused, reasons, ...reported }: SetupDecision,
	file: string,
	start: number,
): ReportedDecision {
	const kept = reasons.filter(({ basis }, index) => index < REPORTED_REASONS || basis === 'checked');
	const leftOut = reasons.length - kept.length;
	return {
		...reported,
		reasons: kept,
		...(leftOut > 0 ? { reasonsLeftOut: leftOut } : {}),
		file,
		start,
	};
}

type ReportedDecision = Omit<SetupDecision, 'stored' | 'cost' | 'runsReused'> & {
	/** How many more proven reasons there are than the ones listed. */
	readonly reasonsLeftOut?: number;
	readonly file: string;
	readonly start: number;
};

/**
 * The module that reads one stored result. A sync result travels inside it. An async result is a file the module
 * imports, so the file is fetched with the code that imports it: a handler's result with that handler's code.
 */
async function readerModule(resultsDir: string, key: string, stored: StoredResult): Promise<string> {
	const runtime = JSON.stringify(RUNTIME_SPECIFIER);
	if (stored.chosen === 'inline')
		return `import { inlineSetup } from ${runtime};\nexport default () => inlineSetup(${JSON.stringify(base64Of(stored.bytes))});\n`;
	const file = await writeWorkFile(resultsDir, `${key}.bin`, stored.bytes);
	const integrity = await integrityOf(stored.bytes);
	return `import url from ${JSON.stringify(file)};\nimport { storedSetupFile } from ${runtime};\nexport default storedSetupFile(url, ${JSON.stringify(integrity)});\n`;
}
