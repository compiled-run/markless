import type { AsyncComputedPlane } from '@markless/runtime';
import { NODE_BLOCKED } from '@markless/runtime/graph-async-load';
import type { FragmentHistoryState } from '../../../router/src/vite/entries/fragment-entry.ts';
import { REPLACE_ATTRIBUTE } from '../../../router/src/link-attributes.ts';
import { PROTOCOL_PROPS_GRAPH_NODE_ID } from '../../../serializer/src/protocol/constants.ts';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import { IN_PLACE_LOCATION_HEADER } from './in-place-headers.ts';
import { PAGE_BUILD_ATTRIBUTE, PAGE_VALUES_HEADER, pageValuesPath, type PageValues } from './page-values-protocol.ts';

declare const __MARKLESS_DEV_ENABLED__: boolean;
// The folder of the site the app answers in, such as `/shop`; the router's build sets it, empty for a whole site.
declare const __MARKLESS_PAGES_FOLDER__: string | undefined;

type AskContext = {
	readonly graph?: {
		readonly asyncPlane?: () => AsyncComputedPlane | undefined;
		readonly read?: (graphNodeId: string) => unknown;
	};
	readonly signal: AbortSignal;
};
type Snapshot = PageValues['values'][number]['snapshot'];
/** What the page answered, or undefined when its address now leads elsewhere and the page is on its way out. */
type Answers = ReadonlyMap<string, Snapshot> | undefined;
type Asking = {
	readonly address: string;
	readonly runs: Map<string, AbortSignal>;
	readonly answers: Promise<Answers>;
};

// Asks started before the next task share one request: a refresh starts every value it re-asks in one turn.
let asking: Asking | undefined;

// Answers of the last request to values that were waiting for one it asked: each is used once, by the run it lets start.
let ahead: { readonly address: string; readonly byId: Map<string, Snapshot>; readonly until: number } | undefined;
const AHEAD_MS = 1000;
// The runs of the request started last: an older answer never replaces what a newer one brings.
let latest: ReadonlyMap<string, AbortSignal> | undefined;

/** Runs an async value the browser never runs: the page's own address is asked for its current answer. */
export function marklessAskPage(context: AskContext, graphNodeId: string): Promise<unknown> {
	const id = runningNodeId(context) ?? graphNodeId;
	const address = pageAddress(context);
	const early = ahead?.address === address && performance.now() <= ahead.until ? ahead.byId.get(id) : undefined;
	if (early) {
		ahead!.byId.delete(id);
		return valueOf(early);
	}
	if (asking?.address !== address) {
		const runs = new Map<string, AbortSignal>();
		const started: Asking = {
			address,
			runs,
			answers: new Promise<void>((resolve) => setTimeout(resolve, 0)).then(() => {
				if (asking === started) asking = undefined;
				ahead = undefined;
				latest = runs;
				const waiting = waitingNodeIds(context).filter((waitingId) => !runs.has(waitingId));
				return askPage(address, runs, waiting, () => pageAddress(context));
			}),
		};
		asking = started;
	}
	const { signal } = context;
	asking.runs.set(id, signal);
	const { answers } = asking;
	return new Promise((resolve, reject) => {
		const abort = () => reject(signal.reason);
		signal.addEventListener('abort', abort, { once: true });
		answers
			// A page on its way out keeps what it shows: the run ends with the page. A superseded run already ended.
			.then((byId) => (byId && !signal.aborted ? answerOf(byId, id, address) : new Promise(() => {})))
			.finally(() => signal.removeEventListener('abort', abort))
			.then(resolve, reject);
	});
}

// The node whose run holds this signal: one runner serves every instance of its component.
function runningNodeId(context: AskContext): string | undefined {
	for (const [id, node] of context.graph?.asyncPlane?.()?.nodes ?? [])
		if (node.controller?.signal === context.signal) return id;
}

// Values that run once one of the asked ones settles: the same render answers them, so parent and child show one moment.
function waitingNodeIds(context: AskContext): string[] {
	return [...(context.graph?.asyncPlane?.()?.nodes.values() ?? [])].flatMap((node) =>
		node.phase === NODE_BLOCKED && node.snapshot.status === 'pending' && !node.boundaryGate ? [node.graphNodeId] : [],
	);
}

const pageKey = (url: URL | Location) => url.pathname + url.search;

// The page's own url, not the address bar: Back names the next page while this one is still shown.
function pageAddress(context: AskContext): string {
	const props = context.graph?.read?.(PROTOCOL_PROPS_GRAPH_NODE_ID) as { readonly url?: unknown } | undefined;
	return pageKey(props?.url instanceof URL ? props.url : location);
}

async function askPage(
	own: string,
	runs: ReadonlyMap<string, AbortSignal>,
	waiting: ReadonlyArray<string>,
	shown: () => string,
): Promise<Answers> {
	// The origin is spelled out: a path that starts with // would name another host.
	let url = new URL(location.origin + own);
	const { pathname } = url;
	// A newer run asks again itself, and a page the visitor is already leaving takes them nowhere else.
	// A pressed link changes the address only once its page arrives; until then its history entry waits.
	const moot = () =>
		location.pathname !== pathname ||
		(shown() !== own && shown() !== pageKey(url)) ||
		(history.state as FragmentHistoryState)?.__marklessFragment?.waiting?.by === performance.timeOrigin ||
		[...runs.values()].every((signal) => signal.aborted);
	const asked = new Set<string>();
	for (;;) {
		const address = pageKey(url);
		if (asked.has(address)) throw new Error(`Markless: ${own} redirects back to itself when asked for its loaded values`);
		asked.add(address);
		const response = await fetch(location.origin + pageValuesPath([...runs.keys(), ...waiting], url.pathname, typeof __MARKLESS_PAGES_FOLDER__ === 'undefined' ? '' : __MARKLESS_PAGES_FOLDER__) + url.search, {
			headers: { [PAGE_VALUES_HEADER]: '1' },
			cache: 'no-store',
			// Followed by fetch, the ask would reach the page the redirect names, which answers with its own values.
			redirect: 'manual',
		});
		const pointed = response.headers.get(IN_PLACE_LOCATION_HEADER);
		if (pointed === null && response.type !== 'opaqueredirect') {
			if (address !== own) {
				if (moot()) return undefined;
				follow(url);
				if (pageKey(location) !== address) return undefined;
			}
			const answer = await valuesOf(response, address);
			if (!moot() && loadsNewBuild(answer.build, address)) return undefined;
			const byId = new Map(answer.values.map((value) => [value.graphNodeId, value.snapshot]));
			if (waiting.length > 0 && address === own && latest === runs)
				ahead = { address, byId: new Map([...byId].filter(([id]) => waiting.includes(id))), until: performance.now() + AHEAD_MS };
			return byId;
		}
		if (moot()) return undefined;
		// Only the browser can read where this one points, so it loads the page's address as a document. Not reload(), which sends a form again.
		if (pointed === null) {
			location.replace(location.origin + address);
			return undefined;
		}
		url = new URL(pointed, url);
		// Another query of this page is asked first: a page updated in place stays, and shows that answer.
		if (url.origin === location.origin && url.pathname === pathname) continue;
		follow(url);
		return undefined;
	}
}

// A page of another build may read these values wrongly, so its address is loaded as a document. Once: a cache may hold the old page.
function loadsNewBuild(build: string | undefined, address: string): boolean {
	const own = document.querySelector(`script[${PAGE_BUILD_ATTRIBUTE}]`)?.getAttribute(PAGE_BUILD_ATTRIBUTE);
	if (!own || own === build) return false;
	const key = `markless:build:${own}:${build}:${address}`;
	try {
		if (sessionStorage.getItem(key) !== null) return false;
		sessionStorage.setItem(key, '');
	} catch {
		return false;
	}
	// Not reload(), which sends a page that answered a form its form again.
	location.replace(location.origin + address);
	return true;
}

async function valuesOf(response: Response, address: string): Promise<PageValues> {
	const type = response.headers.get('content-type') ?? '';
	const answer =
		response.ok && type.includes('application/json')
			? ((await response.json().catch(() => undefined)) as Partial<PageValues> | null | undefined)
			: undefined;
	// A shared cache in front of the page may answer with its stored document, and middleware with another page's values.
	if (answer?.address !== address || !answer.values)
		throw new Error(`Markless: ${address} answered ${response.status} ${type} when asked for its loaded values`);
	return answer as PageValues;
}

// A click on a link that replaces the history entry: the router takes it when the app has one, otherwise the browser loads it.
function follow(url: URL): void {
	if (url.origin !== location.origin) return location.replace(url.href);
	const link = document.createElement('a');
	link.href = url.href;
	link.hidden = true;
	link.setAttribute(REPLACE_ATTRIBUTE, '');
	const untaken = (event: Event) => {
		if (event.target !== link || event.defaultPrevented) return;
		event.preventDefault();
		location.replace(url.href);
	};
	addEventListener('click', untaken);
	document.body.append(link);
	try {
		link.click();
	} finally {
		link.remove();
		removeEventListener('click', untaken);
	}
}

async function answerOf(byId: ReadonlyMap<string, Snapshot>, graphNodeId: string, address: string): Promise<unknown> {
	const snapshot = byId.get(graphNodeId);
	if (!snapshot) {
		const missing = new Error(`Markless: ${address} no longer shows the loaded value ${graphNodeId}`);
		if (typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__)
			console.error(
				`Markless: ${address} was asked for the loaded value "${graphNodeId.slice(graphNodeId.lastIndexOf(':') + 1)}" (${graphNodeId}) and answered without it, ` +
					'so its @catch shows. The server answers only the values a load of that address shows: check what decides whether its @try renders there.',
			);
		throw missing;
	}
	return valueOf(snapshot);
}

async function valueOf(snapshot: Snapshot): Promise<unknown> {
	const { deserializeGraphValueForClient } = await import('../../../serializer/src/value/decode-client-lazy.ts');
	if (snapshot.status === 'rejected') throw await deserializeGraphValueForClient(snapshot.error as SerializedGraphPayload);
	return deserializeGraphValueForClient(snapshot.value as SerializedGraphPayload);
}
