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
	const workerRuns = async () => {
		if (!devServer.ready)
			await devServer.waitForReady(WORKER_START_TIMEOUT).catch(() => undefined);
	};
	environment.dispatchFetch = async (request) => {
		await workerRuns();
		try {
			return await dispatch(request);
		} catch (error) {
			// Refused before it was sent, so the app never saw it; a body is already read and cannot be sent again.
			if (
				(error as NodeJS.ErrnoException | undefined)?.code !== 'ECONNREFUSED' ||
				request.body
			)
				throw error;
		}
		if (devServer.ready) await workerStops(devServer);
		await workerRuns();
		return dispatch(request);
	};
}

// A dying worker refuses connections before Nitro hears that it stopped.
function workerStops(devServer: NitroDevEnvironment['devServer']): Promise<void> {
	return new Promise((done) => {
		const stopped = () => {
			clearTimeout(timeout);
			devServer.offClose(stopped);
			done();
		};
		const timeout = setTimeout(stopped, WORKER_START_TIMEOUT);
		devServer.onClose(stopped);
	});
}
