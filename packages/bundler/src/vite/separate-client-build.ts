// Rolldown keeps a build's native memory until its process exits, so the client graph is built in a child process
// and the server environments start in this one without it.
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import type { InlineConfig, ResolvedConfig, ViteBuilder } from 'vite';
import { buildWorkerJobsInFlight } from '../build-workers.ts';
import type { ClientBuildHandoff } from '../types.ts';

export const SEPARATE_CLIENT_BUILD_ENV = 'MARKLESS_CLIENT_BUILD_PROCESS';
export const MARKLESS_VITE_PLUGIN_NAME = 'vite-plugin-markless';

export type ClientBuildRequest = {
	readonly vite: string;
	/** The inline config as JSON, regular expressions tagged so the child can rebuild them. */
	readonly inlineConfig: string;
	readonly configFingerprint: string;
	readonly handoffFile: string;
};

const REGEXP_TAG = '__marklessRegExp';

// The child exits with this when the config it resolved differs from this process's, and the client builds here.
export const CLIENT_CONFIG_MISMATCH_EXIT = 86;

/** The child's request when the client build can run in its own process, else `undefined`. */
export function clientBuildRequest(
	builder: ViteBuilder,
	clientEnvironment: string,
): Omit<ClientBuildRequest, 'handoffFile'> | undefined {
	if (process.env[SEPARATE_CLIENT_BUILD_ENV] === '0' || childExecArgv() === undefined)
		return undefined;
	const environments = Object.keys(builder.environments);
	if (!environments.includes(clientEnvironment) || environments.length < 2) return undefined;
	if (builder.environments[clientEnvironment]?.isBuilt) return undefined;
	const { config } = builder;
	// Plugins passed in code cannot cross a process boundary; only a config file's plugins can be loaded again.
	if (typeof config?.configFile !== 'string') return undefined;
	// A watching build keeps rebuilding the client, so its graph has to stay in this process.
	if (config.build?.watch || Object.values(config.environments ?? {}).some((e) => e.build?.watch))
		return undefined;
	const inline = config.inlineConfig ?? {};
	if ('plugins' in inline) return undefined;
	const vite = viteEntry(config.root);
	const inlineConfig = inlineConfigText(inline);
	return vite && inlineConfig !== undefined
		? { vite, inlineConfig, configFingerprint: configFingerprint(config) }
		: undefined;
}

export function parseInlineConfig(text: string): InlineConfig {
	return JSON.parse(text, (_key, value: unknown) =>
		value && typeof value === 'object' && REGEXP_TAG in value
			? new RegExp(...(value as Record<string, [string, string]>)[REGEXP_TAG]!)
			: value,
	) as InlineConfig;
}

// Functions and class instances cannot be sent to another process, so such a config builds in this one.
function inlineConfigText(inline: InlineConfig): string | undefined {
	let sendable = true;
	const text = JSON.stringify(inline, (_key, value: unknown) => {
		if (value instanceof RegExp) return { [REGEXP_TAG]: [value.source, value.flags] };
		if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint')
			sendable = false;
		else if (value && typeof value === 'object' && !Array.isArray(value)) {
			const prototype = Object.getPrototypeOf(value);
			if (prototype !== Object.prototype && prototype !== null) sendable = false;
		}
		return value;
	});
	return sendable ? text : undefined;
}

// Per process, or holding what the child loads again for itself.
const UNCOMPARED_CONFIG_KEYS = new Set([
	'inlineConfig',
	'plugins',
	'logger',
	'webSocketToken',
	'additionalAllowedHosts',
]);

/** The resolved config as text, functions by presence only; equal text means the child resolved the same build. */
export function configFingerprint(config: ResolvedConfig): string {
	const seen = new WeakSet<object>();
	return JSON.stringify(
		{
			...Object.fromEntries(
				Object.entries(config).filter(([key]) => !UNCOMPARED_CONFIG_KEYS.has(key)),
			),
			plugins: config.plugins.map((plugin) => plugin.name),
		},
		(_key, value: unknown) => {
			if (typeof value === 'function') return 'function';
			if (typeof value === 'bigint' || typeof value === 'symbol') return String(value);
			if (value instanceof RegExp) return String(value);
			if (value && typeof value === 'object') {
				if (seen.has(value)) return 'seen';
				seen.add(value);
			}
			return value;
		},
	);
}

/** The settings two fingerprints differ in, by name only: a value can be a secret. A plugin goes by its name. */
export function configDifferences(one: string, other: string): string[] {
	const names: string[] = [];
	const compare = (a: unknown, b: unknown, path: string) => {
		if (a === b) return;
		if (!a || !b || typeof a !== 'object' || typeof b !== 'object') {
			names.push(path);
			return;
		}
		const [left, right] = [a, b] as [Record<string, unknown>, Record<string, unknown>];
		const before = names.length;
		for (const key of new Set([...Object.keys(left), ...Object.keys(right)]))
			compare(left[key], right[key], path ? `${path}.${settingName(left[key], key)}` : key);
		if (names.length === before && Object.keys(left).join() !== Object.keys(right).join())
			names.push(`the order of ${path || 'the settings'}`);
	};
	compare(JSON.parse(one), JSON.parse(other), '');
	return names;
}

export function clientConfigDiffersMessage(differs: readonly string[]): string {
	const shown = differs.slice(0, 5).join(', ');
	const more = differs.length > 5 ? ` and ${differs.length - 5} more` : '';
	return `markless: the client builds in this process, because a child process resolved this config differently: ${shown}${more}.`;
}

function settingName(value: unknown, key: string): string {
	const name = (value as { name?: unknown } | null | undefined)?.name;
	return /^\d+$/.test(key) && typeof name === 'string' ? name : key;
}

// Flags that run code of their own or hold a port would make the child something other than the client build.
function childExecArgv(): string[] | undefined {
	const args: string[] = [];
	const argv = process.execArgv;
	for (let index = 0; index < argv.length; index++) {
		const arg = argv[index]!;
		if (/^(-e|-p|--eval|--print)(=|$)/.test(arg)) return undefined;
		if (/^--(inspect|debug|watch|test)/.test(arg)) continue;
		args.push(arg);
	}
	return args;
}

/** The client build's handoff, or the settings the child resolved differently, in which case it built nothing. */
export async function buildClientInChildProcess(
	request: Omit<ClientBuildRequest, 'handoffFile'>,
): Promise<ClientBuildHandoff | { readonly differs: readonly string[] }> {
	const directory = mkdtempSync(join(tmpdir(), 'markless-client-build-'));
	try {
		const handoffFile = join(directory, 'handoff.json');
		const requestFile = join(directory, 'request.json');
		writeFileSync(requestFile, JSON.stringify({ ...request, handoffFile }));
		const child = spawn(
			process.execPath,
			[...(childExecArgv() ?? []), clientBuildProcessFile(), requestFile],
			{ stdio: ['inherit', 'inherit', 'inherit', 'pipe'], env: process.env },
		);
		const exit = await waitForClientBuildProcess(child);
		if (exit === `exit code ${CLIENT_CONFIG_MISMATCH_EXIT}`)
			return { differs: JSON.parse(readFileSync(handoffFile, 'utf8')) as string[] };
		const reason = exit && failureReason(handoffFile);
		if (reason) {
			throw withoutStack(`MARKLESS_CLIENT_BUILD_FAILED: the client build failed.\n\n${reason}`);
		}
		if (exit)
			throw new Error(
				`MARKLESS_CLIENT_BUILD_FAILED: the client build failed in its own process (${exit}); its error is printed above. Set ${SEPARATE_CLIENT_BUILD_ENV}=0 to build every environment in one process.`,
			);
		return JSON.parse(readFileSync(handoffFile, 'utf8')) as ClientBuildHandoff;
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

/** A failed build's errors as one error that lists each once; the bundler's own lists a file once for every way it is read. */
export function readableBuildFailure(error: unknown): unknown {
	const { errors } = (error ?? {}) as { errors?: unknown };
	return Array.isArray(errors) && errors.length > 0 ? new BuildFailure(clientBuildFailureReason(error), errors) : error;
}

class BuildFailure extends Error {
	readonly #errors: ReadonlyArray<unknown>;
	constructor(reason: string, errors: ReadonlyArray<unknown>) {
		super(`The build failed.\n\n${reason}`);
		this.stack = this.message;
		this.#errors = errors;
	}
	// On the class: a printed error lists its own `errors` a second time.
	get errors(): ReadonlyArray<unknown> {
		return this.#errors;
	}
}

// Our own stack would stand between the author and the last thing printed, the error itself.
function withoutStack(message: string): Error {
	const failure = new Error(message);
	failure.stack = message;
	return failure;
}

/** What stopped the build, in full, as this is all that is printed of it: each error once. */
export function clientBuildFailureReason(error: unknown): string {
	const { errors } = (error ?? {}) as { errors?: unknown };
	const reasons = new Map<string, string>();
	for (const each of Array.isArray(errors) && errors.length > 0 ? errors : [error]) {
		const text = failureText(each);
		if (!reasons.has(text)) reasons.set(text, text + stackBelow(each));
	}
	return [...reasons.values()].join('\n\n');
}

// Our own errors say what to change; one a plugin or a config threw is found by its stack.
function stackBelow(error: unknown): string {
	const { message, stack } = (error ?? {}) as { message?: unknown; stack?: unknown };
	if (typeof stack !== 'string' || (typeof message === 'string' && message.startsWith('MARKLESS_'))) return '';
	const frames = stack.split('\n').filter((line) => line.startsWith('    at '));
	return frames.length > 0 ? `\n${frames.join('\n')}` : '';
}

function failureText(error: unknown): string {
	const { message, id, loc, frame } = (error ?? {}) as {
		message?: unknown;
		id?: unknown;
		loc?: { line?: unknown; column?: unknown };
		frame?: unknown;
	};
	const said = typeof message === 'string' && message ? message : String(error);
	const text = typeof frame === 'string' && frame.trim() && !said.includes(frame) ? `${said}\n${frame.trimEnd()}` : said;
	const file = typeof id === 'string' ? id.replace(/[?#].*$/s, '') : '';
	if (!file || text.includes(file)) return text;
	const place =
		typeof loc?.line === 'number' ? `:${loc.line}:${typeof loc.column === 'number' ? loc.column : 0}` : '';
	return `${file}${place}: ${text}`;
}

// A child that crashed or was killed left no reason.
function failureReason(handoffFile: string): string | undefined {
	try {
		const handoff: unknown = JSON.parse(readFileSync(handoffFile, 'utf8'));
		return typeof handoff === 'string' ? handoff : undefined;
	} catch {
		return undefined;
	}
}

type ClientBuildProgress = {
	/** Processor time of the whole process so far, its threads included. */
	readonly cpuMicros: number;
	/** Whether the event loop turned since the last report. */
	readonly loopTurned: boolean;
	/** Worker jobs, requests, sockets and processes the event loop waited on when it last turned. */
	readonly waitingOn: number;
	readonly intervalMs: number;
};

const PROGRESS_FD = 3;
const PROGRESS_INTERVAL_MS = 5_000;
// Twelve reports, about a minute.
const STALLED_REPORTS = 12;
// A report itself costs microseconds; a build doing anything spends far more than this share of one core.
const IDLE_CPU_SHARE = 0.01;
// Held open without anything to wait for: timers, stdio, and file watchers a plugin left running.
const IDLE_RESOURCES = new Set([
	'Timeout',
	'Immediate',
	'TTYWrap',
	'PipeWrap',
	'SignalWrap',
	'FSEventWrap',
	'StatWatcher',
]);

// A thread of its own, so a step that holds the event loop for minutes cannot hold back a report.
const REPORT_THREAD = `
const { writeSync } = require('node:fs');
const { workerData: { loop, fd, intervalMs } } = require('node:worker_threads');
let turns = 0;
setInterval(() => {
	const { user, system } = process.cpuUsage();
	const now = Atomics.load(loop, 0);
	const report = { cpuMicros: user + system, loopTurned: now !== turns, waitingOn: Atomics.load(loop, 1), intervalMs };
	turns = now;
	try { writeSync(fd, JSON.stringify(report) + '\\n'); } catch {}
}, intervalMs);
`;

/** In the child: reports the processor time it has used and what it waits on, without holding the process open. */
export function reportClientBuildProgress(intervalMs = PROGRESS_INTERVAL_MS): void {
	const loop = new Int32Array(new SharedArrayBuffer(8));
	setInterval(() => {
		const pendingIo = process
			.getActiveResourcesInfo()
			.filter((type) => !IDLE_RESOURCES.has(type));
		Atomics.store(loop, 1, buildWorkerJobsInFlight() + pendingIo.length);
		Atomics.add(loop, 0, 1);
	}, intervalMs / 2).unref();
	new Worker(REPORT_THREAD, {
		eval: true,
		execArgv: [],
		// Piped to this process's own streams, it would add listeners to them, which the config fingerprint reads.
		stdout: true,
		stderr: true,
		workerData: { loop, fd: PROGRESS_FD, intervalMs },
	})
		.on('error', () => {})
		.unref();
}

// A parent that ends while its child builds takes the child with it, since a child whose event loop is blocked never sees the signal.
const PARENT_ENDING_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const;

/**
 * The child's exit, `null` when it succeeded. A child that works is never stopped, however long one step holds its
 * event loop. One that spends no processor time for `stalledReports` reports in a row, while its event loop is blocked
 * or waits on no worker job and no I/O, is killed and the build fails. If this process exits or is signalled first, the
 * child is killed with it.
 */
export function waitForClientBuildProcess(
	child: ChildProcess,
	stalledReports = STALLED_REPORTS,
): Promise<string | null> {
	return new Promise((resolve, reject) => {
		let previousCpu: number | undefined;
		let idleReports = 0;
		let blockedReports = 0;
		let settled = false;
		const killChild = () => {
			child.kill('SIGKILL');
		};
		const onParentSignal = (signal: NodeJS.Signals) => {
			settle(() => {});
			killChild();
			// Delivered again as if this listener had never been added, so the process ends the way it would have.
			process.kill(process.pid, signal);
		};
		// The exit that follows a kill finds the watch already settled.
		function settle(outcome: () => void) {
			if (settled) return;
			settled = true;
			process.off('exit', killChild);
			for (const signal of PARENT_ENDING_SIGNALS) process.off(signal, onParentSignal);
			outcome();
		}
		process.on('exit', killChild);
		for (const signal of PARENT_ENDING_SIGNALS) process.on(signal, onParentSignal);
		const onReport = ({
			cpuMicros,
			loopTurned,
			waitingOn,
			intervalMs,
		}: ClientBuildProgress) => {
			if (settled) return;
			const used = previousCpu === undefined ? Infinity : cpuMicros - previousCpu;
			previousCpu = cpuMicros;
			if (used >= intervalMs * 1000 * IDLE_CPU_SHARE || (loopTurned && waitingOn > 0)) {
				idleReports = 0;
				blockedReports = 0;
				return;
			}
			blockedReports = loopTurned ? 0 : blockedReports + 1;
			if (++idleReports < stalledReports) return;
			killChild();
			const seconds = (reports: number) => Math.round((reports * intervalMs) / 1000);
			const idleSeconds = seconds(idleReports);
			const workedSeconds = Math.round(cpuMicros / 1e6);
			const seen =
				// One report without a turn can be a late timer.
				blockedReports > 1
					? `one step held its event loop for the last ${seconds(blockedReports)} s without working, such as a wait on a lock or on another program`
					: 'its event loop ran, with no compile or chunk job on a build worker and no request, socket or process to wait on';
			settle(() =>
				reject(
					new Error(
						`MARKLESS_CLIENT_BUILD_STALLED: the client build process stopped making progress. For ${idleSeconds} s it used no processor time, after ${workedSeconds} s of work, and ${seen}. It was stopped; its output so far is printed above. If a plugin does wait that long, set ${SEPARATE_CLIENT_BUILD_ENV}=0 to build without this check.`,
					),
				),
			);
		};
		let unread = '';
		(child.stdio[PROGRESS_FD] as Readable | null)?.on('data', (chunk: Buffer) => {
			const lines = (unread + chunk.toString()).split('\n');
			unread = lines.pop()!;
			for (const line of lines) onReport(JSON.parse(line) as ClientBuildProgress);
		});
		child.once('error', (error) => settle(() => reject(error)));
		child.once('exit', (code, signal) =>
			settle(() =>
				resolve(code === 0 ? null : signal ? `signal ${signal}` : `exit code ${code}`),
			),
		);
	});
}

function clientBuildProcessFile(): string {
	return fileURLToPath(
		new URL(
			import.meta.url.endsWith('.ts')
				? './client-build-process.ts'
				: './client-build-process.js',
			import.meta.url,
		),
	);
}

// The Vite the app resolves, which its build command runs; else the one this plugin was installed with.
function viteEntry(root: string): string | undefined {
	try {
		return pathToFileURL(createRequire(join(root, 'package.json')).resolve('vite')).href;
	} catch {
		try {
			return import.meta.resolve('vite');
		} catch {
			return undefined;
		}
	}
}
