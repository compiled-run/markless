import type { Plugin } from 'vite';

interface NitroDevEnvironment {
	readonly devServer: {
		readonly ready: boolean;
		waitForReady(timeout: number): Promise<void>;
		onClose(listener: () => void): void;
		offClose(listener: () => void): void;
	};
	dispatchFetch(request: Request): Promise<Response>;
}

// How long a request waits for a dev worker that is starting; one that never starts is answered with Nitro's own 503.
const WORKER_START_TIMEOUT = 30_000;
// How long after a dropped connection Nitro may take to notice that the worker stopped.
const WORKER_STOP_TIMEOUT = 5_000;

/** Nitro answers 503 at once between a dev worker that stopped and its replacement, so each request waits for a running one. */
export function devWorkerGapPlugin(): Plugin {
	return {
		name: 'markless-router:dev-worker-gap',
		apply: 'serve',
		configureServer(server) {
			const environment = server.environments.nitro as unknown as
				| NitroDevEnvironment
				| undefined;
			if (!environment) return;
			holdRequestsUntilWorkerRuns(environment);
		},
	};
}

function holdRequestsUntilWorkerRuns(environment: NitroDevEnvironment): void {
	const { devServer } = environment;
	const dispatch = environment.dispatchFetch.bind(environment);
	let stops = 0;
	devServer.onClose(() => stops++);
	const workerRuns = async () => {
		if (!devServer.ready)
			await devServer.waitForReady(WORKER_START_TIMEOUT).catch(() => undefined);
	};
	environment.dispatchFetch = async (request) => {
		await workerRuns();
		const stopsBefore = stops;
		try {
			return await dispatch(request);
		} catch (error) {
			if (!canAskAgain(request, error)) throw error;
			const stopped =
				stops > stopsBefore || !devServer.ready || (await workerStops(devServer));
			if (!stopped) throw error;
		}
		await workerRuns();
		return dispatch(request);
	};
}

// A refused request never reached the app, but a body is already read. One cut off may have, so only a read is repeated.
function canAskAgain(request: Request, error: unknown): boolean {
	const code = (error as NodeJS.ErrnoException | undefined)?.code;
	if (code === 'ECONNREFUSED') return !request.body;
	return code === 'ECONNRESET' && (request.method === 'GET' || request.method === 'HEAD');
}

// A dying worker drops connections before Nitro hears that it stopped; one that runs on dropped this request itself.
function workerStops(devServer: NitroDevEnvironment['devServer']): Promise<boolean> {
	return new Promise((done) => {
		const settle = (stopped: boolean) => {
			clearTimeout(timeout);
			devServer.offClose(onStop);
			done(stopped);
		};
		const onStop = () => settle(true);
		const timeout = setTimeout(() => settle(false), WORKER_STOP_TIMEOUT);
		devServer.onClose(onStop);
	});
}
