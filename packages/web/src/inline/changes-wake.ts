import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	HELD_HEADER,
	type ChangesHandoff,
	type ChangesSignal,
	type ChangesStamp,
} from '../fns/changes-protocol.ts';
import type { InlineWakeSources } from './resumer.ts';

type Root = HTMLElement & {
	__mChanges?: ChangesHandoff;
	__mResume?: Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>;
	__marklessDelegatedDispatch?: boolean | string;
	__mReask?: unknown;
};

// One connection per document, whatever pages it shows in turn: the signal says nothing about any page.
type Line = {
	readonly viewer: string;
	readonly pages: Set<{ readonly here: () => boolean; readonly hear: (signal: ChangesSignal) => void }>;
	source?: EventSource;
	signal?: ChangesSignal;
	retry?: ReturnType<typeof setTimeout>;
	failures: number;
	watching?: true;
};

// Appended only to a page that shows loaded values. The document's connection says only that something changed; the
// page then asks for its loaded values again through an ordinary request of its own, with its own cookies, and wakes
// the runtime only when an answer differs from what it shows.
export function runInlineChangesWake(
	metaName: string,
	path: string,
	answersPrefix: string,
	heldHeader: string,
	resumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>,
): void {
	const root = (document.currentScript as HTMLScriptElement | null)?.closest<Root>('[data-async-container]');
	const content = document.querySelector(`meta[name="${metaName}"]`)?.getAttribute('content');
	if (!root || !content || !resumeModuleUrl || typeof EventSource !== 'function' || root.__mChanges) return;
	const stamp = JSON.parse(content) as ChangesStamp;
	const held: Record<string, string> = { ...stamp.held };
	const address = location.pathname + location.search;
	const line: Line = ((globalThis as { __mChangesLine?: Line }).__mChangesLine ??= {
		viewer: Math.random().toString(36).slice(2, 12),
		pages: new Set(),
		failures: 0,
	});
	const handoff: ChangesHandoff = (root.__mChanges = { viewer: line.viewer, queue: [] });
	let version = stamp.v;
	let tokens = stamp.t;
	let key = stamp.k;
	let pulling = false;
	let again = false;
	let heard = Promise.resolve();
	// The tokens stand for what the server read for the values it served; once the runtime wakes it may run a value on
	// other inputs, so from then on the page asks at every signal.
	const trusted = () => typeof root.__mReask !== 'function';
	const touches = async (signal: ChangesSignal) => {
		const subtle = globalThis.crypto?.subtle;
		if (!subtle || !tokens) return true;
		const sent = new Set(signal.t);
		for (const token of tokens) {
			const bytes = new Uint8Array(await subtle.digest('SHA-256', new TextEncoder().encode(`${signal.s}.${token}`)));
			let text = '';
			for (const byte of bytes.subarray(0, 9)) text += String.fromCharCode(byte);
			if (sent.has(btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''))) return true;
		}
		return false;
	};
	const wake = async () => {
		if (typeof root.__mReask === 'function') return;
		root.__marklessDelegatedDispatch = true;
		const module = await (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		}));
		await module.resumeContainerEvent({ root, event: 0 });
	};
	const close = () => {
		line.source?.close();
		line.source = undefined;
	};
	const page = {
		here: () => !handoff.ended && root.isConnected && location.pathname + location.search === address,
		hear: (signal: ChangesSignal) => {
			heard = heard.then(async () => {
				if (signal.v === version) return;
				const previous = version;
				version = signal.v;
				// A page that heard every signal since it was answered, and holds none of the data this one names, keeps what it shows.
				if (
					!pulling &&
					signal.t &&
					signal.p === previous &&
					signal.k === key &&
					trusted() &&
					!(await touches(signal))
				)
					return;
				void pull();
			});
		},
	};
	// One ask in flight; signals that arrive meanwhile make one more ask once it lands.
	const pull = async (): Promise<void> => {
		if (pulling) return void (again = true);
		if (!page.here()) return;
		pulling = true;
		again = false;
		try {
			const response = await fetch(answersPrefix + address, {
				headers: { [heldHeader]: JSON.stringify(held) },
				credentials: 'same-origin',
				cache: 'no-store',
				redirect: 'manual',
			});
			if (response.status === 200 && response.headers.get('content-type')?.startsWith('application/json')) {
				const text = await response.text();
				const answer = JSON.parse(text) as ChangesStamp & { readonly values?: unknown; readonly load?: unknown };
				Object.assign(held, answer.held);
				tokens = answer.t;
				key = answer.k;
				if (answer.values || answer.load) {
					if (handoff.deliver) handoff.deliver(text);
					else {
						handoff.queue.push(text);
						void wake();
					}
				}
				// A redirect, a refusal or an error is what a request for the page now answers: these values are no longer this viewer's.
			} else if (response.status === 204) tokens = undefined;
			else handoff.ended = true;
		} catch {
			tokens = undefined;
		}
		pulling = false;
		if (again && page.here()) setTimeout(pull, 250);
	};
	const open = () => {
		clearTimeout(line.retry);
		for (const shown of line.pages) if (!shown.here()) line.pages.delete(shown);
		if (line.pages.size === 0) return close();
		if (line.source || document.hidden) return;
		const opened = (line.source = new EventSource(`${path}?viewer=${line.viewer}`));
		opened.onmessage = (event) => {
			line.failures = 0;
			const signal = (line.signal = JSON.parse(event.data) as ChangesSignal);
			for (const shown of line.pages)
				if (shown.here()) shown.hear(signal);
				else line.pages.delete(shown);
			if (line.pages.size === 0) close();
		};
		opened.onerror = () => {
			if (opened.readyState !== EventSource.CLOSED) return;
			if (line.source === opened) line.source = undefined;
			line.retry = setTimeout(open, [1, 2, 4, 8, 16, 30][Math.min(line.failures++, 5)]! * 1000);
		};
	};
	if (!line.watching) {
		line.watching = true;
		document.addEventListener('visibilitychange', () => (document.hidden ? close() : open()));
	}
	line.pages.add(page);
	// A page that lands in place after the connection heard a version asks at once if its own is another.
	if (line.signal) page.hear({ v: line.signal.v });
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${[CHANGES_META_NAME, CHANGES_PATH, ANSWERS_PATH_PREFIX, HELD_HEADER, resumeModuleUrl]
		.map((value) => JSON.stringify(value ?? null))
		.join(',')},${wakes.moduleLoader});`;
}
