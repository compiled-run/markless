// Dev only: while a page sits idle it preloads the modules its production build would preload for it.
// A modulepreload fetches and compiles a module and never runs it, so no app code runs before the first event.
import { RESUME_MODULE_ATTRIBUTE } from './container-region.ts';

/** Answers a page with the URLs of the modules its production build would preload, first-event path first. */
export const MARKLESS_DEV_PRELOAD_PATH = '/__markless/preload';
/** The status the plan endpoint answers with while it is still working the plan out. */
export const PLAN_PENDING = 202;
/** The hot-channel message a page asks for its plan with, and the server answers with once it has it. */
export const MARKLESS_DEV_PRELOAD_EVENT = 'markless:dev-preload';
const PLAN_POLL_MS = 250;

// A first input stops new preloads, so its imports wait at most on the ones already in flight.
const PRELOADS_IN_FLIGHT = 6;
// A first input's imports come one after another, each maybe a cold compile; the warm-up waits until none has arrived for this long.
const QUIET_AFTER_INPUT_MS = 1000;
const FIRST_INPUTS = ['pointerdown', 'keydown', 'touchstart'] as const;

/**
 * `planning`: the page asks for its plan every PLAN_POLL_MS until the server has worked it out.
 * `held-unplanned`: a first input came before the plan arrived; the page stops asking until the input's imports are done.
 * `held`: a first input came while preloading, which goes on once they are done.
 */
export type WarmupPhase = 'waiting' | 'planning' | 'preloading' | 'held-unplanned' | 'held';
export type WarmupEvent = 'idle' | 'planned' | 'input' | 'quiet' | 'edited';

// The page goes idle once; only a page still waiting acts on it.
const NEXT_PHASE: Record<WarmupPhase, Partial<Record<WarmupEvent, WarmupPhase>>> = {
	waiting: { idle: 'planning', input: 'held-unplanned', edited: 'waiting' },
	planning: { idle: 'planning', planned: 'preloading', input: 'held-unplanned', edited: 'planning' },
	preloading: { idle: 'preloading', input: 'held', edited: 'planning' },
	'held-unplanned': { idle: 'held-unplanned', quiet: 'planning', edited: 'held-unplanned' },
	held: { idle: 'held', quiet: 'preloading', edited: 'held-unplanned' },
};

export function nextWarmupPhase(phase: WarmupPhase, event: WarmupEvent): WarmupPhase {
	const next = NEXT_PHASE[phase][event];
	if (!next) throw new Error(`Markless dev preload: "${event}" cannot happen while ${phase}.`);
	return next;
}

// Each round of asking has its own token, so an answer from an earlier round is left unread.
type Warmup =
	| { readonly phase: Exclude<WarmupPhase, 'planning'> }
	| { readonly phase: 'planning'; readonly round: object };

/** The dev server's hot channel, as Vite hands it to a module. */
export type DevHotChannel = {
	send(event: string, data: unknown): void;
	on(event: string, listener: (data: { page?: string; urls?: string[] }) => void): void;
};

let warmup: Warmup = { phase: 'waiting' };
let hot: DevHotChannel | undefined;
let answered: ((urls: string[]) => void) | undefined;
const waiting: string[] = [];
const asked = new Set<string>();
let inFlight = 0;

export function preloadPageWhenIdle(channel?: DevHotChannel): void {
	hot = channel;
	hot?.on(MARKLESS_DEV_PRELOAD_EVENT, ({ page, urls }) => {
		if (page === location.href && urls) answered?.(urls);
	});
	if (document.readyState === 'complete') whenIdle(() => move('idle'));
	else addEventListener('load', () => whenIdle(() => move('idle')), { once: true });
	for (const type of FIRST_INPUTS)
		addEventListener(type, holdForInput, { capture: true, passive: true });
}

/** After a hot update, asks for the plan again and preloads the modules whose URLs are new to the page. */
export function rewarmPage(): void {
	move('edited');
}

function move(event: WarmupEvent): void {
	const phase = nextWarmupPhase(warmup.phase, event);
	if (phase === 'planning') {
		if (warmup.phase === 'planning' && event !== 'edited') return;
		const round = {};
		warmup = { phase, round };
		void askUntilPlanned(round);
		return;
	}
	warmup = { phase };
	if (warmup.phase === 'preloading') pump();
}

const asking = (round: object) => warmup.phase === 'planning' && warmup.round === round;

// Short requests rather than one held open: a first input then finds every connection free, and no request is cancelled.
async function askUntilPlanned(round: object): Promise<void> {
	while (asking(round)) {
		const urls = await askForPlan();
		if (!asking(round)) return;
		if (urls) {
			enqueue(urls);
			move('planned');
			return;
		}
	}
}

function enqueue(urls: readonly string[]): void {
	for (const url of urls) {
		const href = new URL(url, location.href).href;
		if (asked.has(href)) continue;
		asked.add(href);
		waiting.push(href);
	}
}

// The plan's URLs once the server has worked it out; undefined, after a short wait, while it still is.
async function askForPlan(): Promise<string[] | undefined> {
	const entry = document
		.querySelector(`script[${RESUME_MODULE_ATTRIBUTE}]`)
		?.getAttribute(RESUME_MODULE_ATTRIBUTE);
	if (!entry) return [];
	const asked = { entry: new URL(entry, document.baseURI).href, page: location.href };
	return hot ? askOverHot(hot, asked) : askOverHttp(asked);
}

// A message has no request a reload could cut off, so a page with the hot channel asks over it.
function askOverHot(channel: DevHotChannel, asked: object): Promise<string[] | undefined> {
	return new Promise((resolve) => {
		const unanswered = setTimeout(() => {
			answered = undefined;
			resolve(undefined);
		}, PLAN_POLL_MS);
		answered = (urls) => {
			clearTimeout(unanswered);
			answered = undefined;
			resolve(urls);
		};
		channel.send(MARKLESS_DEV_PRELOAD_EVENT, asked);
	});
}

async function askOverHttp(asked: Record<string, string>): Promise<string[] | undefined> {
	const endpoint = new URL(`.${MARKLESS_DEV_PRELOAD_PATH}`, new URL(import.meta.env.BASE_URL, location.origin));
	endpoint.search = new URLSearchParams(asked).toString();
	try {
		const response = await fetch(endpoint);
		if (response.status !== PLAN_PENDING) return response.ok ? ((await response.json()) as string[]) : [];
	} catch {
		return [];
	}
	await new Promise((resume) => setTimeout(resume, PLAN_POLL_MS));
	return undefined;
}

function pump(): void {
	while (warmup.phase === 'preloading' && inFlight < PRELOADS_IN_FLIGHT && waiting.length)
		preload(waiting.shift()!);
}

function preload(href: string): void {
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
}

// The first input's imports get every free connection until they are done.
function holdForInput(): void {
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
}

// A page in a background tab may never go idle, so it goes ahead after a second anyway.
function whenIdle(run: () => void): void {
	if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 1000 });
	else setTimeout(run, 1);
}
