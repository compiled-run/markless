import { afterEach, expect, test } from 'vitest';
import type { CompileTsrxModuleInput, CompileTsrxModuleResult } from '../src/artifacts.ts';
import {
	clearCompileCache,
	useCompileRunner,
	usePersistentCompileStore,
	type PersistentCompileStore,
} from '../src/compile-cache.ts';
import { compileTsrxModule } from '../src/index.ts';
import { defaultCompilerPasses } from '../src/pass-registry.ts';

// The client build and the server build compile a component with the same input but for the symbols its children sent.
// They share results through the persistent store only.

afterEach(() => {
	usePersistentCompileStore(undefined);
	clearCompileCache();
});

function sharedStore(): PersistentCompileStore {
	const results = new Map<string, CompileTsrxModuleResult>();
	const unlinked = new Map<string, string>();
	const copy = (key: string) => {
		const found = results.get(key);
		return found && structuredClone(found);
	};
	return {
		read: (_source, key) => copy(key),
		write: (_source, key, result) => void results.set(key, result),
		noteUnlinked: (_source, unlinkedKey, key) => void unlinked.set(unlinkedKey, key),
		readUnlinked: (_source, unlinkedKey) => copy(unlinked.get(unlinkedKey) ?? ''),
	};
}

const childSource = `
export function Song({ song, onSelect }) @{
	<button onClick={() => onSelect(song.name)}>{song.name}</button>
}
`;
const parent = {
	filename: 'src/Library.tsui',
	source: `
import { state } from '@markless/core';
import { Song } from './Song.tsui';
export function Library() @{
	let song = state({ name: 'Cedar' });
	let selected = state('none');
	<section>
		<Song song={song} onSelect={(name) => selected = name} />
		<p onClick={() => selected = 'none'}>{selected}</p>
	</section>
}
`,
};
const plain = (id: string) => ({ id, chunk: `virtual:markless:symbol:${id}`, exportName: 'run' });

async function capturing() {
	const child = await compileTsrxModule({ filename: 'src/Song.tsui', source: childSource, symbols: [] });
	return {
		...plain('imported:Song:symbol:0'),
		componentEdgeId: 'component-edge:0',
		captureSymbol: child.captureAnalysis.extractedSymbols.find(({ kind }) => kind === 'event-handler')!,
	};
}

async function serverCompile(
	client: CompileTsrxModuleInput['symbols'],
	server: CompileTsrxModuleInput['symbols'],
	overrides: Partial<CompileTsrxModuleInput> = {},
) {
	usePersistentCompileStore(sharedStore());
	await compileTsrxModule({ ...parent, symbols: client });
	clearCompileCache();
	const starts: string[] = [];
	useCompileRunner((_input, key) => void starts.push(key));
	const linked = await compileTsrxModule({ ...parent, ...overrides, symbols: server });
	useCompileRunner(undefined);
	usePersistentCompileStore(undefined);
	clearCompileCache();
	return { linked, fresh: await compileTsrxModule({ ...parent, ...overrides, symbols: server }), compiles: starts.length };
}

test('the server build links other symbols into the client result without compiling, and gets the same result', async () => {
	const { linked, fresh, compiles } = await serverCompile([plain('client')], [plain('a'), plain('b')]);
	expect(compiles).toBe(0);
	expect(linked).toStrictEqual(fresh);
	expect(linked.symbolResolverModule).toContain('virtual:markless:symbol:b');
	expect(linked.symbolResolverModule).not.toContain('virtual:markless:symbol:client');
	expect(linked.semanticGraph.componentEdges).toHaveLength(1);
});

test('symbols that bring the same capture under another chunk are linked too', async () => {
	const symbol = await capturing();
	const { linked, fresh, compiles } = await serverCompile([symbol], [{ ...symbol, chunk: 'server-chunk.js' }]);
	expect(compiles).toBe(0);
	expect(linked).toStrictEqual(fresh);
	expect(linked.symbolResolverModule).toContain('server-chunk.js');
});

test('symbols that bring another capture compile the component in full', async () => {
	const { linked, fresh, compiles } = await serverCompile([plain('client')], [await capturing()]);
	expect(compiles).toBe(1);
	expect(linked).toStrictEqual(fresh);
	expect(linked.captureAnalysis.extractedSymbols.map(({ loaderSymbolId }) => loaderSymbolId)).toContain(
		'imported:Song:symbol:0',
	);
});

test('an input that differs in more than its symbols is compiled in full', async () => {
	const { compiles } = await serverCompile([plain('client')], [plain('a')], { omitAuthoredSource: true });
	expect(compiles).toBe(1);
});

test('only capture analysis and the resolver read symbols', () => {
	const readers = (artifact: string) =>
		defaultCompilerPasses.filter(({ consumes }) => consumes.includes(artifact)).map(({ passId }) => passId);
	expect(readers('symbols')).toEqual(['capture-analysis']);
	expect(readers('symbolResolverModuleInput')).toEqual(['symbol-resolver-module']);
});
