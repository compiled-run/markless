import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FixtureBuild, FixtureBuildReport } from './fixture-build-types.ts';

/** Names the variable holding the URL of the run's build pool. */
export const BUILD_POOL_ENV = 'MARKLESS_FIXTURE_BUILD_POOL';

// Starting a builder and warming it up costs about as much as the build of a small app, so one process may do a few
// builds in a row. Rolldown keeps every build's memory until the process exits, which bounds how many.
const BUILDS_PER_PROCESS = 3;

export type PoolRequest = {
	readonly build: FixtureBuild;
	readonly env: Readonly<Record<string, string>>;
	readonly cwd: string;
};
export type BuilderRequest = Pick<PoolRequest, 'build' | 'env'>;
export type BuilderAnswer = { readonly failed?: FixtureBuildReport; readonly rssMb: number };
/** `crashed` holds what the process printed when it ended without an answer. */
export type PoolAnswer = { readonly failed?: FixtureBuildReport; readonly crashed?: string };

export type Builder = {
	/** Rejects with what the process printed if it ends without answering. */
	run(request: BuilderRequest): Promise<BuilderAnswer>;
	/** Resolves once the process is gone; `now` kills it instead of letting it finish. */
	end(now?: boolean): Promise<void>;
};
export type PoolLimits = { readonly idleMs: number; readonly keepBelowMb: number };

type Pooled = {
	readonly key: string;
	readonly builder: Builder;
	builds: number;
	state: { readonly phase: 'building' } | { readonly phase: 'idle'; readonly ending: ReturnType<typeof setTimeout> };
};

// These name the vitest worker that asks, which no build reads.
const PER_WORKER = new Set(['VITEST_WORKER_ID', 'VITEST_POOL_ID']);
const keyOf = ({ env, cwd }: PoolRequest) =>
	JSON.stringify([cwd, Object.entries(env).filter(([name]) => !PER_WORKER.has(name)).sort(([a], [b]) => (a < b ? -1 : 1))]);

/** Serves the run's fixture builds from processes that each do a few; resolves with the function that ends them. */
export async function startBuildPool(
	start: (request: PoolRequest) => Builder,
	{ idleMs, keepBelowMb }: PoolLimits,
): Promise<() => Promise<void>> {
	const pooled = new Set<Pooled>();

	const end = async (entry: Pooled, now = false) => {
		if (entry.state.phase === 'idle') clearTimeout(entry.state.ending);
		pooled.delete(entry);
		await entry.builder.end(now);
	};
	const endIdle = (but?: Pooled) =>
		Promise.all([...pooled].filter((entry) => entry !== but && entry.state.phase === 'idle').map((entry) => end(entry)));

	const take = async (request: PoolRequest): Promise<Pooled> => {
		const key = keyOf(request);
		const reused = [...pooled].find((entry) => entry.key === key && entry.state.phase === 'idle');
		if (reused?.state.phase === 'idle') {
			clearTimeout(reused.state.ending);
			reused.state = { phase: 'building' };
			return reused;
		}
		// An idle process of another environment would sit beside the new one with its memory.
		await endIdle();
		const entry: Pooled = { key, builder: start(request), builds: 0, state: { phase: 'building' } };
		pooled.add(entry);
		return entry;
	};

	const build = async (request: PoolRequest, abandoned: AbortSignal): Promise<PoolAnswer> => {
		const entry = await take(request);
		const abandon = () => void end(entry, true);
		if (abandoned.aborted) abandon();
		else abandoned.addEventListener('abort', abandon);
		try {
			entry.builds += 1;
			const { failed, rssMb } = await entry.builder.run({ build: request.build, env: request.env });
			if (failed || entry.builds >= BUILDS_PER_PROCESS || rssMb >= keepBelowMb) await end(entry);
			else if (pooled.has(entry)) entry.state = { phase: 'idle', ending: setTimeout(() => void end(entry), idleMs) };
			return { failed };
		} catch (error) {
			await end(entry, true);
			return { crashed: (error as Error).message };
		} finally {
			abandoned.removeEventListener('abort', abandon);
		}
	};

	// The path is a secret of this run: a request names the environment of the process it starts.
	const path = `/${randomUUID()}`;
	const http = createServer(async (incoming, response) => {
		try {
			if (!incoming.url?.startsWith(path)) {
				response.statusCode = 404;
				response.end();
				return;
			}
			const abandoned = new AbortController();
			response.on('close', () => response.writableEnded || abandoned.abort());
			let body = '';
			for await (const chunk of incoming.setEncoding('utf8')) body += chunk;
			if (incoming.url === `${path}/end-idle`) {
				await endIdle();
				response.end('{}');
				return;
			}
			response.end(JSON.stringify(await build(JSON.parse(body) as PoolRequest, abandoned.signal)));
		} catch (error) {
			response.statusCode = 500;
			response.end(String(error instanceof Error ? (error.stack ?? error.message) : error));
		}
	});
	http.requestTimeout = 0;
	await new Promise<void>((done) => http.listen(0, '127.0.0.1', done));
	process.env[BUILD_POOL_ENV] = `http://127.0.0.1:${(http.address() as AddressInfo).port}${path}`;
	return async () => {
		delete process.env[BUILD_POOL_ENV];
		http.close();
		await Promise.all([...pooled].map((entry) => end(entry, entry.state.phase === 'building')));
	};
}
