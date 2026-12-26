import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import {
	compileWorkerBytes,
	compileWorkerGraph,
	moduleGraph,
	type ModuleGraph,
} from './compile-worker-graph.ts';

const require = createRequire(import.meta.url);
const at = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const COMPILER = at('packages/compiler/src/index.ts');
const NATIVE = at('packages/compiler/src/native.ts');
const MOBILE = at('packages/mobile/src/index.ts');
const NATIVE_FACTS_MODULE = at('packages/compiler/src/passes/semantic-graph/native-facts-flag.ts');
const MOBILE_PACKAGE = `${dirname(at('packages/mobile/package.json'))}/`;

/** Every module reachable from `roots` through the imports `graph` records. */
function closure(graph: ModuleGraph, roots: Iterable<string>): Set<string> {
	const seen = new Set<string>();
	const queue = [...roots];
	for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
		if (seen.has(id)) continue;
		seen.add(id);
		queue.push(...(graph.get(id)?.importedIds ?? []));
	}
	return seen;
}

const reached = (graph: ModuleGraph, ids: Iterable<string>) => [...ids].filter((id) => graph.has(id)).sort();

it('the docs in-browser compiler loads no native-only module', async () => {
	const [worker, compiler, native, mobile] = await Promise.all([
		compileWorkerGraph(),
		moduleGraph(COMPILER),
		moduleGraph(NATIVE),
		moduleGraph(MOBILE),
	]);
	// Native-only: what the native entry's own modules load that the compiler's main entry does not, and the mobile package.
	const nativeRoots = native.get(NATIVE)?.importedIds ?? [];
	const nativeOnly = new Set([
		...[...closure(native, nativeRoots)].filter((id) => !compiler.has(id)),
		...[...mobile.keys()].filter((id) => id.startsWith(MOBILE_PACKAGE)),
	]);
	expect(nativeRoots.length).toBeGreaterThan(0);
	expect(reached(compiler, nativeRoots), 'the compiler main entry loads the native entry modules').toEqual([]);
	expect(reached(worker, nativeOnly), 'the compile worker loads native-only modules').toEqual([]);
}, 120_000);

// Every call of the native collectors in the shared analyzer goes through that module, guarded by its flag, which the site
// defines false for the worker: a call site left unguarded keeps the module's code in the shipped worker.
it('the docs in-browser compiler carries no native-fact call site of the analyzer', async () => {
	const [shipped, unfolded] = await Promise.all([compileWorkerBytes(), compileWorkerBytes({})]);
	expect(unfolded.get(NATIVE_FACTS_MODULE) ?? 0, 'without the define, the worker calls the collectors').toBeGreaterThan(0);
	expect(shipped.get(NATIVE_FACTS_MODULE) ?? 0, "the native-facts module's minified bytes in the shipped worker").toBe(0);
}, 300_000);

// The worker compiles the TSUI parser from its own .wasm file: a base64 copy of any parser built into its code doubles the download.
it('the docs in-browser compiler builds in no parser binary', async () => {
	const graph = await compileWorkerGraph();
	const tsuiYuku = dirname(require.resolve('@markless/yuku'));
	const yuku = dirname(createRequire(require.resolve('@markless/yuku')).resolve('yuku'));
	const parsers = [
		`${tsuiYuku}/yuku-tsui.js`,
		`${yuku}/wasm/inline.js`,
		`${yuku}/wasm/import.js`,
		`${yuku}/wasm/read.js`,
	];
	expect(graph.has(at('website/components/docs/code/parser-wasm.ts'))).toBe(true);
	expect(reached(graph, parsers)).toEqual([]);
}, 120_000);

// A bundler import the site does not swap loads silently, so the page would ship Rolldown and its native parser.
it('the docs in-browser compiler loads the stand-in for Rolldown and no Rolldown module', async () => {
	const graph = await compileWorkerGraph();
	expect(graph.has(at('website/components/docs/code/oxc-transform.ts'))).toBe(true);
	expect([...graph.keys()].filter((id) => /[\\/]node_modules[\\/](?:@rolldown[\\/]|rolldown[\\/])/.test(id))).toEqual([]);
}, 120_000);
