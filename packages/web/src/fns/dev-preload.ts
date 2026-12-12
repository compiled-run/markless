// Dev only: while a page sits idle it preloads the modules its production build would preload for it.
// A modulepreload fetches and compiles a module and never runs it, so no app code runs before the first event.
import { RESUME_MODULE_ATTRIBUTE } from './container-region.ts';

/** Answers a page with the URLs of the modules its production build would preload, first-event path first. */
export const MARKLESS_DEV_PRELOAD_PATH = '/__markless/preload';

// A first input stops new preloads, so its imports wait at most on the ones already in flight.
const PRELOADS_IN_FLIGHT = 6;
// A first input's imports come one after another, each maybe a cold compile; the warm-up waits until none has arrived for this long.
const QUIET_AFTER_INPUT_MS = 1000;
const FIRST_INPUTS = ['pointerdown', 'keydown', 'touchstart'] as const;

/**
 * `held-unplanned`: a first input came before the plan was asked for, which it is once the input's imports are done.
 * `held-planning`: a first input came while the plan was on its way; its answer waits for the input's imports.
 * `held`: a first input came while preloading, which goes on once they are done.
 */
export type WarmupPhase =
	| 'waiting'
	| 'planning'
	| 'preloading'
	| 'held-unplanned'
	| 'held-planning'
	| 'held';
export type WarmupEvent = 'idle' | 'planned' | 'input' | 'quiet' | 'edited';

// The page goes idle once; only a page still waiting acts on it.
const NEXT_PHASE: Record<WarmupPhase, Partial<Record<WarmupEvent, WarmupPhase>>> = {
	waiting: { idle: 'planning', input: 'held-unplanned', edited: 'waiting' },
	planning: { idle: 'planning', planned: 'preloading', input: 'held-planning', edited: 'planning' },
	preloading: { idle: 'preloading', input: 'held', edited: 'planning' },
	'held-unplanned': { idle: 'held-unplanned', quiet: 'planning', edited: 'held-unplanned' },
	'held-planning': {
		idle: 'held-planning',
		planned: 'held',
		quiet: 'planning',
		edited: 'held-unplanned',
	},
	held: { idle: 'held', quiet: 'preloading', edited: 'held-unplanned' },
};

export function nextWarmupPhase(phase: WarmupPhase, event: WarmupEvent): WarmupPhase {
	const next = NEXT_PHASE[phase][event];
	if (!next) throw new Error(`Markless dev preload: "${event}" cannot happen while ${phase}.`);
	return next;
}

// A plan request is never cancelled, since a page that drops a request shows a failed one; an answer
// that is no longer awaited is left unread.
type Warmup =
	| { readonly phase: Exclude<WarmupPhase, 'planning' | 'held-planning'> }
	| { readonly phase: 'planning' | 'held-planning'; readonly plan: object };

let warmup: Warmup = { phase: 'waiting' };
const waiting: string[] = [];
const asked = new Set<string>();
let inFlight = 0;

export function preloadPageWhenIdle(): void {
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
	if (phase === 'planning' || phase === 'held-planning') {
		const awaited = 'plan' in warmup && event !== 'edited' ? warmup.plan : undefined;
		warmup = { phase, plan: awaited ?? {} };
		if (!awaited) void askForPlan(warmup.plan);
		return;
	}
	warmup = { phase };
	if (warmup.phase === 'preloading') pump();
}

async function askForPlan(plan: object): Promise<void> {
	const urls = await preloadPlan();
	if (!('plan' in warmup) || warmup.plan !== plan) return;
	for (const url of urls) {
		const href = new URL(url, location.href).href;
		if (asked.has(href)) continue;
		asked.add(href);
		waiting.push(href);
	}
	move('planned');
}

async function preloadPlan(): Promise<string[]> {
	const entry = document
		.querySelector(`script[${RESUME_MODULE_ATTRIBUTE}]`)
		?.getAttribute(RESUME_MODULE_ATTRIBUTE);
	if (!entry) return [];
	const endpoint = new URL(`.${MARKLESS_DEV_PRELOAD_PATH}`, new URL(import.meta.env.BASE_URL, location.origin));
	endpoint.search = new URLSearchParams({
		entry: new URL(entry, document.baseURI).href,
		page: location.href,
	}).toString();
	try {
		const response = await fetch(endpoint);
		return response.ok ? ((await response.json()) as string[]) : [];
	} catch {
		return [];
	}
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
