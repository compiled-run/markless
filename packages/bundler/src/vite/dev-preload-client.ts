// Dev only, served to the page as the text of one function, so no package ships it and no app bundles it.
// While a page sits idle it preloads the modules its production build would preload for it; a modulepreload
// fetches and compiles a module and never runs it, so no app code runs before the first event.
import { joinURL } from 'ufo';
import { RESUME_MODULE_ATTRIBUTE } from '@markless/web/fns/container-region';

export const MARKLESS_DEV_PRELOAD_CLIENT_ID = 'virtual:markless:dev-preload-client';
/** Answers a page with the URLs of the modules its production build would preload, first-event path first. */
export const MARKLESS_DEV_PRELOAD_PATH = '/__markless/preload';
/** The status the plan endpoint answers with while it is still working the plan out. */
export const PLAN_PENDING = 202;
/** The hot-channel message a page asks for its plan with, and the server answers with once it has it. */
export const MARKLESS_DEV_PRELOAD_EVENT = 'markless:dev-preload';

/**
 * `planning`: the page asks for its plan every 250 ms until the server has worked it out.
 * `held-unplanned`: a first input came before the plan arrived; the page stops asking until the input's imports are done.
 * `held`: a first input came while preloading, which goes on once they are done.
 */
export type WarmupPhase = 'waiting' | 'planning' | 'preloading' | 'held-unplanned' | 'held';
export type WarmupEvent = 'idle' | 'planned' | 'input' | 'quiet' | 'edited';
type PhaseTable = Record<WarmupPhase, Partial<Record<WarmupEvent, WarmupPhase>>>;

// The page goes idle once; only a page still waiting acts on it.
const NEXT_PHASE: PhaseTable = {
	waiting: { idle: 'planning', input: 'held-unplanned', edited: 'waiting' },
	planning: { idle: 'planning', planned: 'preloading', input: 'held-unplanned', edited: 'planning' },
	preloading: { idle: 'preloading', input: 'held', edited: 'planning' },
	'held-unplanned': { idle: 'held-unplanned', quiet: 'planning', edited: 'held-unplanned' },
	held: { idle: 'held', quiet: 'preloading', edited: 'held-unplanned' },
};

export function nextWarmupPhase(
	phase: WarmupPhase,
	event: WarmupEvent,
	table: PhaseTable = NEXT_PHASE,
): WarmupPhase {
	const next = table[phase][event];
	if (!next) throw new Error(`Markless dev preload: "${event}" cannot happen while ${phase}.`);
	return next;
}

type Settings = {
	readonly path: string;
	readonly pending: number;
	readonly event: string;
	readonly resumeAttribute: string;
	readonly phases: PhaseTable;
};

/** The dev server's hot channel, as Vite hands it to a module. */
type DevHotChannel = {
	send(event: string, data: unknown): void;
	on(event: string, listener: (data: { page?: string; urls?: string[] }) => void): void;
};

export function createDevPreloadClientAsset(base: string): string {
	const settings: Settings = {
		path: joinURL(base, MARKLESS_DEV_PRELOAD_PATH),
		pending: PLAN_PENDING,
		event: MARKLESS_DEV_PRELOAD_EVENT,
		resumeAttribute: RESUME_MODULE_ATTRIBUTE,
		phases: NEXT_PHASE,
	};
	return `(${devPreloadClient})(import.meta.hot, ${JSON.stringify(settings)}, ${nextWarmupPhase});\n`;
}

// Everything the page runs lives inside this one function: it is served as text.
function devPreloadClient(
	hot: DevHotChannel | undefined,
	settings: Settings,
	nextPhase: typeof nextWarmupPhase,
): void {
	const PLAN_POLL_MS = 250;
	// A first input stops new preloads, so its imports wait at most on the ones already in flight.
	const PRELOADS_IN_FLIGHT = 6;
	// A first input's imports come one after another, each maybe a cold compile; the warm-up waits until none has arrived for this long.
	const QUIET_AFTER_INPUT_MS = 1000;
	const FIRST_INPUTS = ['pointerdown', 'keydown', 'touchstart'];

	// Each round of asking has its own token, so an answer from an earlier round is left unread.
	let warmup:
		| { readonly phase: Exclude<WarmupPhase, 'planning'> }
		| { readonly phase: 'planning'; readonly round: object } = { phase: 'waiting' };
	let answered: ((urls: string[]) => void) | undefined;
	const waiting: string[] = [];
	const asked = new Set<string>();
	let inFlight = 0;

	const move = (event: WarmupEvent): void => {
		const phase = nextPhase(warmup.phase, event, settings.phases);
		if (phase === 'planning') {
			if (warmup.phase === 'planning' && event !== 'edited') return;
			const round = {};
			warmup = { phase, round };
			void askUntilPlanned(round);
			return;
		}
		warmup = { phase };
		if (warmup.phase === 'preloading') pump();
	};

	const asking = (round: object) => warmup.phase === 'planning' && warmup.round === round;

	// Asked for again and again rather than held open: a first input finds every connection free, and nothing is cancelled.
	const askUntilPlanned = async (round: object): Promise<void> => {
		while (asking(round)) {
			const urls = await askForPlan();
			if (!asking(round)) return;
			if (urls) {
				enqueue(urls);
				move('planned');
				return;
			}
		}
	};

	const enqueue = (urls: readonly string[]): void => {
		for (const url of urls) {
			const href = new URL(url, location.href).href;
			if (asked.has(href)) continue;
			asked.add(href);
			waiting.push(href);
		}
	};

	// The plan's URLs once the server has worked it out; undefined, after a short wait, while it still is.
	const askForPlan = (): Promise<string[] | undefined> => {
		const entry = document
			.querySelector(`script[${settings.resumeAttribute}]`)
			?.getAttribute(settings.resumeAttribute);
		if (!entry) return Promise.resolve([]);
		const question = { entry: new URL(entry, document.baseURI).href, page: location.href };
		return hot ? askOverHot(hot, question) : askOverHttp(question);
	};

	// A message has no request a reload could cut off, so a page with the hot channel asks over it.
	const askOverHot = (channel: DevHotChannel, question: object): Promise<string[] | undefined> =>
		new Promise((resolve) => {
			const unanswered = setTimeout(() => {
				answered = undefined;
				resolve(undefined);
			}, PLAN_POLL_MS);
			answered = (urls) => {
				clearTimeout(unanswered);
				answered = undefined;
				resolve(urls);
			};
			channel.send(settings.event, question);
		});

	const askOverHttp = async (question: Record<string, string>): Promise<string[] | undefined> => {
		const endpoint = new URL(settings.path, location.origin);
		endpoint.search = new URLSearchParams(question).toString();
		try {
			const response = await fetch(endpoint);
			if (response.status !== settings.pending)
				return response.ok ? ((await response.json()) as string[]) : [];
		} catch {
			return [];
		}
		await new Promise((resume) => setTimeout(resume, PLAN_POLL_MS));
		return undefined;
	};

	const pump = (): void => {
		while (warmup.phase === 'preloading' && inFlight < PRELOADS_IN_FLIGHT && waiting.length)
			preload(waiting.shift()!);
	};

	const preload = (href: string): void => {
		const link = document.createElement('link');
		link.rel = 'modulepreload';
		link.href = href;
		link.fetchPriority = 'low';
		const settled = () => {
			inFlight--;
			pump();
		};
		link.addEventListener('load', settled, { once: true });
		link.addEventListener('error', settled, { once: true });
		inFlight++;
		document.head.append(link);
	};

	// The first input's imports get every free connection until they are done.
	const holdForInput = (): void => {
		for (const type of FIRST_INPUTS) removeEventListener(type, holdForInput, { capture: true });
		move('input');
		let lastArrival = performance.now();
		const arrivals = new PerformanceObserver(() => {
			lastArrival = performance.now();
		});
		arrivals.observe({ type: 'resource' });
		const checkQuiet = () => {
			const quietFor = performance.now() - lastArrival;
			if (quietFor < QUIET_AFTER_INPUT_MS) {
				setTimeout(checkQuiet, QUIET_AFTER_INPUT_MS - quietFor);
				return;
			}
			arrivals.disconnect();
			move('quiet');
		};
		setTimeout(checkQuiet, QUIET_AFTER_INPUT_MS);
	};

	// A page in a background tab may never go idle, so it goes ahead after a second anyway.
	const whenIdle = (run: () => void): void => {
		if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1000 });
		else setTimeout(run, 1);
	};

	hot?.on(settings.event, ({ page, urls }) => {
		if (page === location.href && urls) answered?.(urls);
	});
	// After a hot update the page asks again, and preloads only the modules whose URLs are new to it.
	hot?.on('vite:afterUpdate', () => move('edited'));
	if (document.readyState === 'complete') whenIdle(() => move('idle'));
	else addEventListener('load', () => whenIdle(() => move('idle')), { once: true });
	for (const type of FIRST_INPUTS)
		addEventListener(type, holdForInput, { capture: true, passive: true });
}
