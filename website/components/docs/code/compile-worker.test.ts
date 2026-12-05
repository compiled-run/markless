import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { WorkerReply, WorkerRequest } from './protocol.ts';

const parser = vi.hoisted(() => {
	let settle: { resolve: () => void; reject: (error: unknown) => void } | undefined;
	return {
		ready: undefined as Promise<void> | undefined,
		reset() {
			this.ready = new Promise<void>((resolve, reject) => (settle = { resolve, reject }));
			this.ready.catch(() => {});
		},
		resolve: () => settle!.resolve(),
		reject: (error: unknown) => settle!.reject(error),
	};
});

vi.mock('./parser-wasm.ts', () => ({
	get parserReady() {
		return parser.ready;
	},
}));
vi.mock('./worker-sources.ts', () => ({ workerSourceHost: () => ({}) }));
vi.mock('./compile.ts', () => ({
	createBlockCompiler: () => ({
		compile: async () => ({ ok: true, entry: 'main.tsrx', modules: [] }),
	}),
}));

let listener: ((event: { data: WorkerRequest }) => void) | undefined;
const replies: WorkerReply[] = [];

beforeEach(async () => {
	vi.resetModules();
	parser.reset();
	replies.length = 0;
	vi.stubGlobal('self', {
		postMessage: (message: WorkerReply) => replies.push(message),
		addEventListener: (_type: string, handler: typeof listener) => (listener = handler),
	});
	await import('./compile-worker.ts');
});

afterEach(() => {
	vi.unstubAllGlobals();
});

const request = (id: number, warmUp = false): WorkerRequest => ({
	id,
	block: 'counter',
	files: [{ name: 'main.tsrx', code: '' }],
	warmUp,
});
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

it('answers a request that arrived before the parser finished loading once it has', async () => {
	listener!({ data: request(1) });
	await settled();
	expect(replies).toEqual([]);
	parser.resolve();
	await vi.waitFor(() => expect(replies).toEqual([{ id: 1, outcome: { ok: true, entry: 'main.tsrx', modules: [] } }]));
});

it('answers every request with the error when the parser binary fails to download', async () => {
	listener!({ data: request(1, true) });
	parser.reject(new TypeError('Failed to fetch'));
	listener!({ data: request(2) });
	await vi.waitFor(() => expect(replies).toHaveLength(2));
	const message = 'The compiler could not load: Failed to fetch';
	expect(replies).toEqual([
		{ id: 1, outcome: { ok: false, diagnostics: [{ file: '', line: 0, column: 0, message }] } },
		{ id: 2, outcome: { ok: false, diagnostics: [{ file: '', line: 0, column: 0, message }] } },
	]);
});
