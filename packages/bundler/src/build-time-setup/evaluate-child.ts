import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serializeGraphValue } from '../../../serializer/src/value.ts';
import { packStoredValue, unpackStoredValue } from './stored-setup-runtime.ts';
import { READS_SO_FAR } from './inside-record.ts';
import type { InsideRun, SetupFileRead, SetupRunCall, SetupRunInput, SetupRunOutput } from './evaluate.ts';
import type { InsideRecord } from './inside-record.ts';

const input = JSON.parse(process.argv[2]!) as SetupRunInput;
let reads: SetupFileRead[] = [];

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

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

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
async function run(call: SetupRunCall, index: number): Promise<SetupRunOutput> {
	Math.random = seededRandom(input.seed);
	const url = `${pathToFileURL(input.file).href}?${call.writesModuleState ? `call=${index}` : 'shared'}`;
	const module = (await import(url)) as Record<string, unknown>;
	for (const name of input.freeze ?? []) deepFreeze(module[name]);
	const args = [...call.args];
	const passed = (call.resultArgs ?? []).map(({ index, file }) => {
		const bytes = readFileSync(file);
		args[index] = unpackStoredValue(new Uint8Array(bytes).buffer);
		return { index, sha: sha256(bytes) };
	});
	const counter = input.workCount ? (module[input.workCount] as { units: number }) : null;
	if (counter) counter.units = 0;
	const recorder = input.insideRecord ? (module[input.insideRecord] as { sites: Map<number, InsideRecord> }) : null;
	recorder?.sites.clear();
	const returned = (module[call.exportName] as (...args: unknown[]) => unknown)(...args);
	const isPromise = returned instanceof Promise;
	const value = isPromise ? await returned : returned;
	const work = counter?.units;
	const changed = passed.find(({ index, sha }) => sha256(packStoredValue(args[index])) !== sha);
	if (changed)
		return { ok: false, reason: `it changes its argument ${changed.index + 1}, another call's result`, reads };
	const verdict = serializeGraphValue(withoutBuffers(value));
	if (!verdict.ok) return { ok: false, reason: verdict.diagnostics[0]!.message, reads };
	const bytes = packStoredValue(value);
	writeFileSync(join(input.outDir, call.resultFile), bytes);
	const sha = sha256(bytes);
	const firstReads = [...reads];
	const inside = recorder ? insideRuns(call, recorder.sites) : undefined;
	const made = { ok: true as const, isPromise, bytes: bytes.length, sha, reads: firstReads, ...(work === undefined ? {} : { work }), ...(inside ? { inside } : {}) };
	if (!input.repeat) return made;
	const again = await (module[call.exportName] as (...args: unknown[]) => unknown)(...args);
	return { ...made, repeatSha: sha256(packStoredValue(again)) };
}

// Each call site inside the call, run once by it, gives what it returned and the typed arrays it wrote as its result.
function insideRuns(call: SetupRunCall, sites: ReadonlyMap<number, InsideRecord>): InsideRun[] {
	return [...sites].map(([site, record]): InsideRun => {
		const work = record.units ?? 0;
		if (record.hits !== 1) return { site, ok: false, reason: `it runs ${record.hits} times in one call`, work };
		if (record.refused) return { site, ok: false, reason: record.refused, work };
		if (record.returned === undefined && record.writes!.length === 0)
			return { site, ok: false, reason: 'it returns nothing and writes nothing', work };
		const verdict = serializeGraphValue(withoutBuffers(record.returned));
		if (!verdict.ok) return { site, ok: false, reason: verdict.diagnostics[0]!.message, work };
		const bytes = packStoredValue({ returned: record.returned, writes: record.writes });
		writeFileSync(join(input.outDir, `${call.resultFile}.in${site}`), bytes);
		return { site, ok: true, sha: sha256(bytes), bytes: bytes.length, work: record.units!, readsBefore: record.readsBefore! };
	});
}

globalThis.fetch = (async (url: string | URL) => serveAppFile(String(url))) as typeof fetch;
(globalThis as Record<string, unknown>)[READS_SO_FAR] = () => reads.length;
moveClock(input.clockOffsetMs);
const outputs: SetupRunOutput[] = [];
for (const [index, call] of input.calls.entries()) {
	reads = [];
	outputs.push(await run(call, index).catch((error: unknown) => ({ ok: false, reason: String(error), reads })));
}
process.stdout.write(JSON.stringify(outputs));
