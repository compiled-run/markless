import { afterEach, expect, it, vi } from 'vitest';
import { loadParser } from './parser-wasm.ts';

// The smallest valid WebAssembly binary: the magic number and version 1.
const EMPTY_MODULE = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

afterEach(() => {
	vi.unstubAllGlobals();
});

it('compiles the binary from its own file, and refuses to hand it out before then', async () => {
	vi.stubGlobal('fetch', async () => new Response(EMPTY_MODULE, { headers: { 'content-type': 'application/wasm' } }));
	const parser = loadParser('/assets/yuku-tsrx.wasm');
	expect(() => parser.module()).toThrow(/before it finished loading/);
	await parser.ready;
	expect(parser.module()).toBeInstanceOf(WebAssembly.Module);
});

it('rejects once when the binary cannot be downloaded', async () => {
	vi.stubGlobal('fetch', async () => {
		throw new TypeError('Failed to fetch');
	});
	const parser = loadParser('/assets/yuku-tsrx.wasm');
	await expect(parser.ready).rejects.toThrow('Failed to fetch');
	expect(() => parser.module()).toThrow(/before it finished loading/);
});

it('rejects a binary served without the WebAssembly content type, which streaming compilation requires', async () => {
	vi.stubGlobal('fetch', async () => new Response(EMPTY_MODULE, { headers: { 'content-type': 'application/octet-stream' } }));
	await expect(loadParser('/assets/yuku-tsrx.wasm').ready).rejects.toThrow();
});

it('is ready at once where the parser ships inside the worker', async () => {
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);
	await loadParser('').ready;
	expect(fetch).not.toHaveBeenCalled();
});
