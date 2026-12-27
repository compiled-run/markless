import type { CallReachResult } from '@markless/compiler';
import { sha256Hex } from '../content-hash.ts';
import { callReachWithFacts, isScript } from '../hooks/call-reach.ts';
import type { LinkResolveContext } from '../link-driver.ts';
import type { ModuleSources } from '../module-sources.ts';
import { TSRX_SOURCE_FILE } from '../virtual-ids.ts';
import type { SetupCall } from './candidates.ts';
import { BUILD_CALL_EXPORT } from './local-function.ts';
import { provenRefusals, readsNeedingRuns, type SetupReason } from './policy.ts';

/** The module whose export the runs call, and any module that exists only in the build. */
export type CallTarget = {
	readonly entry: string;
	readonly exportName: string;
	readonly virtualSources: ReadonlyMap<string, string>;
};

/** A call the analysis lets the build run: what it runs, what it reaches, and the key its runs are kept under. */
export type PlannedCall = {
	readonly call: SetupCall;
	readonly label: string;
	readonly target: CallTarget;
	readonly reach: CallReachResult;
	readonly reasons: readonly SetupReason[];
	/** Every module the call's import graph evaluates, by content, with the call itself. */
	readonly codeKey: string;
};

const hashByText = new WeakMap<Promise<string | undefined>, Promise<string>>();

// Many calls reach the same modules; a module's text is one promise until it changes, so its hash is worked out once.
function moduleHash(context: object, sources: ModuleSources, module: string): Promise<string> {
	// A file that is not script is no module of the build's own, and one that is not text fails the run it is part of.
	if (!isScript(module)) return sha256Hex(sources.host.readText(module) ?? '');
	const text = sources.textOf(context, module);
	let hash = hashByText.get(text);
	if (!hash) hashByText.set(text, (hash = text.then((read) => sha256Hex(read ?? ''))));
	return hash;
}

export function setupCallLabel(call: SetupCall, place: string): string {
	const name = 'local' in call ? call.local.name : call.exportName;
	return `${name}(${call.args.map((arg) => JSON.stringify(arg)).join(', ')}) in ${place}@${call.start}`;
}

/** The analysis's answer for one call: a plan to run it, or the proven reasons it stays in the browser. */
export async function planCall(
	context: LinkResolveContext,
	sources: ModuleSources,
	importer: string,
	call: SetupCall,
	display: (path: string) => string,
): Promise<PlannedCall | readonly SetupReason[]> {
	const target = await callTarget(context, importer, call);
	if ('unresolved' in target)
		return [{ basis: 'proven', text: `${target.unresolved} does not resolve to a module file` }];
	const { reach, factsOf } = await callReachWithFacts(
		context,
		sources,
		target.entry,
		target.exportName,
		target.virtualSources,
		call.args,
	);
	const refusals = [
		...provenRefusals(reach, factsOf, display),
		...componentModuleRefusals(reach, display),
	];
	if (refusals.length > 0) return refusals;
	const needs = readsNeedingRuns(reach);
	return {
		call,
		label: setupCallLabel(call, display(importer)),
		target,
		reach,
		reasons: [
			{
				basis: 'proven',
				text: `reaches ${reach.unitsReached} functions in ${reach.modules.length} modules and reads nothing of the page${needs.length ? `; ${needs.join(', ')} left to the runs` : ''}`,
			},
		],
		codeKey: await sha256Hex(
			JSON.stringify([
				target.exportName,
				call.args,
				await Promise.all(
					reach.modules.map(async (module) => {
						const virtual = target.virtualSources.get(module);
						return [
							module,
							await (virtual === undefined
								? moduleHash(context, sources, module)
								: sha256Hex(virtual)),
						];
					}),
				),
			]),
		),
	};
}

// What a `.tsui` module exports is compiled for the page; a run executes plain modules only.
function componentModuleRefusals(
	reach: CallReachResult,
	display: (path: string) => string,
): SetupReason[] {
	return reach.modules
		.filter((module) => TSRX_SOURCE_FILE.test(module))
		.map((module) => ({
			basis: 'proven',
			text: `reaches ${display(module)}, a .tsui module, which the run does not compile`,
		}));
}

async function callTarget(
	context: LinkResolveContext,
	importer: string,
	call: SetupCall,
): Promise<CallTarget | { readonly unresolved: string }> {
	if ('local' in call) {
		const entry = `${importer}.${call.local.name}.markless-build-call.ts`;
		return {
			entry,
			exportName: BUILD_CALL_EXPORT,
			virtualSources: new Map([[entry, call.local.module]]),
		};
	}
	const file = await resolvedModule(context, importer, call.specifier);
	if (!file) return { unresolved: call.specifier };
	return { entry: file, exportName: call.exportName, virtualSources: new Map() };
}

async function resolvedModule(
	context: LinkResolveContext,
	importer: string,
	specifier: string,
): Promise<string | null> {
	const result = await context.resolve(specifier, importer, { skipSelf: true });
	if (!result) return null;
	const id = typeof result === 'string' ? result : result.external ? null : result.id;
	if (!id || id.startsWith('\0') || id.includes('?')) return null;
	return id;
}
