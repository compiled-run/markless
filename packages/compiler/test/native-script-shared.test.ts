import { createContext, runInContext } from 'node:vm';
import { expect, it } from 'vitest';
import { NATIVE_SCRIPT_ENGINE, nativeScriptOf, nativeScriptText } from '../src/passes/native-script.ts';

const page = (fn: string, code: string) =>
	nativeScriptOf([{ code: '', imports: [], functions: [{ id: fn, code }] }], ['console']);

it('gives every page the same shared parts and keeps the engine text out of each page’s own source', () => {
	const home = page('fn:home', 'return () => 1;');
	const cart = page('fn:cart', 'return () => 2;');
	expect(home.shared?.map((part) => part.id)).toEqual(cart.shared?.map((part) => part.id));
	expect(home.id).not.toBe(cart.id);
	for (const script of [home, cart]) {
		expect(script.source).not.toContain(NATIVE_SCRIPT_ENGINE.services);
		expect(script.source).not.toContain(NATIVE_SCRIPT_ENGINE.entries);
		expect(script.source.length).toBeLessThan(2000);
	}
});

it('runs two pages in one engine on one copy of the shared parts', () => {
	const home = page('fn:home', 'return () => 1;');
	const cart = page('fn:cart', 'return () => 2;');
	const context = createContext({});
	const held = new Set<string>();
	for (const script of [home, cart]) {
		for (const part of script.shared ?? []) {
			if (held.has(part.id)) continue;
			runInContext(part.source, context);
			held.add(part.id);
		}
		runInContext(script.source, context);
	}
	expect(held.size).toBe(home.shared?.length);
	expect(runInContext('Object.keys(__marklessPages).length', context)).toBe(1);
	for (const script of [home, cart])
		expect(runInContext(`typeof __markless[${JSON.stringify(script.id)}].enter`, context)).toBe('function');
});

it('keeps a page whose module reads a name the entries assign again in one closure with the whole engine text', () => {
	const reads = nativeScriptOf([{ code: 'var seen = cells;', imports: [], functions: [] }], ['console']);
	expect(reads.shared).toBeUndefined();
	expect(reads.source).toContain(NATIVE_SCRIPT_ENGINE.entries);
	const context = createContext({});
	runInContext(nativeScriptText(reads), context);
	expect(runInContext(`typeof __markless[${JSON.stringify(reads.id)}].enter`, context)).toBe('function');
});
