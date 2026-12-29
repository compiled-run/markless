// The swap half of fragment navigation; the inline link bridge (vite/fragment-navigation.ts) fetches, this module commits.
import type { ModulePreloadInput } from '@markless/web/render-to-string';

/** The shape of the navigation state a page's inline script builds; bump it whenever that state's members change. */
export const FRAGMENT_STATE_SHAPE = 1;

// The swap's lazy modules with their imports: shared-swap's, then kept-swap's.
export type FragmentSwapModules = readonly [shared: readonly string[], kept: readonly string[]];

export interface FragmentNavigationConfig {
	readonly entry: string;
	readonly entryImports: readonly string[];
	// Marks the list of swap modules a page that keeps state across a navigation needs to be left.
	readonly swapModulesAttribute: string;
	// On a document's scripts: the texts they hold. A page fetch names them in the header, and the answer refers to those.
	readonly heldTexts: readonly [attribute: string, header: string];
	// On a head script or style an answer names because its asker said, in the header, that it holds the text; and the shortest such text.
	readonly heldHead?: readonly [attribute: string, header: string, chars: number];
	// A page fetch names in it the records files this browser has loaded; the answer refers only to records those hold.
	readonly recordsHeader?: string;
	// HELD_REFERENCES of @markless/web/held-script.
	readonly heldReferences: readonly [attribute: string, start: number, mark: string];
	readonly linkAttribute: string;
	readonly prefetchAttribute: string;
	readonly replaceAttribute: string;
	readonly scrollAttribute: string;
	readonly routeScriptType: string;
	readonly servedHtmlAttributesProperty: string;
	readonly servedBodyAttributesProperty: string;
	// Names the stylesheet a head <style> or <link> carries: a document keeps the one it has, inline or linked.
	readonly stylesheetKeyAttribute: string;
	readonly retireProperty: string;
	// Where a container holds the events it received and has not yet handled, each entry's promise settling once it has.
	readonly handlingProperty: string;
	// Set on a container Back or Forward shows again as it was left, so its async values re-ask once its runtime wires.
	readonly reaskProperty: string;
	// The document property holding the fields changed since the navigation was asked for.
	readonly editedProperty: string;
	// The document property holding a promise of every save sent so far being answered.
	readonly savesProperty: string;
	// Marks the link bridge script of a page the build wrote.
	readonly builtAttribute: string;
	// Where the document (or a container element) holds its live shared() instances, which the swap keeps,
	// and the resumer script attribute naming the module that binds the next page to them.
	readonly sharedInstances: readonly [property: string, resumeModuleAttribute: string];
	readonly streamExecutorGlobal: string;
	readonly streamedArmSelector: string;
	readonly streamOpenProperty: string;
	// The leaving page stays up this long after the click while the next one still streams its @pending arms.
	readonly pendingDeadlineMs: number;
	// The swap waits at most this long for the destination's code and stylesheets and the leaving page's handlers.
	readonly swapDeadlineMs: number;
	// Dispatched on the document once the page the user ends up on is in place.
	readonly renderedEvent: string;
	readonly requestPrefix: string;
	readonly regionEndMarker: string;
	readonly appendMarker: string;
	// Close and open the page's nodes when the document's own element is the container; what is outside is the document's.
	readonly pageEndComment: string;
	readonly pageStartComment: string;
	// The container's own attributes, never carried from the leaving page's element to the next one.
	readonly containerAttributes: readonly [container: string, paths: string];
	// The keep, own, vary and instance marks, and the vary mark's name for an element's own text.
	readonly keepAttributes: readonly [
		keep: string,
		own: string,
		vary: string,
		instance: string,
		text: string,
	];
	// 'document' apps swap the whole body: their shell renders from the request URL.
	readonly documentLoads: boolean;
	// A mouse fetches after resting this long on a link; press, focus and touch fetch at once.
	readonly hoverDwellMs: number;
	readonly prefetchTtlMs: number;
	// Characters of page text kept for pages fetched ahead, all together.
	readonly heldChars: number;
	// At most this many unused prefetches may still be streaming; starting another cancels the oldest.
	readonly prefetchConnections: number;
	// How long after a press the page starts nothing new ahead of need.
	readonly pressHoldMs: number;
	// Wire bytes viewport and idle fetches may spend per page shown.
	readonly guessBudget: number;
	// Development and tests: a move a lifecycle does not allow throws; in production it is reported and recovers.
	readonly strictMoves: boolean;
	// Development only: the document property where the dev client answers whether this tab's code predates a page edit.
	readonly devStaleCode?: string;
	readonly stateShape: number;
	// Performance mark names: [budget spent, guessing skipped].
	readonly prefetchMarks: readonly [budgetSpent: string, skipped: string];
	// [intent, viewport, idle]: 0 never, 1 on a fast link, 2 on any (never under Save-Data or in a hidden tab).
	readonly prefetchOn: readonly [intent: number, viewport: number, idle: number];
	// Paths the server answers with endpoints, not pages: never fetched before a click or as a fragment.
	readonly endpointPrefixes: readonly string[];
	// At most this many visible-link fragments are fetched at idle on fast connections, in document order; 0 keeps HTML to intent only.
	readonly idleFragments: number;
	// An idle or viewport fetch stops once a page passes this many bytes on the wire, and that page waits for intent.
	readonly idleFragmentBytes: number;
	// The same stop for a compressed response that declares no length, counted on the decoded body.
	readonly idleFragmentDecodedBytes: number;
	readonly idleWithoutConnectionInfo: boolean;
	// false: nothing is fetched before a click.
	readonly prefetch: boolean;
	// Every page route's path, dynamic segments as ':' and a catch-all as '**': plain anchors to these navigate by fragment too.
	readonly pages: readonly string[];
}

// What a link's destination needs before it shows: its code, and the stylesheets the page that links it lacks.
// `records`: a file with the records later answers may name. The answer on its way carries its own, so nothing waits on it.
export type FragmentPreload =
	| ModulePreloadInput
	| { readonly href: string; readonly as: 'style' }
	| { readonly href: string; readonly records: true };
/** `waits`: the page sets cookies, so its answer is fetched on the click and only its files before it. */
export type FragmentRoute = readonly FragmentPreload[] & { readonly waits?: true };
export type FragmentRouteCode = Record<string, FragmentRoute>;

export type FragmentFetched = {
	readonly url: string;
	readonly prefix: string;
	readonly doc: Document;
	readonly rest?: ReadableStreamDefaultReader<Uint8Array>;
	readonly tail: string;
};

export type FragmentPrefetch = {
	readonly at: number;
	// The writes this page had sent when the fetch began: a later write makes it stale.
	readonly writes: number;
	// When the response's Cache-Control ends its reuse (on arrival for no-store and no-cache).
	expires?: number;
	readonly result: Promise<FragmentFetched>;
	// 0 a guess (idle or viewport, under the byte budget), 1 wanted (intent or a click), 2 arrived, 3 gone.
	phase: number;
	// A guess becomes wanted: no byte budget, and its document is parsed on arrival.
	readonly want: () => void;
	// again: the page may be fetched ahead again by the next page shown.
	readonly abort: (again?: boolean) => void;
};

// What the inline bootstrap leaves on the document for the swap module (entries/fragment-entry.ts).
export type FragmentNavigationState = {
	readonly config: FragmentNavigationConfig;
	readonly routes: FragmentRouteCode;
	readonly prefetches: Map<string, FragmentPrefetch>;
	readonly visited: Map<string, string>;
	// The page the document was loaded with, fetched for Back and kept past its time; a write drops it.
	landing?: readonly [key: string, entry: FragmentPrefetch];
	// Writes this page has started or finished: each one makes every page fetched before it stale.
	writes: number;
	readonly fresh: (entry: FragmentPrefetch, now: number) => boolean;
	shown: string;
	readonly eligible: (anchor: Element | null | undefined, forClick?: boolean) => URL | undefined;
	readonly preloadCode: (url: URL | undefined, low: boolean, following?: boolean) => void;
	// speculative: a prefetch (low priority, `Purpose: prefetch`), not a click.
	readonly request: (url: URL, speculative: boolean) => FragmentPrefetch;
	readonly prefetch: (url: URL) => void;
	readonly parse: (url: string, text: string) => FragmentFetched;
	// Schedules the idle tier: at idle, fetch a few page fragments of the links in view; their code waits for intent.
	readonly rescan: () => void;
	// Loads a document, from the entry the click left when the click has `written` one.
	readonly leave: (href: string, written: unknown) => void;
	// Bumped by Back, Forward, a hash link and a click on the page shown: each cancels a navigation whose page has not swapped in.
	stops?: number;
	readonly scrolled: Set<Element>;
	// Code the intent started preloading, by absolute href, settling once each file has arrived.
	readonly arriving: Map<string, Promise<unknown>>;
};

export type FragmentScroll =
	| 'reset'
	| 'manual'
	| { readonly x: number; readonly y: number; readonly id?: string };

export type FragmentEntryModule = {
	readonly navigate: (
		d: Document,
		url: URL,
		mode: 'push' | 'replace' | 'traverse',
		scroll: FragmentScroll,
		// The state's stops when the navigation was asked for: any since cancel it.
		stops?: number,
		// When the click asked for it: a page fetched ahead is judged fresh as of then, not once this code arrived.
		askedAt?: number,
		written?: FragmentWritten,
		asked?: FragmentPrefetch,
	) => Promise<void>;
	/** Loads the async values of the page shown again, quietly, as Back to a page does. */
	readonly reread: (d: Document) => void;
};

// The history entry a click wrote, and the entry it left; the swap only completes it.
export type FragmentWritten = { readonly id: string; readonly from?: string };
export type FragmentHistoryState = {
	readonly __marklessFragment?: {
		readonly id?: string;
		readonly x: number;
		readonly y: number;
		// Set while the entry waits for its page to arrive: it still names the page shown. `by` is the `timeOrigin` of the document asking for the page; one reloaded meanwhile asks no more.
		readonly waiting?: { readonly from?: string; readonly by?: number };
	};
} | null;

export type FragmentHost = Document & { __marklessFragmentNav?: FragmentNavigationState };
// The build replaces it with whether the app fetches pages ahead (vite/index.ts), so an app that never does ships none of that code.
declare const __MARKLESS_ROUTER_LINK_INTENT__: boolean;
type Session = {
	navigation: number;
	streaming?: AbortController;
	// The history entry on screen, and the last scroll offset seen for every entry this tab visited.
	current?: string;
	readonly positions: Map<string, { readonly x: number; readonly y: number }>;
};

const sessions = new WeakMap<Document, Session>();
const parsedVisits = new WeakMap<FragmentNavigationState, Map<string, FragmentFetched>>();

function sessionFor(d: Document): Session {
	let session = sessions.get(d);
	if (session) return session;
	const created: Session = { navigation: 0, positions: new Map() };
	sessions.set(d, created);
	const w = d.defaultView!;
	w.addEventListener(
		'scroll',
		() => {
			if (created.current)
				created.positions.set(created.current, { x: w.scrollX, y: w.scrollY });
		},
		{ passive: true },
	);
	w.addEventListener('pagehide', () => {
		created.navigation++;
		if (created.current) saveScroll(w, created.current);
		w.history.scrollRestoration = 'auto';
	});
	w.addEventListener('pageshow', (event) => {
		if ((event as PageTransitionEvent).persisted && w.history.state?.__marklessFragment)
			w.history.scrollRestoration = 'manual';
	});
	return created;
}

// The inline script texts this tab holds, by the file that numbers them: a newer build's page names that build's own.
const heldTexts = new Map<string, Record<number, string>>();

function holdTexts(file: string, texts: Readonly<Record<number, string>>): Record<number, string> {
	const held = heldTexts.get(file) ?? {};
	heldTexts.set(file, Object.assign(held, texts));
	return held;
}

// These two read what @markless/web/held-script writes. Importing them from there would bring the server's renderer along.
/** The texts the page shown holds, by the file that numbers them. */
export function textsHeldBy(attribute: string, text: string): readonly [string, Record<number, string>] {
	const [file, places] = attribute.split('#') as [string, string];
	const texts: Record<number, string> = {};
	for (const place of places.split(',')) {
		const [index, start, length] = place.split('.').map(Number) as [number, number, number];
		texts[index] = text.slice(start, start + length);
	}
	return [file, texts];
}

/** The whole script a served reference stands for and where it holds each text, or undefined while a text it names is not held. */
export function resolveReferences(
	script: string,
	file: string,
	texts: Readonly<Record<number, string | undefined>>,
	[, start, mark]: readonly [attribute: string, start: number, mark: string],
): { readonly text: string; readonly places: string } | undefined {
	const places: string[] = [];
	let text = '';
	for (const [index, part] of (JSON.parse(script.slice(start, -1)) as string).split(mark).entries()) {
		const held = index % 2 ? texts[+part] : part;
		if (held === undefined) return undefined;
		if (index % 2) places.push(`${part}.${text.length}.${held.length}`);
		text += held;
	}
	return { text, places: `${file}#${places.join()}` };
}

/** Writes out the scripts of an arrived page that refer to texts, fetching their file only for a text this tab lacks. */
function fillScripts(
	d: Document,
	next: Document,
	{ heldTexts: [holding], heldReferences }: FragmentNavigationConfig,
): Promise<unknown> | undefined {
	const [referring] = heldReferences;
	for (const script of d.querySelectorAll(`script[${holding}]`))
		holdTexts(...textsHeldBy(script.getAttribute(holding)!, script.textContent!));
	const waits: Promise<unknown>[] = [];
	for (const script of next.querySelectorAll(`script[${referring}]`)) {
		const file = script.getAttribute(referring)!;
		const fill = (texts: Readonly<Record<number, string>>) => {
			const whole = resolveReferences(script.textContent!, file, texts, heldReferences);
			if (!whole) return false;
			script.removeAttribute(referring);
			script.setAttribute(holding, whole.places);
			script.textContent = whole.text;
			return true;
		};
		const url = new URL(file, d.baseURI).href;
		if (!fill(heldTexts.get(file) ?? {}))
			waits.push(
				import(/* @vite-ignore */ url).then(
					(module: { readonly heldScripts: readonly string[] }) =>
						fill(holdTexts(file, { ...module.heldScripts })),
				),
			);
	}
	return waits.length ? Promise.all(waits) : undefined;
}

function saveScroll(w: Window, id: string): void {
	w.history.replaceState(
		{ ...w.history.state, __marklessFragment: { id, x: w.scrollX, y: w.scrollY } },
		'',
	);
}

// The entry the document landed on carries no id until it is left; naming it saves a history write per navigation.
const LANDING_ENTRY = '@landing';

const entryId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

const pageKey = (url: URL) => url.pathname + url.search;

function take(
	state: FragmentNavigationState,
	url: URL,
	traverse: boolean,
	now: number,
	asked?: FragmentPrefetch,
): FragmentPrefetch {
	const key = pageKey(url);
	const existing = state.prefetches.get(key);
	state.prefetches.delete(key);
	if (asked) {
		existing?.abort();
		return asked;
	}
	// Back and Forward restore the page as it was left, never waiting on a newer fetch of it.
	const cached = traverse ? state.visited.get(key) : undefined;
	if (cached !== undefined) {
		existing?.abort();
		const ready = parsedVisits.get(state)?.get(key);
		parsedVisits.get(state)?.delete(key);
		return {
			at: now,
			writes: state.writes,
			phase: 2,
			result: Promise.resolve(ready ?? state.parse(url.href, cached)),
			want: () => {},
			abort: () => {},
		};
	}
	state.preloadCode(url, false, true);
	const landing = traverse && state.landing?.[0] === key ? state.landing[1] : undefined;
	if (landing) state.landing = undefined;
	if (existing && (state.fresh(existing, now) || (traverse && existing.phase === 2 && existing.writes === state.writes))) {
		existing.want();
		return existing;
	}
	existing?.abort();
	if (landing) {
		landing.want();
		return landing;
	}
	return state.request(url, false);
}

// Module scope, so a page held again after it was shown keeps only its text, not the navigation that showed it.
function holdShown(
	state: FragmentNavigationState,
	entry: FragmentPrefetch,
	key: string,
	href: string,
	text: string,
): void {
	state.prefetches.set(
		key,
		Object.defineProperty(entry, 'result', { get: () => Promise.resolve(state.parse(href, text)) }),
	);
}

function regionOf(state: FragmentNavigationState, doc: Document): Element | null {
	return (
		(
			doc.querySelector(`script[type="${state.config.routeScriptType}"]`) ??
			doc.querySelector('script[data-markless-router-link-resumer]')
		)?.closest(`[${state.config.containerAttributes[0]}]`) ?? null
	);
}

function retire(state: FragmentNavigationState, root: Element): void {
	for (const container of [
		root,
		...root.querySelectorAll(`[${state.config.containerAttributes[0]}]`),
	]) {
		const retireContainer = (container as unknown as Record<string, unknown>)[
			state.config.retireProperty
		];
		if (typeof retireContainer !== 'function') continue;
		try {
			retireContainer();
		} catch (error) {
			reportAsync(error);
		}
	}
}

async function handled(state: FragmentNavigationState, root: Element): Promise<void> {
	for (let pending = unhandled(state, root); pending.length > 0; pending = unhandled(state, root))
		await Promise.all(pending);
}

function unhandled(state: FragmentNavigationState, root: Element): Promise<unknown>[] {
	return [root, ...root.querySelectorAll(`[${state.config.containerAttributes[0]}]`)].flatMap(
		(container) => {
			const handling = (container as unknown as Record<string, unknown>)[
				state.config.handlingProperty
			] as ReadonlyMap<object, readonly [Promise<unknown>, unknown]> | undefined;
			return handling ? [...handling.values()].map(([handled]) => handled) : [];
		},
	);
}

function reportAsync(error: unknown): void {
	setTimeout(() => {
		throw error;
	});
}

// The JavaScript MIME types of the HTML spec, which a browser runs as classic scripts.
const JAVASCRIPT_TYPE =
	/^(?:|(?:text|application)\/(?:x-)?(?:java|ecma)script|text\/(?:javascript1\.[0-5]|jscript|livescript))$/;

function scriptKind(script: HTMLScriptElement): 'classic' | 'module' | undefined {
	const type = script.getAttribute('type');
	const language = script.getAttribute('language');
	const essence = (type ?? (language ? `text/${language}` : ''))
		.split(';')[0]!
		.trim()
		.toLowerCase();
	if (essence === 'module') return 'module';
	if (!JAVASCRIPT_TYPE.test(essence) || script.hasAttribute('nomodule')) return undefined;
	return 'classic';
}

// A parsed or adopted script never runs; a fresh element with its attributes and text does.
function runnable(d: Document, script: HTMLScriptElement): HTMLScriptElement {
	const clone = d.createElement('script');
	for (const attribute of script.attributes) clone.setAttribute(attribute.name, attribute.value);
	clone.textContent = script.textContent;
	return clone;
}

const settles = (script: HTMLScriptElement) =>
	new Promise<unknown>((done) => {
		script.addEventListener('load', done, { once: true });
		script.addEventListener('error', done, { once: true });
	});

// External files this document already ran: a page that includes one again keeps the loaded copy.
const ranFiles = new WeakMap<Document, Set<string>>();

function filesRan(d: Document): Set<string> {
	let files = ranFiles.get(d);
	if (!files) ranFiles.set(d, (files = new Set()));
	for (const script of d.scripts) if (script.src && scriptKind(script)) files.add(script.src);
	return files;
}

type LoadListener = {
	readonly target: EventTarget;
	readonly type: string;
	readonly listener: EventListenerOrEventListenerObject;
};

// The document fired DOMContentLoaded and load already: listeners the page's scripts add are called once those scripts ran.
function captureLoadListeners(d: Document, w: Window, into: LoadListener[]): () => void {
	const targets: Array<readonly [EventTarget, string]> = [];
	if (d.readyState !== 'loading') targets.push([d, 'DOMContentLoaded']);
	if (d.readyState === 'complete') targets.push([w, 'load']);
	const restores = targets.map(([target, type]) => {
		const own = Object.getOwnPropertyDescriptor(target, 'addEventListener');
		const add = target.addEventListener;
		target.addEventListener = function (
			this: EventTarget | undefined,
			kind: string,
			listener: EventListenerOrEventListenerObject | null,
			options?: boolean | AddEventListenerOptions,
		) {
			// A bare call has no receiver; one for the event that already fired is kept off the target, which would hold it and its page for good.
			const self = this ?? w;
			if (kind === type && listener && self === target)
				return void into.push({ target, type, listener });
			return add.call(self, kind, listener, options);
		};
		return () => {
			if (own) Object.defineProperty(target, 'addEventListener', own);
			else delete (target as { addEventListener?: unknown }).addEventListener;
		};
	});
	return () => {
		for (const restore of restores) restore();
	};
}

function callLoadListeners(listeners: readonly LoadListener[], type: string): void {
	const event = new Event(type);
	for (const entry of listeners) {
		if (entry.type !== type) continue;
		try {
			if (typeof entry.listener === 'function') entry.listener.call(entry.target, event);
			else entry.listener.handleEvent(event);
		} catch (error) {
			reportAsync(error);
		}
	}
}

// A landing's order: blocking classic scripts one by one, async as they arrive, then deferred and module scripts, then load listeners.
async function runScripts(
	d: Document,
	scripts: readonly HTMLScriptElement[],
	ran: Set<string>,
	current: () => boolean,
): Promise<void> {
	const w = d.defaultView!;
	const listeners: LoadListener[] = [];
	const release = captureLoadListeners(d, w, listeners);
	try {
		const deferred: HTMLScriptElement[] = [];
		for (const script of scripts) {
			const kind = scriptKind(script);
			if (!kind || !script.isConnected) continue;
			const src = script.hasAttribute('src') ? script.src : '';
			if (src && ran.has(src)) continue;
			if (src) ran.add(src);
			const async = script.hasAttribute('async') && (src !== '' || kind === 'module');
			if (!async && (kind === 'module' || (src && script.hasAttribute('defer')))) {
				deferred.push(script);
				continue;
			}
			const clone = runnable(d, script);
			if (async || !src) {
				script.replaceWith(clone);
				continue;
			}
			clone.async = false;
			const done = settles(clone);
			script.replaceWith(clone);
			await done;
			if (!current()) return;
		}
		let last: Promise<unknown> | undefined;
		let tail: HTMLScriptElement | undefined;
		for (const script of deferred) {
			if (!script.isConnected) continue;
			const clone = runnable(d, script);
			clone.async = false;
			last = clone.src ? settles(clone) : undefined;
			tail = clone;
			script.replaceWith(clone);
		}
		// An inline module fires no load event, so a marker queued after the last one says when it ran.
		if (tail && !last) {
			const key = `__marklessScriptsRan${Math.random().toString(36).slice(2)}`;
			const host = w as unknown as Record<string, unknown>;
			last = new Promise((done) => (host[key] = done));
			const marker = d.createElement('script');
			marker.type = 'module';
			marker.async = false;
			if (tail.nonce) marker.nonce = tail.nonce;
			marker.textContent = `window.${key}();`;
			d.head.append(marker);
			await last;
			delete host[key];
			marker.remove();
		} else await last;
		if (!current()) return;
		callLoadListeners(listeners, 'DOMContentLoaded');
		callLoadListeners(listeners, 'load');
	} finally {
		release();
	}
}

function loaded(w: Window, links: readonly HTMLLinkElement[], deadlineMs: number): Promise<unknown> {
	if (links.length === 0) return Promise.resolve();
	return Promise.race([
		Promise.all(
			links.map(
				(link) =>
					new Promise((resolve) => {
						link.addEventListener('load', resolve, { once: true });
						link.addEventListener('error', resolve, { once: true });
					}),
			),
		),
		new Promise((resolve) => w.setTimeout(resolve, deadlineMs)),
	]);
}

// A stylesheet an abandoned navigation hid keeps its served media here, so the navigation that reuses it shows it.
const servedMedia = new WeakMap<Element, string | null>();

// Existing head nodes stay where they are (moving a stylesheet re-applies it); new ones go in the destination's order.
export async function mergeHead(
	d: Document,
	next: Document,
	stylesheetKey: string,
	deadlineMs: number,
) {
	// A stylesheet's name is a URL and outerHTML starts with "<", so the two never collide.
	const key = (element: Element) => element.getAttribute(stylesheetKey) ?? element.outerHTML;
	const current = new Map<string, Element[]>();
	for (const element of d.head.children) {
		const list = current.get(key(element));
		if (list) list.push(element);
		else current.set(key(element), [element]);
	}
	const stylesheets: HTMLLinkElement[] = [];
	const hidden: [Element, string | null][] = [];
	const scripts: HTMLScriptElement[] = [];
	// Only stylesheets (unapplied) and preloads go in ahead of the swap, so they load; the rest of the head changes with the page.
	const later: [Element, Element | null][] = [];
	let cursor: Element | null = null;
	let placed: Element | null = null;
	for (const element of Array.from(next.head.children)) {
		const reused = current.get(key(element))?.shift();
		const node = reused ?? d.adoptNode(element);
		if (reused && servedMedia.has(reused)) hidden.push([reused, servedMedia.get(reused)!]);
		if (!reused) {
			// An arriving stylesheet applies only with its page: applied before, it restyles the leaving page for nothing.
			const rel = node.localName === 'link' ? (node as HTMLLinkElement).rel : '';
			if (isStyleNode(node)) {
				hidden.push([node, node.getAttribute('media')]);
				servedMedia.set(node, node.getAttribute('media'));
				node.setAttribute('media', 'not all');
			}
			if (isStyleNode(node) || rel === 'modulepreload' || rel === 'preload') {
				if (placed) placed.after(node);
				else d.head.prepend(node);
				placed = node;
			} else later.push([node, cursor]);
			if (node.localName === 'link' && (node as HTMLLinkElement).rel === 'stylesheet')
				stylesheets.push(node as HTMLLinkElement);
			// A kept head script already ran on this document; only one the destination adds runs.
			if (node.localName === 'script') scripts.push(node as HTMLScriptElement);
		} else placed = node;
		cursor = node;
	}
	const stale: Element[] = [];
	const leaving: Element[] = [];
	for (const element of [...current.values()].flat()) {
		const rel = element.localName === 'link' ? (element as HTMLLinkElement).rel : '';
		if (rel === 'modulepreload' || rel === 'preload') continue;
		if (rel === 'stylesheet' || element.localName === 'style') stale.push(element);
		else if ((element as HTMLScriptElement).type !== 'importmap') leaving.push(element);
	}
	await loaded(d.defaultView!, stylesheets, deadlineMs);
	const show = () => {
		for (const element of leaving) element.remove();
		for (const [node, after] of later) {
			if (after) after.after(node);
			else d.head.prepend(node);
		}
		for (const [node, media] of hidden) {
			servedMedia.delete(node);
			if (media === null) node.removeAttribute('media');
			else node.setAttribute('media', media);
		}
	};
	return { stale, scripts, show };
}

function isStyleNode(node: Element): boolean {
	return (
		node.localName === 'style' ||
		(node.localName === 'link' && (node as HTMLLinkElement).rel === 'stylesheet')
	);
}

// A swap applies only what the server changed between its documents; a script's own changes (a theme class) stay.
type ServedAttributes = ReadonlyMap<string, string>;
const servedAttributes = {
	html: new WeakMap<Document, ServedAttributes>(),
	body: new WeakMap<Document, ServedAttributes>(),
};

const attributePairs = (element: Element): ServedAttributes =>
	new Map(Array.from(element.attributes, (attribute) => [attribute.name, attribute.value]));

// What the served document gave <html> or <body>: the last swap's incoming, else the landing's own record.
function servedBefore(
	d: Document,
	which: 'html' | 'body',
	servedProperty: string,
): ServedAttributes {
	return (
		servedAttributes[which].get(d) ??
		new Map(
			(
				d.documentElement as unknown as Record<
					string,
					readonly [string, string][] | undefined
				>
			)[servedProperty],
		)
	);
}

function applyServedChanges(
	d: Document,
	target: HTMLElement,
	served: ServedAttributes,
	incoming: ServedAttributes,
): void {
	for (const name of new Set([...served.keys(), ...incoming.keys()])) {
		const before = served.get(name) ?? null;
		const after = incoming.get(name) ?? null;
		if (before !== after) applyServedChange(d, target, name, before, after);
	}
}

function syncHtmlAttributes(d: Document, next: Document, servedProperty: string): void {
	const incoming = attributePairs(next.documentElement);
	applyServedChanges(d, d.documentElement, servedBefore(d, 'html', servedProperty), incoming);
	servedAttributes.html.set(d, incoming);
}

// A <body> kept in place takes only the server's changes to its attributes; its own container attributes are as served.
function syncBodyAttributes(
	d: Document,
	served: Element,
	servedProperty: string,
	own: readonly string[] = [],
): void {
	const incoming = attributePairs(served);
	applyServedChanges(d, d.body, servedBefore(d, 'body', servedProperty), incoming);
	syncOwnAttributes(d.body, served, own);
	servedAttributes.body.set(d, incoming);
}

function syncOwnAttributes(element: Element, served: Element, own: readonly string[]): void {
	for (const name of own) {
		const value = served.getAttribute(name);
		if (value === null) element.removeAttribute(name);
		else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
	}
}

// class and style are merged a token and a declaration at a time, so a script's own tokens are never dropped.
function applyServedChange(
	d: Document,
	root: HTMLElement,
	name: string,
	before: string | null,
	after: string | null,
): void {
	if (name === 'class') {
		const was = classTokens(before);
		const will = classTokens(after);
		const removed = [...was].filter((token) => !will.has(token));
		const added = [...will].filter((token) => !was.has(token));
		if (removed.length) root.classList.remove(...removed);
		if (added.length) root.classList.add(...added);
	} else if (name === 'style') {
		const was = declarations(d, before);
		const will = declarations(d, after);
		for (const property of was.keys())
			if (!will.has(property)) root.style.removeProperty(property);
		for (const [property, [value, priority]] of will) {
			const old = was.get(property);
			if (old?.[0] !== value || old[1] !== priority)
				root.style.setProperty(property, value, priority);
		}
	} else if (after === null) root.removeAttribute(name);
	else root.setAttribute(name, after);
	if (after === null && !root.getAttribute(name)?.trim()) root.removeAttribute(name);
}

const classTokens = (value: string | null): Set<string> =>
	new Set(value?.split(/\s+/).filter(Boolean));

function declarations(d: Document, value: string | null): Map<string, [string, string]> {
	const style = d.createElement('div').style;
	style.cssText = value ?? '';
	const result = new Map<string, [string, string]>();
	for (let index = 0; index < style.length; index++) {
		const property = style.item(index);
		result.set(property, [
			style.getPropertyValue(property),
			style.getPropertyPriority(property),
		]);
	}
	return result;
}

// Set from the page's config at the start of every swap.
let containerAttribute = '';

const isContainer = (node: Node): boolean =>
	node.nodeType === 1 && (node as Element).hasAttribute(containerAttribute);

function pageEnd(host: Node, data: string): Comment | undefined {
	for (let node = host.lastChild; node; node = node.previousSibling)
		if (node.nodeType === 8 && (node as Comment).data === data) return node as Comment;
	return undefined;
}

function pageStart(host: Node, data: string): Comment | undefined {
	for (let node = host.firstChild; node; node = node.nextSibling)
		if (node.nodeType === 8 && (node as Comment).data === data) return node as Comment;
	return undefined;
}

function nodesBetween(parent: Node, after: Node | undefined, before: Node | null): ChildNode[] {
	const nodes: ChildNode[] = [];
	for (
		let node = after ? after.nextSibling : parent.firstChild;
		node && node !== before;
		node = node.nextSibling
	)
		nodes.push(node);
	return nodes;
}

const scriptsIn = (element: Element): Element[] =>
	element.localName === 'script' ? [element] : [...element.querySelectorAll('script')];

const isElement = (node: Node): node is Element => node.nodeType === 1;

const isMedia = (element: Element): boolean =>
	element.localName === 'video' || element.localName === 'audio';

// A media element loads where it is made and again where it is moved to, so what holds one is copied into the live page, never moved.
function adoptArriving<T extends ChildNode>(d: Document, node: T): T {
	if (!isElement(node)) return d.adoptNode(node);
	const arrived =
		isMedia(node) || node.querySelector('video, audio') ? d.importNode(node, true) : d.adoptNode(node);
	for (const field of [arrived, ...arrived.querySelectorAll('[autofocus]')])
		if (field.hasAttribute('autofocus')) {
			field.removeAttribute('autofocus');
			autofocused.push(field);
		}
	return arrived;
}

// Without the attribute while they are inserted: WebKit would focus such a field at its next frame too, wherever the visitor has moved by then.
const autofocused: Element[] = [];

const serverHostAttributes = new WeakMap<Document, Set<string>>();

// A container kept in place takes the server's attributes; one a script set on it, and the server never served, stays.
function syncHostAttributes(
	d: Document,
	host: Element,
	served: Element,
	own: readonly string[],
): void {
	const server = serverHostAttributes.get(d);
	serverHostAttributes.set(d, new Set(served.getAttributeNames()));
	for (const name of host.getAttributeNames())
		if (!served.hasAttribute(name) && (server?.has(name) || own.includes(name)))
			host.removeAttribute(name);
	for (const attribute of served.attributes)
		if (host.getAttribute(attribute.name) !== attribute.value)
			host.setAttribute(attribute.name, attribute.value);
}

// Kept nodes keep hover, focus, scroll and running transitions; inside a container scripts are always fresh, so the page boots again.
function morphChildren(d: Document, from: Node, to: Node, fresh: Element[], page = false): void {
	morphRange(d, from, from.firstChild, null, Array.from(to.childNodes), fresh, page);
}

const sameKind = (from: ChildNode, to: ChildNode): boolean =>
	from.nodeType === to.nodeType &&
	from.nodeName === to.nodeName &&
	isContainer(from) === isContainer(to) &&
	(from.nodeType !== 1 || (from as Element).id === (to as Element).id);

function morphRange(
	d: Document,
	parent: Node,
	cursor: ChildNode | null,
	stop: Node | null,
	incoming: readonly ChildNode[],
	fresh: Element[],
	page: boolean,
): void {
	for (const next of incoming) {
		if (cursor && cursor !== stop && kept(d, cursor, next, fresh)) {
			cursor = cursor.nextSibling;
			continue;
		}
		// A node the next page dropped from a list: the one after it is the match.
		if (cursor && cursor !== stop && !sameKind(cursor, next)) {
			const after = cursor.nextSibling;
			if (after && after !== stop && sameKind(after, next)) {
				cursor.remove();
				cursor = after;
				if (kept(d, cursor, next, fresh)) {
					cursor = cursor.nextSibling;
					continue;
				}
			}
		}
		if (cursor && cursor !== stop && sameKind(cursor, next)) {
			const after = cursor.nextSibling;
			morphNode(d, cursor, next, fresh, page);
			cursor = after;
			continue;
		}
		const node = adoptArriving(d, next);
		parent.insertBefore(node, cursor && cursor !== stop ? cursor : stop);
		if (node.nodeType === 1) fresh.push(node as Element);
	}
	while (cursor && cursor !== stop) {
		const after: ChildNode | null = cursor.nextSibling;
		cursor.remove();
		cursor = after;
	}
}

let keepAttributes: FragmentNavigationConfig['keepAttributes'] = ['', '', '', '', ''];
// Loaded by a navigation that leaves a kept part with state; without it such a part is morphed.
let keptSwap: typeof import('@markless/web/kept-swap') | undefined;

// Both pages render this element byte for byte but for its vary-marked attributes: it stays, with what scripts did to it.
function keptSlots(
	from: ChildNode,
	to: ChildNode,
): [Element[], Element[], Element[][]] | undefined {
	const [keep, own, vary, instance] = keepAttributes;
	const hash = keep && from.nodeType === 1 && (from as Element).getAttribute(keep);
	if (!hash || to.nodeType !== 1 || hash !== (to as Element).getAttribute(keep)) return undefined;
	if ((from as Element).hasAttribute(instance) && !keptSwap?.sameShape(from, to, own))
		return undefined;
	const slots = (root: Element) =>
		root.hasAttribute(own)
			? [root]
			: [...root.querySelectorAll(`[${own}]`)].filter(
					(slot) => !root.contains(slot.parentElement!.closest(`[${own}]`)),
				);
	// Vary marks outside the page's own elements pair up in document order, unless a script added or removed one.
	const varied = (root: Element, slots: Element[]) =>
		[root, ...root.querySelectorAll(`[${vary}]`)].filter(
			(element) =>
				element.hasAttribute(vary) &&
				!slots.some((slot) => slot !== element && slot.contains(element)),
		);
	const leaving = slots(from as Element);
	const arriving = slots(to as Element);
	if (leaving.length !== arriving.length) return undefined;
	const before = varied(from as Element, leaving);
	const after = varied(to as Element, arriving);
	return before.length === after.length ? [leaving, arriving, [before, after]] : undefined;
}

// Each kept part with state on the leaving page, and the next page's part of the same hash the swap keeps it as.
function keptPairs(
	outgoing: Element,
	incoming: Element,
	keep: string,
	instance: string,
): Array<{ readonly from: string; readonly to: string }> {
	const arriving = [...incoming.querySelectorAll(`[${instance}]`)];
	const pairs: Array<{ readonly from: string; readonly to: string }> = [];
	for (const element of outgoing.querySelectorAll(`[${instance}]`)) {
		const at = arriving.findIndex(
			(next) => next.getAttribute(keep) === element.getAttribute(keep) && !!keptSlots(element, next),
		);
		if (at === -1) continue;
		const [next] = arriving.splice(at, 1);
		pairs.push({ from: element.getAttribute(instance)!, to: next!.getAttribute(instance)! });
	}
	return pairs.filter((pair) => pair.from && pair.to);
}

function kept(d: Document, from: ChildNode, to: ChildNode, fresh: Element[]): boolean {
	const slots = keptSlots(from, to);
	if (!slots) return false;
	const [leaving, arriving, [before, after]] = slots;
	const [, , vary, instance, text] = keepAttributes;
	// The next page may place the part at another instance path; its next swap reads the cells under this one.
	const path = (to as Element).getAttribute(instance);
	if (path !== null) (from as Element).setAttribute(instance, path);
	before.forEach((element, index) => {
		const next = after[index]!;
		for (const name of next.getAttribute(vary)!.split(' ')) {
			if (name === text) {
				keptSwap?.keptText(d, element, next);
				continue;
			}
			const value = next.getAttribute(name);
			if (value === null) element.removeAttribute(name);
			else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
		}
	});
	leaving.forEach((slot, index) => {
		const nodes = [...arriving[index]!.childNodes].map((node) => adoptArriving(d, node));
		slot.replaceChildren(...nodes);
		for (const node of nodes) if (node.nodeType === 1) fresh.push(node as Element);
	});
	return true;
}

// A template's content is not its children, so a morph cannot see it; a custom element owns its own state; a media element picks its source once.
const replacedWhole = (element: Element, incoming: Element, page: boolean): boolean =>
	element.localName === 'template' ||
	(element.localName === 'script' && (page || !element.isEqualNode(incoming))) ||
	((element.localName.includes('-') || isMedia(element)) && !element.isEqualNode(incoming));

type MorphRange = readonly [
	parent: Node,
	cursor: ChildNode | null,
	stop: Node | null,
	incoming: readonly ChildNode[],
	page: boolean,
];

// Whether morphing `range` removes `node`, pairing nodes exactly as morphRange does, without changing anything.
function morphDrops([parent, start, stop, incoming, page]: MorphRange, node: Node): boolean {
	let own: Node | null = node;
	while (own && own.parentNode !== parent) own = own.parentNode;
	if (!own) return false;
	let cursor = start;
	for (const next of incoming) {
		if (!cursor || cursor === stop) return false;
		const slots = keptSlots(cursor, next);
		if (slots) {
			if (cursor === own)
				return slots[0].some((slot) => slot !== node && slot.contains(node));
			cursor = cursor.nextSibling;
			continue;
		}
		if (!sameKind(cursor, next)) {
			const after = cursor.nextSibling;
			if (after && after !== stop && sameKind(after, next)) {
				if (cursor === own) return true;
				cursor = after;
				const slots = keptSlots(cursor, next);
				if (slots) {
					if (cursor === own)
						return slots[0].some((slot) => slot !== node && slot.contains(node));
					cursor = cursor.nextSibling;
					continue;
				}
			}
		}
		if (sameKind(cursor, next)) {
			if (cursor === own) {
				if (own.nodeType !== 1) return false;
				const element = own as Element;
				const inPage = page || isContainer(element);
				if (replacedWhole(element, next as Element, inPage)) return true;
				if (
					own === node ||
					(!inPage && element.isEqualNode(next)) ||
					element.localName === 'script'
				)
					return false;
				return morphDrops(
					[element, element.firstChild, null, Array.from(next.childNodes), inPage],
					node,
				);
			}
			cursor = cursor.nextSibling;
		}
	}
	for (; cursor && cursor !== stop; cursor = cursor.nextSibling) if (cursor === own) return true;
	return false;
}

function morphNode(
	d: Document,
	from: ChildNode,
	to: ChildNode,
	fresh: Element[],
	page: boolean,
): void {
	if (from.nodeType !== 1) {
		if ((from as CharacterData).data !== (to as CharacterData).data)
			(from as CharacterData).data = (to as CharacterData).data;
		return;
	}
	const element = from as Element;
	const incoming = to as Element;
	const name = element.localName;
	page ||= isContainer(element);
	if (replacedWhole(element, incoming, page)) {
		const node = adoptArriving(d, incoming);
		element.replaceWith(node);
		fresh.push(node);
		return;
	}
	if (!page && element.isEqualNode(incoming)) return;
	for (const attribute of element.getAttributeNames())
		if (!incoming.hasAttribute(attribute)) element.removeAttribute(attribute);
	for (const attribute of incoming.attributes)
		if (element.getAttribute(attribute.name) !== attribute.value)
			element.setAttribute(attribute.name, attribute.value);
	if (page && !edited?.has(element)) resetControl(element);
	if (name !== 'script') morphChildren(d, element, incoming, fresh, page);
}

// Set while a swap that keeps the path runs: the fields the person changed since it was asked for.
let edited: ReadonlySet<EventTarget> | undefined;

type Choice = boolean | string | readonly string[] | undefined;
type Edit = { field: Element; readonly box: ScrolledBox; readonly choice: Choice };

// What the person left in a field; a chosen file cannot be written, so it only stays with its own node.
function choiceOf(field: Element): Choice {
	const { localName, type, checked, value } = field as HTMLInputElement;
	if (localName === 'select')
		return Array.from((field as HTMLSelectElement).selectedOptions, (option) => option.value);
	if (localName !== 'input') return localName === 'textarea' ? value : undefined;
	return type === 'checkbox' || type === 'radio' ? checked : type === 'file' ? undefined : value;
}

function choose(field: Element, choice: Choice): void {
	const input = field as HTMLInputElement;
	if (typeof choice === 'boolean') {
		if (input.checked !== choice) input.checked = choice;
	} else if (typeof choice === 'string') {
		if (input.value !== choice) input.value = choice;
	} else if (choice) {
		const options = [...(field as HTMLSelectElement).options];
		// An answer without the option the person chose decides for itself.
		if (choice.length && !options.some((option) => choice.includes(option.value))) return;
		for (const option of options)
			if (option.selected !== choice.includes(option.value))
				option.selected = !option.selected;
	}
}

// A field the swap or a streamed part replaced hands its edit and its selection to the one at its place.
function carryEdits(scope: Element, edits: Edit[]): void {
	for (const edit of edits) {
		const from = edit.field as HTMLInputElement;
		if (from.isConnected) continue;
		const same = (other: Element | undefined): other is HTMLInputElement =>
			other?.localName === from.localName &&
			(other as HTMLInputElement).type === from.type &&
			(other as HTMLInputElement).name === from.name;
		const placed = sameBox(scope, edit.box);
		// Wrapped differently now, it is still the page's only field of that name.
		const named = from.name && !same(placed) ? [...scope.querySelectorAll(from.localName)].filter(same) : [];
		const to = same(placed) ? placed : named.length === 1 ? named[0]! : undefined;
		if (!to) continue;
		choose(to, choiceOf(from));
		if (from.selectionStart != null)
			to.setSelectionRange(from.selectionStart, from.selectionEnd, from.selectionDirection!);
		edit.field = to;
	}
}

// A kept control shows what the server rendered for the next page, as a landing would.
function resetControl(element: Element): void {
	const name = element.localName;
	if (name === 'input') {
		const input = element as HTMLInputElement;
		if (input.checked !== input.defaultChecked) input.checked = input.defaultChecked;
		if (input.value !== input.defaultValue) input.value = input.defaultValue;
	} else if (name === 'textarea') {
		const area = element as HTMLTextAreaElement;
		if (area.value !== area.defaultValue) area.value = area.defaultValue;
	} else if (name === 'option') {
		const option = element as HTMLOptionElement;
		if (option.selected !== option.defaultSelected) option.selected = option.defaultSelected;
	}
}

// A kept node takes the next page's classes in one step: a CSS transition between two pages' styles shows as morphing.
// Transitions stay off until the frame after the swap has computed its styles; turning them on then starts none.
// Transitions the swap starts are cancelled before each of its first frames paints; a sheet turning them off restyles the whole document twice.
function withoutTransitions(d: Document, running: ReadonlySet<Animation> | undefined): () => void {
	const w = d.defaultView as Window & typeof globalThis;
	if (running) {
		const beforePaint = (frames: number) => {
			const observer = new w.ResizeObserver(() => {
				observer.disconnect();
				for (const animation of d.getAnimations())
					if (!running.has(animation) && animation instanceof w.CSSTransition)
						animation.cancel();
				if (frames > 1) w.requestAnimationFrame(() => beforePaint(frames - 1));
			});
			observer.observe(d.documentElement);
		};
		return () => beforePaint(3);
	}
	const sheet = new w.CSSStyleSheet();
	sheet.replaceSync('*,*::before,*::after{transition:none!important}');
	d.adoptedStyleSheets = [...d.adoptedStyleSheets, sheet];
	return () =>
		w.requestAnimationFrame(() =>
			w.requestAnimationFrame(() => {
				d.adoptedStyleSheets = d.adoptedStyleSheets.filter((own) => own !== sheet);
			}),
		);
}

// Drops the leaving page's runtime state (the framework names its own `__m*`) and gives each container a new page lifetime.
function forgetRuntimeState(root: Element, kept: string): void {
	const forget = (node: Node) => {
		for (const key of Object.keys(node))
			if (key.startsWith('__m') && key !== kept)
				delete (node as unknown as Record<string, unknown>)[key];
		if (isContainer(node)) (node as unknown as Record<string, unknown>).__mL = {};
	};
	forget(root);
	const walker = root.ownerDocument.createTreeWalker(root, 129);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) forget(node);
}

// Read before the head merge writes: once a hidden arriving sheet is in the head, WebKit restyles the whole leaving page for any read.
type LeavingPage = {
	readonly x: number;
	readonly y: number;
	readonly boxes: readonly (readonly [element: Element, top: number, left: number])[];
	readonly running: ReadonlySet<Animation> | undefined;
};

function readLeavingPage(d: Document, scrolled: ReadonlySet<Element>, scope: Element): LeavingPage {
	const w = d.defaultView as Window & typeof globalThis;
	const boxes: [Element, number, number][] = [];
	for (const element of scrolled) {
		if (!element.isConnected || !scope.contains(element)) continue;
		const top = element.scrollTop;
		const left = element.scrollLeft;
		if (top || left) boxes.push([element, top, left]);
	}
	return {
		x: w.scrollX,
		y: w.scrollY,
		boxes,
		running:
			w.ResizeObserver && w.CSSTransition && d.getAnimations
				? new Set(d.getAnimations())
				: undefined,
	};
}

// Scrolled boxes (a sidebar) keep their offset when the same box is there after the swap:
// at its old place in the tree, or else by its id when the next page wraps it differently.
type ScrolledBox = {
	readonly element: Element;
	readonly path: string | undefined;
	readonly id: string;
	readonly kind: string;
	readonly top: number;
	readonly left: number;
};

const boxKind = (element: Element) =>
	`${element.localName}#${element.id}.${element.getAttribute('class') ?? ''}[${element.getAttribute('aria-label') ?? ''}]`;

function elementPath(root: Element, element: Element): string | undefined {
	const steps: string[] = [];
	for (let node: Element | null = element; node && node !== root; node = node.parentElement) {
		const parent: Element | null = node.parentElement;
		if (!parent) return undefined;
		steps.push(`${[...parent.children].indexOf(node)}${node.localName}`);
	}
	return steps.reverse().join('/');
}

function elementAt(root: Element, path: string): Element | undefined {
	let node: Element | undefined = root;
	for (const step of path ? path.split('/') : []) {
		const index = Number.parseInt(step, 10);
		const child: Element | undefined = node?.children[index];
		if (!child || `${index}${child.localName}` !== step) return undefined;
		node = child;
	}
	return node;
}

const boxOf = (root: Element, element: Element, top = 0, left = 0): ScrolledBox => ({
	element,
	path: elementPath(root, element),
	id: element.id,
	kind: boxKind(element),
	top,
	left,
});

function sameBox(root: Element, box: ScrolledBox): Element | undefined {
	const placed = box.path === undefined ? undefined : elementAt(root, box.path);
	if (placed) return placed;
	const named = box.id ? root.ownerDocument.getElementById(box.id) : null;
	return named && root.contains(named) && boxKind(named) === box.kind ? named : undefined;
}

type HeldStream = {
	readonly reader: ReadableStreamDefaultReader<Uint8Array>;
	readonly ended: boolean;
};

// Reads ahead until the stream ends or `ms` pass, if given, then hands back a reader that replays what it read.
function holdStream(
	reader: ReadableStreamDefaultReader<Uint8Array>,
	ms: number | undefined,
	w: Window,
): Promise<HeldStream> {
	const chunks: Uint8Array[] = [];
	let ended = false;
	let failure: { readonly error: unknown } | undefined;
	let wake = () => {};
	const replay = {
		read: async () => {
			while (!chunks.length && !ended) await new Promise<void>((done) => (wake = done));
			if (chunks.length) return { done: false, value: chunks.shift()! };
			if (failure) throw failure.error;
			return { done: true, value: undefined };
		},
		cancel: (reason?: unknown) => reader.cancel(reason),
	} as ReadableStreamDefaultReader<Uint8Array>;
	return new Promise((resolve) => {
		const timer =
			ms === undefined
				? undefined
				: w.setTimeout(() => resolve({ reader: replay, ended: false }), Math.max(0, ms));
		void (async () => {
			try {
				for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
					chunks.push(chunk.value);
					wake();
				}
			} catch (error) {
				failure = { error };
			}
			ended = true;
			wake();
			w.clearTimeout(timer);
			resolve({ reader: replay, ended: true });
		})();
	});
}

// Streamed @pending arms arrive after the region, one delimited piece each, and run exactly as on a landing.
async function streamAppends(
	d: Document,
	state: FragmentNavigationState,
	fetched: FragmentFetched,
	end: Node,
	signal: AbortSignal,
	arrived: boolean,
): Promise<string | undefined> {
	const marker = state.config.appendMarker;
	const decoder = new TextDecoder();
	let text = fetched.tail;
	let all = fetched.tail;
	const insert = (piece: string) => {
		const parent = end.parentNode;
		if (signal.aborted || !piece.trim() || !parent) return;
		const range = d.createRange();
		range.selectNodeContents(parent);
		parent.insertBefore(range.createContextualFragment(piece), end);
	};
	const flush = (final: boolean) => {
		const pieces = text.split(marker);
		text = final ? '' : pieces.pop()!;
		for (const piece of pieces) insert(piece);
	};
	if (fetched.rest) {
		flush(false);
		for (;;) {
			const chunk = await fetched.rest.read();
			if (signal.aborted) {
				void fetched.rest.cancel().catch(() => {});
				break;
			}
			if (chunk.done) break;
			const decoded = decoder.decode(chunk.value, { stream: true });
			text += decoded;
			all += decoded;
			flush(false);
		}
	}
	flush(true);
	// Arms that all arrived before the swap commit in its task, so @pending never paints.
	if (arrived && !signal.aborted)
		(d.defaultView as unknown as Record<string, { flush?: () => void } | undefined>)[
			state.config.streamExecutorGlobal
		]?.flush?.();
	if ((end as Comment).data !== state.config.pageEndComment) end.parentNode?.removeChild(end);
	return signal.aborted ? undefined : all;
}

export async function navigate(
	d: Document,
	url: URL,
	mode: 'push' | 'replace' | 'traverse',
	scroll: FragmentScroll,
	stops?: number,
	askedAt?: number,
	written?: FragmentWritten,
	// The page the click asked for while this module was on its way.
	asked?: FragmentPrefetch,
): Promise<void> {
	const state = (d as FragmentHost).__marklessFragmentNav;
	const w = d.defaultView;
	if (!state || !w) return;
	containerAttribute = state.config.containerAttributes[0];
	keepAttributes = state.config.keepAttributes ?? ['', '', '', '', ''];
	const session = sessionFor(d);
	const id = ++session.navigation;
	const stale = () => id !== session.navigation || (mode !== 'traverse' && stops !== state.stops);
	if (stale()) return asked?.abort();
	const fallback = (href: string) => {
		if (mode === 'traverse') w.location.reload();
		else if (mode === 'replace') w.location.replace(href);
		else state.leave(href, written);
	};
	// The page's inline script built this state for another framework version: the destination loads as a document once.
	if (state.config.stateShape !== FRAGMENT_STATE_SHAPE) return fallback(url.href);
	// Development: code this tab loaded before a page edit cannot resume a page rendered after it.
	const devStaleCode = state.config.devStaleCode;
	if (devStaleCode && (d as unknown as Record<string, (() => boolean) | undefined>)[devStaleCode]?.())
		return fallback(url.href);
	const started = w.performance.now();
	const pressed = d.activeElement;
	const same = mode !== 'traverse' && pageKey(url) === state.shown;
	const ahead = __MARKLESS_ROUTER_LINK_INTENT__ && state.prefetches.get(pageKey(url));
	const restored =
		mode === 'traverse' &&
		(state.visited.has(pageKey(url)) || state.landing?.[0] === pageKey(url) || (!!ahead && !state.fresh(ahead, started)));
	let taken = take(state, url, mode === 'traverse', askedAt ?? started, asked);
	// The next page is served with shared() defaults; once a runtime has bound an instance it takes the
	// live values before it is shown. A document whose instances hold no values swaps in this task.
	const [sharedProperty, resumeAttribute] = state.config.sharedInstances;
	const sharedSwap = [d, d.querySelector(`[${containerAttribute}]`)].some((place) =>
		Object.values(
			(place as { [key: string]: { instances?: Record<string, { shape?: string }> } } | null)?.[
				sharedProperty
			]?.instances ?? {},
		).some((instance) => instance.shape),
	)
		? import('@markless/web/shared-swap')
		: undefined;
	sharedSwap?.catch(() => {});
	// A kept part with state hands its live values to the next page's instance, which only the swap binder knows how to read.
	const [keepAttribute, , , instanceAttribute] = state.config.keepAttributes;
	keptSwap = undefined;
	const keptSwapping =
		instanceAttribute && d.querySelector(`[${instanceAttribute}]`)
			? import('@markless/web/kept-swap')
			: undefined;
	keptSwapping?.catch(() => {});
	let fetched!: FragmentFetched;
	// A later click won before this page swapped in: its answer, parsed again from its text, waits for the next link to it.
	const abandon = () => {
		const key = pageKey(url);
		const copy = fetched;
		const other = state.prefetches.get(key);
		if (!copy || same || (other && other.phase > 1) || !state.fresh(taken, w.performance.now()))
			return taken.abort();
		other?.abort();
		state.prefetches.set(key, {
			...taken,
			phase: 2,
			result: Promise.resolve().then(() => ({
				...state.parse(copy.url, copy.prefix + state.config.regionEndMarker + copy.tail),
				rest: copy.rest,
			})),
			want() {},
			abort: () => void copy.rest?.cancel().catch(() => {}),
		});
	};
	for (let again = false; ; again = true) {
		try {
			fetched = await taken.result;
		} catch {
			// Leaving the document aborts the fetch a few ms before pagehide, which makes this navigation stale.
			w.setTimeout(() => stale() || fallback(url.href), state.config.pendingDeadlineMs);
			return;
		}
		if (stale()) return abandon();
		// A write since the fetch began may change the page: fetch it once more, never in a loop.
		if (again || taken.writes === state.writes) break;
		abandon();
		taken = state.request(url, false);
	}
	let arrived = !fetched.rest;
	if (fetched.rest) {
		const held = await holdStream(
			fetched.rest,
			// The page shown again never gives way to its own @pending arms.
			same ? undefined : state.config.pendingDeadlineMs - (w.performance.now() - started),
			w,
		);
		arrived = held.ended;
		fetched = { ...fetched, rest: held.reader };
	}
	if (stale()) return abandon();
	const filling = fillScripts(d, fetched.doc, state.config);
	if (filling) {
		try {
			await filling;
		} catch {
			return fallback(url.href);
		}
		if (stale()) return abandon();
	}
	// A prefetch is shared by every link to the page, so the address takes the clicked link's #fragment.
	const landed = new URL(fetched.url);
	landed.hash = url.hash;
	const next = fetched.doc;
	const documentLoads = state.config.documentLoads;
	const incoming = documentLoads ? next.body : regionOf(state, next);
	const outgoing = documentLoads ? d.body : regionOf(state, d);
	const scope = documentLoads && !isContainer(d.body) ? d.body : outgoing?.parentElement;
	if (!incoming || !outgoing || !scope) {
		fallback(landed.href);
		return;
	}
	// The destination shows once its own code has arrived, so its first interaction never waits on a fetch.
	const code = [...next.head.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].map(
		(link) => state.arriving.get(new URL(link.getAttribute('href') ?? '', d.baseURI).href),
	);
	for (const item of state.routes[url.pathname] ?? [])
		code.push(
			state.arriving.get(
				new URL(typeof item === 'string' ? item : item.href, d.baseURI).href,
			),
		);
	const ranFiles = filesRan(d);
	const leaving = { key: state.shown, name: pageName(d) };
	let leavingPage: LeavingPage | undefined = readLeavingPage(d, state.scrolled, scope);
	// A scroll before the swap moves what was read, so the swap reads it again.
	const moved = () => (leavingPage = undefined);
	w.addEventListener('scroll', moved, { capture: true, passive: true, once: true });
	const head = await mergeHead(
		d,
		next,
		state.config.stylesheetKeyAttribute,
		state.config.swapDeadlineMs,
	);
	// The leaving page retires once it has handled the events it received, so a late handler writes before the carry reads.
	await Promise.race([
		Promise.all([...code, handled(state, outgoing)]),
		new Promise((resolve) => w.setTimeout(resolve, state.config.swapDeadlineMs)),
	]);
	if (stale()) return abandon();
	let wakeShared: (() => void) | undefined;
	if (sharedSwap) {
		try {
			wakeShared = await (
				await sharedSwap
			).bindSharedSwap({ document: d, outgoing, incoming, containerAttribute, resumeAttribute });
		} catch (error) {
			reportAsync(error);
		}
		if (stale()) return abandon();
	}
	let adoptKept: import('@markless/web/kept-swap').KeptCarry | undefined;
	const swapping = await keptSwapping?.catch(() => undefined);
	if (stale()) return abandon();
	keptSwap = swapping;
	const pairs = keptSwap ? keptPairs(outgoing, incoming, keepAttribute, instanceAttribute) : [];
	if (keptSwap && pairs.length > 0) {
		try {
			for (let tries = 0; tries < 3; tries++) {
				adoptKept?.restore();
				adoptKept = await keptSwap.carryKeptParts({
					outgoing,
					incoming,
					containerAttribute,
					resumeAttribute,
					pairs,
				});
				if (stale()) return abandon();
				if (!adoptKept?.moved()) break;
			}
		} catch (error) {
			reportAsync(error);
		}
		if (stale()) return abandon();
		keptSwap = swapping;
	}
	const samePath = new URL(leaving.key, landed).pathname === landed.pathname;
	const edits: Edit[] = [];
	let restore = scroll;
	let region!: Element;
	let end!: Comment;
	let scripts: Element[] = [];
	const commit = (): boolean => {
		if (stale()) return false;
		w.removeEventListener('scroll', moved, true);
		const read = leavingPage ?? readLeavingPage(d, state.scrolled, scope);
		if (mode === 'traverse') {
			const key = (typeof scroll === 'object' ? scroll.id : undefined) ?? LANDING_ENTRY;
			const saved = session.positions.get(key);
			if (saved) restore = saved;
			session.current = key;
		} else {
			const leaving = written
				? written.from
				: (w.history.state as FragmentHistoryState)?.__marklessFragment?.id;
			session.positions.set(session.current ?? leaving ?? LANDING_ENTRY, { x: read.x, y: read.y });
			w.history.scrollRestoration = 'manual';
			const entry = { __marklessFragment: { id: (session.current = written?.id ?? entryId()), x: 0, y: 0 } };
			// An entry the click wrote changes only to take the address the page landed at, as after a redirect.
			if (mode === 'push' && !written) w.history.pushState(entry, '', landed.href);
			else if (
				!written ||
				landed.href !== w.location.href ||
				(w.history.state as FragmentHistoryState)?.__marklessFragment?.waiting
			)
				w.history.replaceState(entry, '', landed.href);
		}
		// The leaving page keeps its stream until now: closed early, its unanswered @try runs the recipe in the browser.
		session.streaming?.abort();
		const settle =
			samePath
				? () => {}
				: withoutTransitions(d, read.running);
		const offsets: ScrolledBox[] = [];
		for (const [element, top, left] of read.boxes)
			if (element.isConnected && scope.contains(element))
				offsets.push(boxOf(scope, element, top, left));
		state.scrolled.clear();
		retire(state, outgoing);
		forgetRuntimeState(outgoing, sharedProperty);
		(w as unknown as Record<string, unknown>)[state.config.streamExecutorGlobal] = undefined;
		for (const element of d.querySelectorAll(state.config.streamedArmSelector))
			element.remove();
		state.shown = pageKey(new URL(w.location.href));
		const wholeBody = documentLoads && !isContainer(d.body);
		const leavingEnd = wholeBody ? undefined : pageEnd(outgoing, state.config.pageEndComment);
		const ranges: MorphRange[] = [];
		if (leavingEnd) {
			const arrivingEnd = pageEnd(incoming, state.config.pageEndComment) ?? null;
			const arrivingStart = pageStart(incoming, state.config.pageStartComment);
			let leavingStart = pageStart(outgoing, state.config.pageStartComment);
			if (!leavingStart && arrivingStart)
				leavingStart = outgoing.insertBefore(
					d.createComment(state.config.pageStartComment),
					outgoing.firstChild,
				);
			ranges.push([
				outgoing,
				leavingStart ? leavingStart.nextSibling : outgoing.firstChild,
				leavingEnd,
				nodesBetween(incoming, arrivingStart, arrivingEnd),
				true,
			]);
			// The document's own nodes around the page stay; a document app morphs them to its next shell.
			if (documentLoads) {
				ranges.push([
					outgoing,
					leavingEnd.nextSibling,
					null,
					arrivingEnd ? nodesBetween(incoming, arrivingEnd, null) : [],
					false,
				]);
				if (leavingStart)
					ranges.push([
						outgoing,
						outgoing.firstChild,
						leavingStart,
						arrivingStart ? nodesBetween(incoming, undefined, arrivingStart) : [],
						false,
					]);
			}
		} else
			ranges.push([
				outgoing,
				outgoing.firstChild,
				null,
				Array.from(incoming.childNodes),
				!wholeBody,
			]);
		// Removing the focused element mid-swap forces a style recalculation of the half-built page; on a clean document a blur costs nothing.
		const focused = d.activeElement as HTMLElement | null;
		if (focused && ranges.some((range) => morphDrops(range, focused))) focused.blur();
		if (documentLoads) syncHtmlAttributes(d, next, state.config.servedHtmlAttributesProperty);
		const own = state.config.containerAttributes;
		if (wholeBody) syncBodyAttributes(d, next.body, state.config.servedBodyAttributesProperty);
		else if (outgoing === d.body)
			syncBodyAttributes(d, incoming, state.config.servedBodyAttributesProperty, own);
		else syncHostAttributes(d, outgoing, incoming, own);
		const fresh: Element[] = [];
		region = outgoing;
		edited = samePath ? (d as unknown as Record<string, Set<EventTarget> | undefined>)[state.config.editedProperty] : undefined;
		for (const field of (edited ?? []) as Iterable<Element>)
			if (scope.contains(field)) edits.push({ field, box: boxOf(scope, field), choice: choiceOf(field) });
		for (const [parent, cursor, stop, nodes, page] of ranges)
			morphRange(d, parent, cursor, stop, nodes, fresh, page);
		for (const field of autofocused.splice(0)) field.setAttribute('autofocus', '');
		edited = undefined;
		// Resetting its neighbours, or new options, may have moved a choice the swap left alone.
		for (const { field, choice } of edits) if (field.isConnected) choose(field, choice);
		carryEdits(scope, edits);
		const container = isContainer(outgoing)
			? outgoing
			: outgoing.querySelector(`[${containerAttribute}]`);
		if (adoptKept && container) adoptKept.install(container);
		if (leavingEnd) end = leavingEnd;
		else if (wholeBody) region.append((end = d.createComment('')));
		else outgoing.after((end = d.createComment('')));
		scripts = fresh.flatMap(scriptsIn);
		// Before any box scrolls: scrolling lays out the page, which must already have its own stylesheets.
		head.show();
		for (const element of head.stale) element.remove();
		// A box the swap kept still has its offset; scrolling it again would lay out the page before it paints.
		// 'instant': a `scroll-behavior: smooth` page would otherwise animate every landing.
		for (const box of offsets) {
			const kept = box.element.isConnected;
			const placed = kept ? box.element : sameBox(scope, box);
			if (!kept) placed?.scrollTo({ top: box.top, left: box.left, behavior: 'instant' });
			// No scroll event says so before the next navigation may need it.
			if (placed) state.scrolled.add(placed);
		}
		if (next.title && d.title !== next.title) d.title = next.title;
		settle();
		return true;
	};
	// A query-only navigation is the page changing its own state: a control its swap or a streamed arm replaced hands focus to the one at its place.
	const held = d.activeElement;
	const refocus: ScrolledBox | undefined =
		held && held !== d.body && scope.contains(held) && new URL(leaving.key, d.baseURI).pathname === url.pathname
			? boxOf(scope, held)
			: undefined;
	const focusBack = () => {
		if (!refocus || refocus.element.isConnected || id !== session.navigation) return;
		if (d.activeElement && d.activeElement !== d.body) return;
		const placed = sameBox(scope, refocus) as HTMLElement | undefined;
		if (placed && boxKind(placed) === refocus.kind) placed.focus({ preventScroll: true });
	};
	const committed = commit();
	if (!committed) return;
	if (restored)
		for (const container of [region, ...region.querySelectorAll(`[${containerAttribute}]`)])
			if (isContainer(container))
				(container as unknown as Record<string, unknown>)[state.config.reaskProperty] = true;
	const controller = new AbortController();
	session.streaming = controller;
	const host = d as unknown as Record<string, unknown>;
	const openKey = state.config.streamOpenProperty;
	const open = fetched.rest
		? new Promise<void>((done) => {
				controller.signal.addEventListener('abort', () => done(), { once: true });
			})
		: undefined;
	if (open) host[openKey] = open;
	else delete host[openKey];
	const ended = () => {
		if (open && host[openKey] === open) delete host[openKey];
		controller.abort();
	};
	const ran = runScripts(
		d,
		[...head.scripts, ...(scripts as HTMLScriptElement[])],
		ranFiles,
		() => id === session.navigation,
	);
	wakeShared?.();
	const active = d.activeElement as HTMLElement | null;
	if (active && active !== d.body && !region.contains(active)) active.blur?.();
	const autofocus = region.querySelector('[autofocus]') as HTMLElement | null;
	if (autofocus && !edits.some(({ box }) => box.element === held)) autofocus.focus();
	else focusBack();
	const target = mode === 'traverse' ? null : hashTarget(d, url);
	if (restore === 'reset') {
		if (target) target.scrollIntoView({ behavior: 'instant' });
		else w.scrollTo({ top: 0, left: 0, behavior: 'instant' });
	} else if (restore !== 'manual')
		w.scrollTo({ top: restore.y, left: restore.x, behavior: 'instant' });
	const focus = d.activeElement;
	if (
		mode !== 'traverse' &&
		!samePath &&
		// A link the layout keeps has done its work; any other control it keeps stays in use.
		(!focus || focus === d.body || (focus === pressed && focus.matches('a')))
	)
		startTabAt(d, target);
	if (state.shown !== leaving.key) announcePage(d, leaving.name);
	d.dispatchEvent(new CustomEvent(state.config.renderedEvent));
	state.rescan();
	const key = state.shown;
	const armsShown = () => {
		const arms = (w as unknown as Record<string, { idle?: (then: () => void) => void } | undefined>)[
			state.config.streamExecutorGlobal
		];
		const back = () => {
			if (id === session.navigation) carryEdits(scope, edits);
			focusBack();
		};
		if (arms?.idle) arms.idle(back);
		else back();
	};
	void streamAppends(d, state, fetched, end, controller.signal, arrived).then(
		(rest) => {
			ended();
			if (refocus || edits.length) armsShown();
			if (rest === undefined) return;
			state.visited.delete(key);
			const text = `${fetched.prefix}${state.config.regionEndMarker}${rest}`;
			state.visited.set(key, text);
			while (state.visited.size > 8) state.visited.delete(state.visited.keys().next().value!);
			if (__MARKLESS_ROUTER_LINK_INTENT__ && taken === ahead && state.fresh(taken, w.performance.now()))
				holdShown(state, taken, pageKey(url), fetched.url, text);
			const parsed = parsedVisits.get(state) ?? new Map<string, FragmentFetched>();
			parsedVisits.set(state, parsed);
			// Parsing runs no page code; done at idle, a Back to this page only swaps.
			const idle = () => {
				if (state.visited.get(key) === text)
					parsed.set(key, state.parse(fetched.url, text));
				for (const other of parsed.keys())
					if (!state.visited.has(other)) parsed.delete(other);
			};
			if (w.requestIdleCallback) w.requestIdleCallback(idle, { timeout: 2000 });
			else w.setTimeout(idle, 200);
		},
		(error: unknown) => {
			ended();
			reportAsync(error);
		},
	);
	await ran;
}

export function reread(d: Document): void {
	const state = (d as FragmentHost).__marklessFragmentNav;
	if (!state) return;
	const { reaskProperty, sharedInstances, containerAttributes } = state.config;
	const [, resumeAttribute] = sharedInstances;
	for (const element of d.querySelectorAll(`[${containerAttributes[0]}]`)) {
		const root = element as Element & Record<string, unknown>;
		// A runtime that started after the save was sent never heard it.
		const running = root[reaskProperty];
		if (typeof running === 'function') {
			running();
			continue;
		}
		const url = root.querySelector(`[${resumeAttribute}]`)?.getAttribute(resumeAttribute);
		if (!url) continue;
		root[reaskProperty] = true;
		root.__marklessDelegatedDispatch = true;
		void import(/* @vite-ignore */ new URL(url, d.baseURI).href)
			.then((module) => root.isConnected && module.resumeContainerEvent({ root, event: 0 }))
			.catch(reportAsync);
	}
}

function hashTarget(d: Document, url: URL): Element | null {
	try {
		return url.hash ? d.getElementById(decodeURIComponent(url.hash.slice(1))) : null;
	} catch {
		return null;
	}
}

/**
 * The next Tab starts at `place`, or at the top, as after a full load. Focus does not stay there: a screen reader
 * would read the place out beside the page's name. Only focusing something moves the start in every browser.
 */
function startTabAt(d: Document, place: Element | null): void {
	const mark = d.createElement('span');
	mark.tabIndex = -1;
	// Out of the flow, so the page around it keeps its layout.
	mark.style.position = 'fixed';
	if (place && place !== d.body && d.body.contains(place)) place.before(mark);
	else d.body.prepend(mark);
	mark.focus({ preventScroll: true });
	mark.remove();
}

// Tells screen readers which page a swap landed on, as Next.js's route announcer does.
// src/spa-navigation.ts carries a copy: one shared module would add a file to every navigation's fetches.
type Announcer = { readonly region: HTMLElement; timer?: number };
const ANNOUNCER = '__marklessRouteAnnouncer';

function pageName(d: Document): string {
	if (d.title) return d.title;
	const heading = d.querySelector?.('h1') as HTMLElement | null | undefined;
	return heading?.innerText || heading?.textContent || '';
}

function announcePage(d: Document, leftName: string): void {
	const body = d.body;
	const w = d.defaultView;
	if (!body || !w) return;
	const slot = d as unknown as Record<string, Announcer | undefined>;
	let announcer = slot[ANNOUNCER];
	// A pending announcement names the page being left.
	if (announcer) w.clearTimeout(announcer.timer);
	const name = pageName(d);
	if (!name || name === leftName) return;
	if (!announcer) {
		const host = d.createElement('markless-route-announcer');
		host.style.cssText = 'position:absolute';
		const region = d.createElement('div');
		region.setAttribute('aria-live', 'assertive');
		region.setAttribute('role', 'alert');
		region.style.cssText =
			'position:absolute;border:0;height:1px;margin:-1px;padding:0;width:1px;clip:rect(0 0 0 0);overflow:hidden;white-space:nowrap;word-wrap:normal';
		host.attachShadow({ mode: 'open' }).append(region);
		slot[ANNOUNCER] = announcer = { region };
	}
	const { region } = announcer;
	const host = (region.getRootNode() as ShadowRoot).host;
	if (host.isConnected) {
		region.textContent = name;
		return;
	}
	// Screen readers may skip text a live region is inserted with, so the text lands once the region is in place.
	region.textContent = '';
	body.append(host);
	announcer.timer = w.setTimeout(() => (region.textContent = name), 100);
}
