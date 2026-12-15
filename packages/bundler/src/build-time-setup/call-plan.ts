import { createHash } from 'node:crypto';
import type { CallReachResult } from '@markless/compiler';
import { callReachWithFacts, fileHashOf } from '../hooks/call-reach.ts';
import type { ExportWriters } from '../hooks/export-writers.ts';
import type { LinkResolveContext } from '../link-driver.ts';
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
	/** Every module the call's import graph evaluates, by content, with the call itself and its result arguments' keys. */
	readonly codeKey: string;
	/** The files holding the results the runs pass as arguments, by argument place. */
	readonly resultFiles?: readonly { readonly index: number; readonly file: string }[];
};

export const sha256 = (data: string | Uint8Array) =>
	createHash('sha256').update(data).digest('hex');

export function setupCallLabel(call: SetupCall, place: string): string {
	const name = 'local' in call ? call.local.name : call.exportName;
	const results = new Map(call.resultArgs?.map((result) => [result.index, result.label]));
	const args = call.args.map((arg, index) =>
		results.has(index) ? `the result of ${results.get(index)}` : JSON.stringify(arg),
	);
	return `${name}(${args.join(', ')}) in ${place}@${call.start}`;
}

/** The plan with its result arguments filled from the files the other calls' runs wrote, keyed by those results. */
export function withResultFiles(
	plan: PlannedCall,
	results: readonly { readonly index: number; readonly file: string; readonly key: string }[],
): PlannedCall {
	return {
		...plan,
		codeKey: sha256(JSON.stringify([plan.codeKey, results.map(({ index, key }) => [index, key])])),
		resultFiles: results.map(({ index, file }) => ({ index, file })),
	};
}

/** The analysis's answer for one call: a plan to run it, or the proven reasons it stays in the browser. */
export async function planCall(
	context: LinkResolveContext,
	importer: string,
	call: SetupCall,
	display: (path: string) => string,
	exportWriters?: () => Promise<ExportWriters>,
): Promise<PlannedCall | readonly SetupReason[]> {
	const target = await callTarget(context, importer, call);
	if ('unresolved' in target)
		return [{ basis: 'proven', text: `${target.unresolved} does not resolve to a module file` }];
	const { reach, factsOf } = await callReachWithFacts(
		context,
		target.entry,
		target.exportName,
		target.virtualSources,
		call.args,
		exportWriters ? await exportWriters() : undefined,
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
		codeKey: sha256(
			JSON.stringify([
				target.exportName,
				call.args,
				reach.modules.map((module) => {
					const virtual = target.virtualSources.get(module);
					return [module, virtual === undefined ? fileHashOf(module) : sha256(virtual)];
				}),
			]),
		),
	};
}

// What a `.tsrx` module exports is compiled for the page; a run executes plain modules only.
function componentModuleRefusals(
	reach: CallReachResult,
	display: (path: string) => string,
): SetupReason[] {
	return reach.modules
		.filter((module) => TSRX_SOURCE_FILE.test(module))
		.map((module) => ({
			basis: 'proven',
			text: `reaches ${display(module)}, a .tsrx module, which the run does not compile`,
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
