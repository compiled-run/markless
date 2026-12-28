import { moduleRunnerTransform } from 'vite';
import {
	ssrDynamicImportKey,
	ssrExportAllKey,
	ssrExportNameKey,
	ssrImportKey,
	ssrImportMetaKey,
	ssrModuleExportsKey,
} from 'vite/module-runner';

const MODULE_URL = 'file:///markless-built-module.mjs';

const AsyncFunction = async function () {}.constructor as new (
	...parts: string[]
) => (...values: unknown[]) => Promise<void>;

/** Evaluates one bundled module from memory, each time as a new instance; it may lack any of the exports asked for. */
export async function evaluateModule<Exports extends object>(
	code: string,
	importModule: (specifier: string) => unknown,
): Promise<Partial<Exports>> {
	const transformed = await moduleRunnerTransform(code, null, MODULE_URL, code);
	const exports: Partial<Exports> = {};
	const values = new Map<string, unknown>([
		[ssrModuleExportsKey, exports],
		[ssrImportMetaKey, { url: MODULE_URL }],
		[ssrImportKey, async (specifier: string) => importModule(specifier)],
		[ssrDynamicImportKey, async (specifier: string) => importModule(specifier)],
		[ssrExportAllKey, () => undefined],
		[
			ssrExportNameKey,
			(name: string, get: () => unknown) =>
				Object.defineProperty(exports, name, { enumerable: true, configurable: true, get }),
		],
	]);
	const run = new AsyncFunction(...values.keys(), `"use strict";${transformed?.code ?? code}`);
	await run(...values.values());
	return exports;
}
