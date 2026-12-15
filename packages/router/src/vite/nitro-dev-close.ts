import type { Plugin as RolldownPlugin } from 'rolldown';
import type { Plugin } from 'vite';

// Nitro's Vite plugin opens its scan-dir and root watchers in dev but never closes its Nitro instance when the dev server closes.
interface ClosableNitro {
	readonly options: { plugins: string[] };
	close(): Promise<void>;
}

interface NitroDevEnvironment {
	readonly hot: {
		on(event: string, listener: () => void): void;
		off(event: string, listener: () => void): void;
		send(event: string): void;
	};
}

export const DEV_APP_CLOSE_ID = 'virtual:markless-router/dev-app-close';
const RESOLVED_DEV_APP_CLOSE_ID = `\0${DEV_APP_CLOSE_ID}`;
const APP_STARTED = 'markless-router:app-started';
const CLOSE_APP = 'markless-router:close-app';
const APP_CLOSED = 'markless-router:app-closed';

/** Whether the dev worker's Nitro app can run its close hooks, and the dev server close in progress. */
export type DevAppState =
	| { readonly phase: 'not-started' }
	| { readonly phase: 'running'; readonly environment: NitroDevEnvironment }
	| { readonly phase: 'closing'; readonly closed: Promise<void> }
	| { readonly phase: 'closed' };

export interface DevNitroState {
	nitro: ClosableNitro | undefined;
	app: DevAppState;
}

export function devNitroState(): DevNitroState {
	return { nitro: undefined, app: { phase: 'not-started' } };
}

export function transitionDevApp(state: DevNitroState, next: DevAppState): void {
	const allowed: Record<DevAppState['phase'], readonly DevAppState['phase'][]> = {
		'not-started': ['running', 'closing'],
		running: ['running', 'closing'],
		closing: ['closed'],
		closed: [],
	};
	if (!allowed[state.app.phase].includes(next.phase))
		throw new Error(
			`markless-router dev app: ${state.app.phase} -> ${next.phase} is not a move it makes`,
		);
	state.app = next;
}

export function devNitroModule(state: DevNitroState) {
	return {
		name: 'markless-router:dev-nitro',
		setup(nitro: ClosableNitro) {
			state.nitro = nitro;
			nitro.options.plugins.push(DEV_APP_CLOSE_ID);
		},
	};
}

/** The dev worker's side: says when its Nitro app is up, and runs the app's close hooks when asked. */
export function devAppCloseImportsPlugin(): RolldownPlugin {
	return {
		name: 'markless-router:dev-app-close',
		resolveId(source) {
			return source === DEV_APP_CLOSE_ID ? RESOLVED_DEV_APP_CLOSE_ID : null;
		},
		load(id) {
			if (id !== RESOLVED_DEV_APP_CLOSE_ID) return null;
			return `const starts = [];
export function started(start) {
	starts.push(start);
}
export default function devAppClose(nitroApp) {
	const hot = import.meta.hot;
	if (!hot) return;
	hot.on(${JSON.stringify(CLOSE_APP)}, async () => {
		try {
			await Promise.allSettled(starts);
			await nitroApp.hooks.callHook("close");
		} finally {
			hot.send(${JSON.stringify(APP_CLOSED)});
		}
	});
	hot.send(${JSON.stringify(APP_STARTED)});
}
`;
		},
	};
}

function askAppToClose(environment: NitroDevEnvironment): Promise<void> {
	return new Promise((done) => {
		const onClosed = () => {
			environment.hot.off(APP_CLOSED, onClosed);
			done();
		};
		environment.hot.on(APP_CLOSED, onClosed);
		environment.hot.send(CLOSE_APP);
	});
}

// Every environment closes in parallel, and Nitro's close terminates the dev worker, so each waits for the app's close hooks first.
function closeDevServer(state: DevNitroState): Promise<void> {
	const app = state.app;
	if (app.phase === 'closing') return app.closed;
	if (app.phase === 'closed') return Promise.resolve();
	const closed = (async () => {
		if (app.phase === 'running') await askAppToClose(app.environment);
		const nitro = state.nitro;
		state.nitro = undefined;
		await nitro?.close();
		transitionDevApp(state, { phase: 'closed' });
	})();
	transitionDevApp(state, { phase: 'closing', closed });
	return closed;
}

export function devNitroClosePlugin(state: DevNitroState): Plugin {
	return {
		name: 'markless-router:dev-nitro-close',
		apply: 'serve',
		configureServer(server) {
			const environment = server.environments.nitro as NitroDevEnvironment | undefined;
			environment?.hot.on(APP_STARTED, () => {
				if (state.app.phase === 'not-started' || state.app.phase === 'running')
					transitionDevApp(state, { phase: 'running', environment });
			});
		},
		closeBundle() {
			return closeDevServer(state);
		},
	};
}
