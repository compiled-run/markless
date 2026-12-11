import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { serializeGraphValue } from '../../../serializer/src/index.ts';
import { packStoredValue, unpackStoredValue } from './stored-setup-runtime.ts';
import type { SetupRunInput, SetupRunOutput, SetupFileRead } from './evaluate.ts';

const input = JSON.parse(process.argv[2]!) as SetupRunInput;
const reads: SetupFileRead[] = [];

function serveAppFile(url: string): Response {
	const path = decodeURIComponent(new URL(url, 'http://build.invalid').pathname);
	const file = normalize(join(input.publicDir, path));
	if (!file.startsWith(input.publicDir) || !existsSync(file)) {
		reads.push({ path, file: null, bytes: 0 });
		return new Response('not an app file', { status: 404 });
	}
	const bytes = readFileSync(file);
	reads.push({ path, file, bytes: bytes.length });
	return new Response(bytes, { status: 200 });
}

function seededRandom(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) >>> 0;
		return state / 4294967296;
	};
}

function moveClock(offsetMs: number) {
	const now = performance.now.bind(performance);
	performance.now = () => now() + offsetMs;
	const dateNow = Date.now;
	Date.now = () => dateNow() + offsetMs;
}

// Typed arrays are checked by kind; their bytes travel beside the value.
function withoutBuffers(value: unknown, seen = new Map<object, unknown>()): unknown {
	if (ArrayBuffer.isView(value))
		return new (value.constructor as new (length: number) => unknown)(0);
	if (!value || typeof value !== 'object') return value;
	if (seen.has(value)) return seen.get(value);
	if (Array.isArray(value)) {
		const copy: unknown[] = [];
		seen.set(value, copy);
		for (const item of value) copy.push(withoutBuffers(item, seen));
		return copy;
	}
	if (
		value instanceof Map ||
		value instanceof Set ||
		Object.getPrototypeOf(value) !== Object.prototype
	)
		return value;
	const copy: Record<string, unknown> = {};
	seen.set(value, copy);
	for (const [key, item] of Object.entries(value)) copy[key] = withoutBuffers(item, seen);
	return copy;
}

async function run(): Promise<SetupRunOutput> {
	globalThis.fetch = (async (url: string | URL) => serveAppFile(String(url))) as typeof fetch;
	Math.random = seededRandom(input.seed);
	moveClock(input.clockOffsetMs);
	const module = (await import(input.file)) as Record<string, (...args: unknown[]) => unknown>;
	const started = performance.now();
	const returned = module[input.exportName]!(...input.args);
	const isPromise = returned instanceof Promise;
	const value = isPromise ? await returned : returned;
	const computeMs = performance.now() - started;
	const verdict = serializeGraphValue(withoutBuffers(value));
	if (!verdict.ok) return { ok: false, reason: verdict.diagnostics[0]!.message, reads };
	const bytes = packStoredValue(value);
	const decodeStarted = performance.now();
	unpackStoredValue(bytes.slice().buffer);
	const decodeMs = performance.now() - decodeStarted;
	writeFileSync(input.outFile, bytes);
	const sha = createHash('sha256').update(bytes).digest('hex');
	return { ok: true, isPromise, computeMs, decodeMs, bytes: bytes.length, sha, reads };
}

process.stdout.write(
	JSON.stringify(
		await run().catch((error: unknown) => ({ ok: false, reason: String(error), reads })),
	),
);
