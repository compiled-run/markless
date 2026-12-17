import {
	ANSWERS_NONE,
	ANSWERS_PARAM,
	CHANGES_LATE_PROPERTY,
	CHANGES_META_NAME,
	CHANGES_PATH,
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
	/** The connection dropped since its last message: a server restarting is met by every page at once, so asks spread wider. */
	lost?: true;
	watching?: true;
};

// Appended only to a page that shows loaded values. The document's connection says only that something changed; the
// page then asks for its loaded values again through an ordinary request for itself, with its own cookies, and wakes
// the runtime only when an answer differs from what it shows. It inlines the version rule of changes-protocol.ts.
export function runInlineChangesWake(
	metaName: string,
	path: string,
	param: string,
	none: string,
	lateProperty: string,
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
	const handoff: ChangesHandoff = (root.__mChanges = {
		viewer: line.viewer,
		queue: [],
		forget: (name) => void delete held[name],
	});
	// Values that settled after the head are stamped at the document's end, for this address and version only.
	(globalThis as Record<string, unknown>)[lateProperty] = (late: ChangesStamp) => {
		if (late.page === address && late.v === stamp.v) for (const name in late.held) held[name] ??= late.held[name]!;
	};
	const seconds = (version: string | undefined) => {
		const parsed = version ? parseInt(version, 36) : Number.NaN;
		return parsed === parsed ? parsed : Number.NEGATIVE_INFINITY;
	};
	// The version what the page shows was produced at, and the newest one it heard and has not yet been answered for.
	let at = seconds(stamp.v);
	let asking: string | undefined;
	let tokens = stamp.t;
	let key = stamp.k;
	let pulling = false;
	let again = false;
	let spread = 0;
	let waiting: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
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
	// One ask at a time, at a random moment within the spread the signal names and then when the page is idle, so a
	// server's open pages do not all ask at once; signals heard meanwhile make one more ask, at the newest version.
	const later = (wait: number) => {
		clearTimeout(waiting);
		waiting = setTimeout(() => {
			waiting = undefined;
			if (typeof requestIdleCallback === 'function') requestIdleCallback(() => void pull(), { timeout: 1000 });
			else void pull();
		}, wait);
	};
	const ask = () => {
		if (pulling) return void (again = true);
		// A retry after a failed ask gives way to a signal: the server is answering again.
		if (waiting === undefined || failures > 0) later(Math.random() * spread);
	};
	const page = {
		here: () => !handoff.ended && root.isConnected && location.pathname + location.search === address,
		hear: (signal: ChangesSignal) => {
			heard = heard.then(async () => {
				const next = seconds(signal.v);
				if (next <= at || (asking !== undefined && next <= seconds(asking))) return;
				// A page that is current up to the signal's previous version, and holds none of the data it names, keeps what it shows.
				if (
					!pulling &&
					waiting === undefined &&
					signal.t &&
					seconds(signal.p) <= at &&
					signal.k === key &&
					trusted() &&
					!(await touches(signal))
				)
					return void (at = next);
				asking = signal.v;
				spread = signal.w ?? 0;
				ask();
			});
		},
	};
	const pull = async (): Promise<void> => {
		if (pulling || !page.here()) return;
		pulling = true;
		again = false;
		const version = asking;
		const mark = handoff.asking?.();
		let retry = false;
		try {
			// Sorted, so every viewer holding the same answers asks for the same address.
			const names = Object.keys(held).sort();
			const digests = names.length
				? btoa(JSON.stringify(names.map((name) => [name, held[name]])))
						.replace(/\+/g, '-')
						.replace(/\//g, '_')
						.replace(/=+$/, '')
				: none;
			const response = await fetch(
				`${address}${address.includes('?') ? '&' : '?'}${param}=${version || none}.${digests}`,
				{ credentials: 'same-origin', cache: 'no-store', redirect: 'manual' },
			);
			if (response.status === 200 && response.headers.get('content-type')?.startsWith('application/json')) {
				const text = await response.text();
				const answer = JSON.parse(text) as ChangesStamp & { readonly values?: unknown; readonly load?: unknown };
				Object.assign(held, answer.held);
				tokens = answer.t;
				key = answer.k;
				// A shared cache's "nothing differs" is an empty answer, which leaves the page asleep like a 204.
				if (answer.values || answer.load)
					if (handoff.deliver) handoff.deliver(text, mark);
					else {
						handoff.queue.push({ data: text, mark });
						void wake();
					}
			} else if (response.status === 204) tokens = undefined;
			// A server error, an overloaded server or a dropped request passes: the page asks again after a while.
			else if (response.status >= 500 || response.status === 408 || response.status === 429) retry = true;
			// A redirect, a refusal or a missing page is what a request for the page now answers: these values are no longer this viewer's.
			else handoff.ended = true;
		} catch {
			retry = true;
		}
		if (retry) {
			tokens = undefined;
			failures++;
		} else {
			failures = 0;
			// What the page shows now is no older than the version it asked at.
			at = Math.max(at, seconds(version));
			if (asking === version) asking = undefined;
		}
		pulling = false;
		if (!page.here()) return;
		if (retry) later([1, 2, 4, 8, 16, 30][Math.min(failures - 1, 5)]! * 1000 * (0.5 + Math.random()));
		else if (again) later(Math.random() * spread);
	};
	const open = () => {
		clearTimeout(line.retry);
		for (const shown of line.pages) if (!shown.here()) line.pages.delete(shown);
		if (line.pages.size === 0) return close();
		if (line.source || document.hidden) return;
		const opened = (line.source = new EventSource(`${path}?viewer=${line.viewer}`));
		opened.onmessage = (event) => {
			line.failures = 0;
			let signal = (line.signal = JSON.parse(event.data) as ChangesSignal);
			if (line.lost) signal = { ...signal, w: Math.max(signal.w ?? 0, 2000) };
			line.lost = undefined;
			for (const shown of line.pages)
				if (shown.here()) shown.hear(signal);
				else line.pages.delete(shown);
			if (line.pages.size === 0) close();
		};
		opened.onerror = () => {
			line.lost = true;
			if (opened.readyState !== EventSource.CLOSED) return;
			if (line.source === opened) line.source = undefined;
			line.retry = setTimeout(open, [1, 2, 4, 8, 16, 30][Math.min(line.failures++, 5)]! * 1000 * (0.5 + Math.random()));
		};
	};
	if (!line.watching) {
		line.watching = true;
		document.addEventListener('visibilitychange', () => (document.hidden ? close() : open()));
	}
	line.pages.add(page);
	// A page that lands in place after the connection heard a version asks if that version is newer than its own.
	if (line.signal) page.hear({ v: line.signal.v, ...(line.signal.w !== undefined && { w: line.signal.w }) });
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${[CHANGES_META_NAME, CHANGES_PATH, ANSWERS_PARAM, ANSWERS_NONE, CHANGES_LATE_PROPERTY, resumeModuleUrl]
		.map((value) => JSON.stringify(value ?? null))
		.join(',')},${wakes.moduleLoader});`;
}
