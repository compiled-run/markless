// Runs a callback where a handler calls it. Only a page that binds a callback imports this.
import type { ResumeSymbol, ResumeSymbolContext } from '../resume-types.ts';

type Route = { readonly kind: string };
type Target = readonly [symbolId: string, context: ResumeSymbolContext];
type Bound = {
	readonly captureSlots: ReadonlyArray<{ readonly route: Route }>;
	readonly behavior?: unknown;
};
type Capture = { readonly target: (route: Route) => Target | undefined };
type CallingContext = ResumeSymbolContext & { readonly callsReady?: true };
type Pending = Promise<void>[];

const isPromiseLike = (value: unknown): value is Promise<unknown> =>
	typeof (value as PromiseLike<unknown> | undefined)?.then === 'function';

/** A bound symbol whose callbacks have loaded before it starts, so each call in it is a plain call. */
export function marklessCallsBack<Captured extends Capture>(
	bound: Bound,
	captureFor: (context: ResumeSymbolContext, pending: Pending) => Captured,
	run: (context: ResumeSymbolContext, capture: Captured) => unknown,
): ResumeSymbol {
	const symbol = (outer: ResumeSymbolContext) => {
		const pending: Pending = [];
		const context = withReadyCallbacks(outer);
		const capture = captureFor(context, pending);
		const waits = context.readyCallbacks
			? bound.captureSlots.flatMap(({ route }) => {
					const calls = route.kind === 'callback-route' || route.kind === 'callback-slot-route';
					const target = calls ? capture.target(route) : undefined;
					return (target && prepareCallback(context, target)) || [];
				})
			: [];
		const ready = waits.length > 0 ? Promise.all(waits) : undefined;
		if (outer.preparing) return ready;
		const go = () => settleCallbacks(run(context, capture), bound.behavior ? [] : pending);
		return ready ? ready.then(go) : go();
	};
	return Object.assign(symbol as ResumeSymbol, { marklessCalls: loadCallbacks });
}

/** Keeps the dispatch waiting for a callback that answers a promise, and hands the caller its own. */
export function marklessTrackCallback(pending: Pending, result: unknown): unknown {
	if (!isPromiseLike(result)) return result;
	pending.push(result.then(() => {}, () => {}));
	// The caller's own promise, so a rejection it does not handle is reported by the browser.
	return result.then((value) => value);
}

function withReadyCallbacks(context: CallingContext): CallingContext {
	if (context.callsReady || !context.callSymbol) return context;
	const readyCallbacks = context.readyCallbacks ?? new Map<string, ResumeSymbol | undefined>();
	return {
		...context,
		readyCallbacks,
		callsReady: true,
		invokeSymbol(id, to) {
			const symbol = readyCallbacks.get(id);
			return symbol ? callHere(context, symbol, id, to) : context.invokeSymbol!(id, to);
		},
	};
}

async function loadCallbacks(symbol: ResumeSymbol, id: string, context: ResumeSymbolContext) {
	if (context.readyCallbacks) return context;
	const ready = { ...context, readyCallbacks: new Map<string, ResumeSymbol | undefined>() };
	await context.callSymbol!(symbol, id, { ...ready, preparing: true });
	return ready;
}

// A callee has a user action of its own, open only when its caller's was, and stays quiet until it settles.
function callHere(context: ResumeSymbolContext, symbol: ResumeSymbol, id: string, to: ResumeSymbolContext) {
	const { graph } = to;
	const token = to.userActionToken?.open ? { open: true } : undefined;
	const quiet = graph?.isQuiet?.() === true;
	if (quiet) graph.markQuietStart?.();
	const end = () => {
		if (quiet) graph.markQuietEnd?.();
		if (token) token.open = false;
	};
	let settles = false;
	try {
		const result = context.callSymbol!(symbol, id, { ...to, userActionToken: token });
		if (!isPromiseLike(result)) return result;
		settles = true;
		return result.finally(end);
	} finally {
		if (!settles) end();
	}
}

function prepareCallback(context: ResumeSymbolContext, [id, to]: Target): unknown {
	if (context.readyCallbacks!.has(id)) return undefined;
	context.readyCallbacks!.set(id, undefined);
	const ready = (symbol: ResumeSymbol) => {
		context.readyCallbacks!.set(id, symbol);
		return symbol.marklessCalls ? context.callSymbol!(symbol, id, { ...to, preparing: true }) : undefined;
	};
	const loaded = context.loadSymbol!(id);
	// A callback whose code cannot load is loaded again, and reported, when it is called.
	return typeof loaded === 'function' ? ready(loaded) : loaded.then(ready).catch(() => {});
}

function settleCallbacks(result: unknown, pending: Pending): unknown {
	const settle = (): Promise<void> | undefined =>
		pending.length > 0 ? Promise.all(pending.splice(0)).then(settle) : undefined;
	if (isPromiseLike(result))
		return result.then(async (value) => {
			await settle();
			return value;
		});
	return pending.length > 0 ? settle()!.then(() => result) : result;
}
