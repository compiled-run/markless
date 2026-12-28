// The process run-process.ts starts: it makes the calls and writes their results.
import { existsSync, readFileSync, writeFileSync, writeSync } from 'node:fs';
import { join, normalize } from 'pathe';
import { serializeGraphValue } from '../../../serializer/src/value/value.ts';
import { gzipBytes } from '../build/gzip-bytes.ts';
import { sha256Hex } from '../content-hash.ts';
import { fileUrlFor } from '../file-url.ts';
import type { SetupFileRead, SetupRunCall } from './evaluate.ts';
import {
	resultFileName,
	RUN_NOTES_FD,
	RUN_REPORT_FILE,
	type RunNote,
	type RunReport,
	type RunRequest,
} from './run-process.ts';
import { packStoredValue } from './stored-setup-runtime.ts';

type AppRead = { readonly path: string; readonly file: string | null; readonly bytes?: Uint8Array };

const input = JSON.parse(process.argv[2]!) as RunRequest;
let reads: AppRead[] = [];

const note = (said: RunNote) => writeSync(RUN_NOTES_FD, `${JSON.stringify(said)}\n`);

// A promise that fails with nobody waiting for it arrives here too; which call made it is found by running each alone.
process.on('uncaughtException', (error: unknown, origin) => {
	const what = origin === 'unhandledRejection' ? 'a promise it does not wait for failed' : 'it failed after it returned';
	note({ failed: `${what}: ${String(error).slice(0, 500)}` });
	process.exit(1);
});

function serveAppFile(url: string): Response {
	const path = decodeURIComponent(new URL(url, 'http://build.invalid').pathname);
	const file = normalize(join(input.publicDir, path));
	if (!input.publicDir || !file.startsWith(`${input.publicDir}/`) || !existsSync(file)) {
		reads.push({ path, file: null });
		return new Response('not an app file', { status: 404 });
	}
	const bytes = new Uint8Array(readFileSync(file));
	reads.push({ path, file, bytes });
	return new Response(bytes, { status: 200 });
}

const reported = (made: readonly AppRead[]): Promise<SetupFileRead[]> =>
	Promise.all(
		made.map(async ({ path, file, bytes }) =>
			bytes
				? { path, file, sha: await sha256Hex(bytes), gzipBytes: await gzipBytes(bytes) }
				: { path, file },
		),
	);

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

function deepFreeze(value: unknown) {
	if (!value || typeof value !== 'object' || Object.isFrozen(value)) return;
	Object.freeze(value);
	for (const item of Object.values(value)) deepFreeze(item);
}

// A call that writes module state gets a fresh instance of the file's modules, so no call sees what another left.
async function run(call: SetupRunCall, index: number): Promise<RunReport> {
	Math.random = seededRandom(input.seed);
	const url = `${fileUrlFor(input.file)}?${call.writesModuleState ? `call=${index}` : 'shared'}`;
	const module = (await import(url)) as Record<string, unknown>;
	for (const name of input.freeze ?? []) deepFreeze(module[name]);
	const counter = input.workCount ? (module[input.workCount] as { units: number }) : null;
	if (counter) counter.units = 0;
	const returned = (module[call.exportName] as (...args: unknown[]) => unknown)(...call.args);
	const isPromise = returned instanceof Promise;
	const value = isPromise ? await returned : returned;
	const work = counter?.units;
	const firstReads = [...reads];
	const verdict = serializeGraphValue(withoutBuffers(value));
	if (!verdict.ok)
		return { ok: false, reason: verdict.diagnostics[0]!.message, reads: await reported(firstReads) };
	const bytes = packStoredValue(value);
	writeFileSync(join(input.outDir, resultFileName(index)), bytes);
	const output = {
		ok: true as const,
		isPromise,
		sha: await sha256Hex(bytes),
		reads: await reported(firstReads),
		...(work === undefined ? {} : { work }),
	};
	if (!input.repeat) return output;
	const again = await (module[call.exportName] as (...args: unknown[]) => unknown)(...call.args);
	return { ...output, repeatSha: await sha256Hex(packStoredValue(again)) };
}

globalThis.fetch = (async (url: string | URL) => serveAppFile(String(url))) as typeof fetch;
moveClock(input.clockOffsetMs);
const reports: RunReport[] = [];
for (const [index, call] of input.calls.entries()) {
	reads = [];
	note({ starts: index });
	reports.push(
		await run(call, index).catch(async (error: unknown) => ({
			ok: false as const,
			reason: String(error),
			reads: await reported(reads),
		})),
	);
}
writeFileSync(join(input.outDir, RUN_REPORT_FILE), JSON.stringify(reports));
