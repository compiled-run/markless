#!/usr/bin/env node
// The machine's one phone runner: owns a fixed pool of phones, hands queued chunks to free phones of their platform, and
// restarts a phone that stops answering. Every job's files live under its own folder, so checkouts never share one.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, openSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { APP_SERVER_PORT, ECHO_SERVER_PORT } from '../../proofs/ladder.ts';
import { startBuiltServer, type BuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { startEchoServer } from '../harness/servers/echo-server.ts';
import { PROOF_REPORT_VERSION, proofVerdict, type ProofReport } from '../harness/report.ts';
import { pruneProofCache } from '../harness/cache-prune.ts';
import { androidTools, type AndroidTools } from '../harness/tools.ts';
import { quitDeviceHub, simulatorStale, simulatorUptime } from '../harness/ios/simctl.ts';
import {
	bootPhone,
	heavyCommand,
	phoneAnswers,
	phoneRunning,
	stopPhone,
	withAdmission,
} from './phones.ts';
import { parsePhone, phoneId, type PhoneSpec, type PhoneState, transitionPhone } from './pool.ts';
import { sweepChunkTemps, withChunkTempDir } from './chunk-temp.ts';
import { RemoteAway, remoteBoot, runRemoteChunk } from './remote.ts';
import {
	checkoutFacts,
	jobStarted,
	moveCheckout,
	planRefresh,
	type RefreshEvent,
	type RefreshState,
	runnerCheckout,
	transitionRefresh,
} from './refresh.ts';
import type { BundledRung } from './bundle.ts';
import {
	bundleRung,
	chunkFile,
	chunkLog,
	chunkResultFile,
	type Chunk,
	daemonFile,
	daemonLog,
	type DaemonRecord,
	jobDir,
	jobsDir,
	type JobSpec,
	phonesFile,
	readJson,
	rerunAfterPhoneLoss,
	resultDir,
	reusedFile,
	type ReusedPass,
	type RungResult,
	runningDaemon,
	rungsOn,
	type Summary,
	transitionChunk,
	writeJson,
} from './store.ts';
import { hostFingerprint, recordPass, rungFingerprint } from './reuse.ts';
import { pickChunk, standsBy } from './schedule.ts';
import { spawnRunner } from './spawn-runner.ts';

/** Machine-queue reservations: a chunk with host tests peaked at 0.9 GB (heavy-history, 2026-11-18); a boot holds a phone's memory. */
const CHUNK_GB = 2;
/** 1.2 busy cores for a chunk without host tests, 3.6 with xcodebuild's (cpuS over wall time, 2026-11-18). */
const CHUNK_CORES = 2;
const BOOT_GB = { ios: 3, android: 4 } as const;
const BOOT_ATTEMPTS = 3;
const HEALTH_EVERY_MS = 30_000;
const REFRESH_EVERY_MS = 60_000;
const PRUNE_EVERY_MS = 6 * 3600_000;
const AWAY_RETRY_MS = 60_000;

type Phone = {
	readonly spec: PhoneSpec;
	state: PhoneState;
	checkedAt: number;
};

const log = (line: string) => appendFileSync(daemonLog(), `${new Date().toISOString()} ${line}\n`);
const pool = JSON.parse(process.argv[2] ?? '[]') as PhoneSpec[];
if (pool.length === 0) throw new Error('usage: daemon.ts <pool json>');
for (const spec of pool)
	if (spec.platform === 'android') parsePhone('android', `${spec.avd}@${spec.port}`);
const other = runningDaemon();
if (other) {
	console.error(`a runner already runs (pid ${other.pid}); stop it first`);
	process.exit(1);
}
writeJson(daemonFile(), {
	pid: process.pid,
	startedAt: Date.now(),
	code: import.meta.dirname,
	pool,
} satisfies DaemonRecord);
log(
	`runner ${process.pid} starts with ${pool.map(phoneId).join(', ')}; machine queue: ${heavyCommand() ?? 'none'}`,
);

// A chunk with a rung that fetches holds the test's echo server, open only while such a chunk runs, so a web test or the
// harness can take the port between jobs; a server already there answers alike.
let echo:
	| {
			users: number;
			server: Promise<{ close: () => Promise<void> } | undefined>;
	  }
	| undefined;
const holdEcho = () => {
	echo ??= {
		users: 0,
		server: startEchoServer().then(
			(server) => (log(`echo server on 127.0.0.1:${ECHO_SERVER_PORT}`), server),
			(error: unknown) => {
				log(
					`echo server not started: ${error instanceof Error ? error.message : String(error)}`,
				);
				return undefined;
			},
		),
	};
	echo.users++;
	return echo.server;
};
const releaseEcho = async () => {
	if (!echo || --echo.users > 0) return;
	const { server } = echo;
	echo = undefined;
	await (await server)?.close();
};
// A chunk with an app rung (alone in its chunk) holds that app's own web server on APP_SERVER_PORT, shared by the same rung's
// chunks on other phones; another app waits for the port.
let app:
	| {
			key: string;
			users: number;
			server: Promise<BuiltServer | undefined>;
			released: Promise<void>;
			release: () => void;
	  }
	| undefined;
const holdApp = async (job: string, rung: string) => {
	const key = `${job}/${rung}`;
	while (app && app.key !== key) await app.released;
	if (!app) {
		let release = () => {};
		const released = new Promise<void>((resolve) => (release = resolve));
		app = {
			key,
			users: 0,
			released,
			release,
			server: startBuiltServer(join(bundleRung(job, rung), 'server', 'server', 'index.mjs'), {
				port: APP_SERVER_PORT,
				env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
			}).then(
				(server) => (log(`${rung}'s web server on ${server.origin}`), server),
				(error: unknown) => {
					log(
						`${rung}'s web server not started: ${error instanceof Error ? error.message : String(error)}`,
					);
					return undefined;
				},
			),
		};
	}
	app.users++;
	return app.server;
};
const releaseApp = async () => {
	if (!app || --app.users > 0) return;
	const held = app;
	app = undefined;
	await (await held.server)?.close();
	held.release();
};
const servedApp = (job: string, chunk: Chunk) =>
	chunk.rungs.find(
		(rung) => readJson<BundledRung>(join(bundleRung(job, rung), 'rung.json'))?.server === 'app',
	);
const fetches = (job: string, chunk: Chunk) =>
	chunk.rungs.some(
		(rung) =>
			readJson<BundledRung>(join(bundleRung(job, rung), 'rung.json'))?.server === 'echo',
	);

const tools: AndroidTools | undefined = pool.some((spec) => spec.platform === 'android')
	? await androidTools()
	: undefined;
const phones: Phone[] = pool.map((spec) => ({
	spec,
	state: { state: 'booting', since: Date.now() },
	checkedAt: 0,
}));
const children = new Set<ReturnType<typeof spawn>>();
let stopping = false;

const publish = () =>
	writeJson(
		phonesFile(),
		phones.map((phone) => ({ id: phoneId(phone.spec), ...phone.state })),
	);
const move = (phone: Phone, event: Parameters<typeof transitionPhone>[1]) => {
	phone.state = transitionPhone(phone.state, event);
	publish();
};

async function boot(phone: Phone, restart: boolean): Promise<void> {
	const id = phoneId(phone.spec);
	const { spec } = phone;
	for (let attempt = 1; attempt <= BOOT_ATTEMPTS; attempt++) {
		try {
			const fresh = restart || attempt > 1;
			// A phone that already runs costs the machine nothing new, so only a real boot waits for the machine queue.
			const address =
				spec.platform === 'android' && spec.remote !== undefined
					? {
							device: await remoteBoot({ ...spec, remote: spec.remote }, fresh),
						}
					: !fresh && (await phoneRunning(phone.spec, tools))
						? await bootPhone(phone.spec, tools)
						: await withAdmission(
								BOOT_GB[phone.spec.platform],
								`boot ${id}`,
								async () => {
									if (fresh) await stopPhone(phone.spec, tools);
									return bootPhone(phone.spec, tools);
								},
							);
			phone.checkedAt = Date.now();
			move(phone, { type: 'booted', device: address.device });
			log(`${id} ready (${address.device})`);
			return;
		} catch (error) {
			if (error instanceof RemoteAway) {
				phone.checkedAt = Date.now();
				if (phone.state.state !== 'away') log(`${id} is away: ${error.message}`);
				move(phone, { type: 'away', reason: error.message });
				return;
			}
			log(
				`${id} boot ${attempt} of ${BOOT_ATTEMPTS} failed: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}
	move(phone, {
		type: 'give-up',
		reason: `${BOOT_ATTEMPTS} boots failed; see ${daemonLog()}`,
	});
}

async function restart(phone: Phone, reason: string): Promise<void> {
	log(`${phoneId(phone.spec)} stopped answering (${reason}); restarting it`);
	move(phone, { type: 'lost', reason });
	await boot(phone, true);
}

const jobIds = () =>
	existsSync(jobsDir())
		? readdirSync(jobsDir())
				.filter(
					(id) =>
						existsSync(join(jobDir(id), 'job.json')) &&
						!existsSync(join(resultDir(jobDir(id)), 'summary.json')),
				)
				.sort()
		: [];
const chunkNames = (job: string) =>
	existsSync(join(job, 'chunks'))
		? readdirSync(join(job, 'chunks'))
				.filter((file) => file.endsWith('.json') && !file.endsWith('.result.json'))
				.map((file) => file.slice(0, -'.json'.length))
				.sort()
		: [];

const chunksOf = (job: string) =>
	chunkNames(job).map((name) => ({
		name,
		chunk: readJson<Chunk>(chunkFile(job, name))!,
	}));

/** The next chunk for a free phone of this platform; while the runner waits to restart on origin/main, no new job starts. */
function nextChunk(
	platform: PhoneSpec['platform'],
): { job: string; name: string; chunk: Chunk } | undefined {
	const holding = refresh.state === 'pending' || refresh.state === 'moving';
	const jobs = jobIds().map((id) => ({
		id: jobDir(id),
		chunks: chunksOf(jobDir(id)),
	}));
	return pickChunk(jobs, platform, !holding);
}

let refresh: RefreshState = { state: 'idle', checkedAt: 0, kept: null };
const moveRefresh = (event: RefreshEvent) => {
	refresh = transitionRefresh(refresh, event);
};
const refreshNow = (): RefreshState => refresh;
const short = (commit: string) => commit.slice(0, 9);

async function checkUpstream(): Promise<void> {
	const kept = refresh.state === 'idle' ? refresh.kept : null;
	moveRefresh({ type: 'check' });
	try {
		const plan = planRefresh(await checkoutFacts(runnerCheckout));
		moveRefresh({ type: 'checked', plan });
		if (plan.kind === 'refresh')
			log(
				`origin/main is at ${short(plan.to)}, the runner's code at ${short(plan.from)}: no new job starts until the runner restarts on it`,
			);
		else if (plan.kind === 'kept' && plan.reason !== kept)
			log(`the runner's checkout stays where it is: ${plan.reason}`);
	} catch (error) {
		moveRefresh({ type: 'check-failed' });
		log(
			`could not check origin/main: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

/** Between jobs only: moves the checkout to origin/main, installs, and hands the phones to a runner started from it. */
async function restartOnUpstream(): Promise<void> {
	if (refresh.state !== 'pending') return;
	const { plan } = refresh;
	moveRefresh({ type: 'move' });
	log(
		`moving the runner's checkout from ${short(plan.from)} to ${short(plan.to)} and installing`,
	);
	try {
		await moveCheckout(runnerCheckout, plan);
	} catch (error) {
		moveRefresh({ type: 'move-failed' });
		log(
			`the runner stays on ${short(plan.from)}: ${error instanceof Error ? error.message : String(error)}`,
		);
		return;
	}
	stopping = true;
	const record = readJson<DaemonRecord>(daemonFile());
	if (record?.pid === process.pid) writeJson(daemonFile(), { ...record, pid: -1 });
	const next = spawnRunner(pool);
	log(`runner ${process.pid} hands its phones to runner ${next} on ${short(plan.to)}`);
	process.exit(0);
}

async function run(phone: Phone, job: string, name: string, queued: Chunk): Promise<void> {
	if (phone.state.state !== 'ready') return;
	const { device, driverInstalled } = phone.state;
	const id = phoneId(phone.spec);
	writeJson(
		chunkFile(job, name),
		transitionChunk(queued, { type: 'claim', phone: id, at: Date.now() }),
	);
	move(phone, { type: 'take', chunk: `${job}/${name}` });
	const { spec } = phone;
	const remote =
		spec.platform === 'android' && spec.remote !== undefined
			? { ...spec, remote: spec.remote }
			: undefined;
	// A remote phone's machine serves a fetching rung's servers itself.
	const echoed = !remote && fetches(job, queued);
	if (echoed) await holdEcho();
	const served = remote ? undefined : servedApp(job, queued);
	if (served) await holdApp(job, served);
	try {
		log(`${id} runs ${job} ${name} (${queued.rungs.length} rungs)`);
		mkdirSync(join(job, 'logs'), { recursive: true });
		const out = openSync(chunkLog(job, name), 'a');
		if (remote) {
			try {
				await runRemoteChunk(
					remote,
					job,
					name,
					JSON.stringify(queued),
					driverInstalled ? 'keep-driver' : 'reinstall-driver',
					out,
				);
			} catch (error) {
				if (!(error instanceof RemoteAway)) throw error;
				writeJson(
					chunkFile(job, name),
					transitionChunk(readJson<Chunk>(chunkFile(job, name))!, {
						type: 'abandon',
					}),
				);
				log(`${id} gave ${job} ${name} back to the queue: ${error.message}`);
				phone.checkedAt = Date.now();
				move(phone, { type: 'away', reason: error.message });
				return;
			}
		} else {
			const command = [
				process.execPath,
				join(import.meta.dirname, 'run-chunk.ts'),
				job,
				name,
				device,
				driverInstalled ? 'keep-driver' : 'reinstall-driver',
			];
			const heavy = heavyCommand();
			await withChunkTempDir(
				{
					...process.env,
					// Never give up: a chunk that the queue refuses to admit would end without a result.
					HEAVY_GB: String(CHUNK_GB),
					HEAVY_CORES: String(CHUNK_CORES),
					HEAVY_MAX_WAIT: '0',
				},
				async (env, startedGroup) => {
					// Its own process group, so the folder outlives every process the chunk started (Maestro's xcodebuild outlives Maestro).
					const child = spawn(heavy ?? command[0]!, heavy ? command : command.slice(1), {
						env,
						stdio: ['ignore', out, out],
						detached: true,
					});
					children.add(child);
					if (child.pid !== undefined) startedGroup(child.pid);
					await new Promise<void>((resolve) => child.on('exit', () => resolve()));
					children.delete(child);
				},
				(line) => log(`${id} ${job} ${name}: ${line}`),
			);
		}
		if (stopping) return;
		const running = readJson<Chunk>(chunkFile(job, name))!;
		const written = readJson<RungResult[]>(chunkResultFile(job, name)) ?? [];
		const results = running.rungs.map(
			(rung) =>
				written.find((result) => result.name === rung) ?? {
					name: rung,
					failure: {
						step: -1,
						action: 'runner',
						role: 'unknown' as const,
						message: `the chunk ended without a result; see ${chunkLog(job, name)}`,
					},
					installSeconds: 0,
					flowSeconds: 0,
				},
		);
		const answers = await phoneAnswers(phone.spec, { device }, tools);
		const done = transitionChunk(running, {
			type: 'finish',
			results,
			phoneLost: !answers,
			at: Date.now(),
		});
		writeJson(chunkFile(job, name), done);
		rememberPasses(job, done);
		const again = rerunAfterPhoneLoss(done);
		if (again.length > 0)
			writeJson(chunkFile(job, `${name}-rerun`), {
				state: 'queued',
				platform: done.platform,
				rungs: again,
				attempt: 1,
			} satisfies Chunk);
		log(
			`${id} finished ${job} ${name}: ${results.filter((r) => !r.failure).length} of ${results.length} passed${answers ? '' : '; the phone stopped answering'}${again.length > 0 ? `; ${again.length} rung(s) that did not reach the phone run again` : ''}`,
		);
		if (answers) move(phone, { type: 'release' });
		else await restart(phone, `during ${name}`);
	} catch (error) {
		const message = `the runner failed this chunk: ${error instanceof Error ? error.message : String(error)}`;
		log(`${id}: ${message}`);
		const current = readJson<Chunk>(chunkFile(job, name))!;
		// A rung the chunk already ran keeps its own result; only the others failed with the runner.
		const written = readJson<RungResult[]>(chunkResultFile(job, name)) ?? [];
		if (current.state === 'running')
			writeJson(
				chunkFile(job, name),
				transitionChunk(current, {
					type: 'finish',
					results: current.rungs.map(
						(rung) =>
							written.find((result) => result.name === rung) ?? {
								name: rung,
								failure: { step: -1, action: 'runner', role: 'unknown' as const, message },
								installSeconds: 0,
								flowSeconds: 0,
							},
					),
					phoneLost: false,
					at: Date.now(),
				}),
			);
		// Read again: the awaits above may have moved the phone.
		if ((phone.state as PhoneState).state === 'busy') move(phone, { type: 'release' });
	} finally {
		if (echoed) await releaseEcho();
		if (served) await releaseApp();
	}
	finishJobs();
}

/** Files each passing rung of a finished chunk under its inputs' hash, so a later job with the same bytes reuses it. */
function rememberPasses(job: string, chunk: Chunk): void {
	if (chunk.state !== 'done') return;
	try {
		const spec = readJson<JobSpec>(join(job, 'job.json'))!;
		const host = hostFingerprint(job, spec, chunk.platform);
		for (const result of chunk.results)
			if (!result.failure && !result.reusedFrom)
				recordPass(
					chunk.platform,
					rungFingerprint(job, result.name, chunk.platform, host),
					{
						job: spec.id,
						rung: result.name,
						at: Date.now(),
					},
				);
	} catch (error) {
		log(
			`passes of ${job} not remembered: ${error instanceof Error ? error.message : String(error)}`,
		);
	}
}

/** Writes a job's reports, in the order it named its rungs, once no chunk of it is queued or running. */
function finishJobs(): void {
	for (const id of jobIds()) {
		const job = jobDir(id);
		const spec = readJson<JobSpec>(join(job, 'job.json'))!;
		const chunks = chunkNames(job).map((name) => readJson<Chunk>(chunkFile(job, name))!);
		const reused = readJson<ReusedPass[]>(reusedFile(job)) ?? [];
		if (chunks.length + reused.length === 0 || chunks.some((chunk) => chunk.state !== 'done'))
			continue;
		const rerun = new Set<string>();
		const reports: ProofReport[] = spec.platforms.map((platform) => {
			const latest = new Map<string, RungResult>(
				reused
					.filter((pass) => pass.platform === platform)
					.map((pass) => [pass.result.name, pass.result]),
			);
			for (const chunk of chunks
				.filter((c) => c.platform === platform)
				.sort((a, b) => a.attempt - b.attempt)) {
				if (chunk.state !== 'done') continue;
				for (const result of chunk.results) {
					if (chunk.attempt > 0) rerun.add(`${result.name} on ${platform}`);
					latest.set(result.name, result);
				}
			}
			return {
				version: PROOF_REPORT_VERSION,
				platform,
				rungs: rungsOn(spec, platform).map((name) => latest.get(name)!),
			};
		});
		for (const report of reports)
			writeJson(join(resultDir(job), `${report.platform}.json`), report);
		const verdict = proofVerdict(reports);
		const own = reports.every((report) => report.rungs.every((rung) => !rung.failure));
		// Only a job that ran every rung on both platforms is a proof; any other passes on its own reports.
		const proof = spec.platforms.length === 2 && !spec.onlyOn;
		const summary: Summary = {
			passed: proof ? verdict.passed : own,
			problems: proof
				? verdict.problems
				: reports.flatMap((r) =>
						r.rungs
							.filter((g) => g.failure)
							.map((g) => `${g.name} failed on ${r.platform}`),
					),
			seconds: (Date.now() - spec.createdAt) / 1000,
			rerun: [...rerun],
			reused: reused.map(
				(pass) =>
					`${pass.result.name} on ${pass.platform}: reused pass from job ${pass.result.reusedFrom}`,
			),
		};
		writeJson(join(resultDir(job), 'summary.json'), summary);
		log(`job ${id} ${summary.passed ? 'passed' : 'failed'} in ${summary.seconds.toFixed(0)} s`);
	}
}

/** Takes the next chunk only once the phone answers: a job never starts on a phone that died while idle. */
async function takeNext(phone: Phone): Promise<void> {
	if (phone.state.state !== 'ready') return;
	if (!(await phoneAnswers(phone.spec, { device: phone.state.device }, tools))) {
		await restart(phone, 'not up when a chunk was waiting');
		return;
	}
	phone.checkedAt = Date.now();
	// Between chunks, a simulator booted longer than a day restarts first: one up for days slows every tap.
	if (phone.spec.platform === 'ios') {
		const quit = await quitDeviceHub().catch((error: Error) => {
			log(error.message);
			return [];
		});
		if (quit.length > 0) {
			log(
				`quit Xcode's DeviceHub (pid ${quit.join(', ')}), which attaches a hardware keyboard to booted simulators; restarting ${phoneId(phone.spec)} without it`,
			);
			move(phone, { type: 'lost', reason: "Xcode's DeviceHub was running" });
			await boot(phone, true);
			return;
		}
		const up = await simulatorUptime(phone.state.device);
		if (simulatorStale(up)) {
			log(
				`${phoneId(phone.spec)} has been booted ${(up! / 3600).toFixed(1)} h, longer than a day; restarting it between chunks`,
			);
			move(phone, { type: 'lost', reason: 'booted longer than a day' });
			await boot(phone, true);
			return;
		}
	}
	if (standsBy(phone.spec, phones)) return;
	// Read again after the check: another phone of this platform may have taken the chunk meanwhile.
	const next = nextChunk(phone.spec.platform);
	if (next) await run(phone, next.job, next.name, next.chunk);
}

async function health(phone: Phone): Promise<void> {
	if (phone.state.state === 'away') {
		if (Date.now() - phone.checkedAt >= AWAY_RETRY_MS) await boot(phone, false);
		return;
	}
	if (phone.state.state !== 'ready' || Date.now() - phone.checkedAt < HEALTH_EVERY_MS) return;
	phone.checkedAt = Date.now();
	if (!(await phoneAnswers(phone.spec, { device: phone.state.device }, tools)))
		await restart(phone, 'health check');
}

sweepChunkTemps(log);
// A chunk left running by a runner that stopped has no owner now.
for (const id of jobIds()) {
	const job = jobDir(id);
	for (const name of chunkNames(job)) {
		const chunk = readJson<Chunk>(chunkFile(job, name))!;
		if (chunk.state === 'running')
			writeJson(chunkFile(job, name), transitionChunk(chunk, { type: 'abandon' }));
	}
}

const shutdown = () => {
	stopping = true;
	for (const child of children) child.kill('SIGTERM');
	for (const id of jobIds()) {
		const job = jobDir(id);
		for (const name of chunkNames(job)) {
			const chunk = readJson<Chunk>(chunkFile(job, name))!;
			if (chunk.state === 'running')
				writeJson(chunkFile(job, name), transitionChunk(chunk, { type: 'abandon' }));
		}
	}
	const record = readJson<DaemonRecord>(daemonFile());
	if (record?.pid === process.pid) writeJson(daemonFile(), { ...record, pid: -1 });
	log(`runner ${process.pid} stops`);
	process.exit(0);
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

publish();
const busy = new Set<Phone>();
// Each phone takes chunks as soon as it is up: one phone waiting for the machine queue never holds back another.
for (const phone of phones) {
	busy.add(phone);
	void boot(phone, false).finally(() => busy.delete(phone));
}
let prunedAt = 0;
const pruneWhenIdle = () => {
	if (Date.now() - prunedAt < PRUNE_EVERY_MS) return;
	if (busy.size > 0 || jobIds().some((id) => jobStarted(chunksOf(jobDir(id)).map(({ chunk }) => chunk)))) return;
	prunedAt = Date.now();
	try {
		const { removed, bytes } = pruneProofCache();
		if (removed > 0) log(`pruned ${removed} unused cache entries (${(bytes / 2 ** 30).toFixed(1)} GB)`);
	} catch (error) {
		log(`cache prune failed: ${error instanceof Error ? error.message : String(error)}`);
	}
};
for (;;) {
	pruneWhenIdle();
	// Before the phones take work (each stays in `busy` until its pass settles); read through a call, async moves change it.
	const upstream = refreshNow();
	if (upstream.state === 'idle') {
		if (Date.now() - upstream.checkedAt >= REFRESH_EVERY_MS) void checkUpstream();
	} else if (
		upstream.state === 'pending' &&
		busy.size === 0 &&
		!jobIds().some((id) => jobStarted(chunksOf(jobDir(id)).map(({ chunk }) => chunk)))
	)
		await restartOnUpstream();
	for (const phone of phones) {
		if (busy.has(phone)) continue;
		const work =
			phone.state.state === 'ready' &&
			!standsBy(phone.spec, phones) &&
			nextChunk(phone.spec.platform)
				? takeNext(phone)
				: health(phone);
		busy.add(phone);
		void work
			.catch((error: unknown) =>
				log(
					`${phoneId(phone.spec)}: ${error instanceof Error ? error.stack : String(error)}`,
				),
			)
			.finally(() => busy.delete(phone));
	}
	finishJobs();
	await new Promise((resolve) => setTimeout(resolve, 2000));
}
