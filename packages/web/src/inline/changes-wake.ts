import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	ANSWERS_NONE,
	CHANGES_LATE_PROPERTY,
	CHANGES_PATH,
	type ChangesHandoff,
	type ChangesStamp,
} from '../fns/changes-protocol.ts';
import { PROTOCOL_STREAM_OPEN_PROPERTY } from '../../../serializer/src/protocol-stream-open.ts';
import type { InlineWakeSources } from './resumer.ts';
import { STREAM_TRAIN_IDLE_PROPERTY } from '../render-to-stream.ts';

type Root = HTMLElement & {
	__mChanges?: ChangesHandoff;
	__mResume?: Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>;
	__marklessDelegatedDispatch?: boolean | string;
	__mReask?: unknown;
};

// One connection per document, whatever pages it shows in turn: the signal says nothing about any page.
type Line = {
	readonly viewer: string;
	readonly pages: Set<{ readonly here: () => boolean; readonly hear: (version: string | undefined, at: number | undefined) => void }>;
	source?: EventSource;
	version?: string;
	at?: number;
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
	none: string,
	lateProperty: string,
	streamOpenProperty: string,
	trainIdleProperty: string,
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
	// Values that settled after the head are stamped at the document's end, for this address and version only.
	(globalThis as Record<string, unknown>)[lateProperty] = (late: ChangesStamp) => {
		if (late.page === address && late.v === stamp.v) for (const name in late.held) held[name] ??= late.held[name]!;
	};
	let version = stamp.v;
	let pulling = false;
	let again = false;
	const wake = async () => {
		if (typeof root.__mReask === 'function') return;
		// A streamed arm the reveal train still holds is adopted, not demanded again, once the train has left.
		const trainIdle = Reflect.get(document, trainIdleProperty) as ((run: () => void) => void) | undefined;
		if (trainIdle) await new Promise<void>((done) => trainIdle(done));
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
		hear: (next: string | undefined, at: number | undefined) => {
			if (next === version) return;
			version = next;
			// Another instance's hub has another version; it signalled nothing since this page was rendered, so nothing changed.
			if (at !== undefined && stamp.t !== undefined && at <= stamp.t) return;
			void pull();
		},
	};
	// One ask in flight; signals that arrive meanwhile make one more ask once it lands.
	const pull = async (): Promise<void> => {
		if (pulling) return void (again = true);
		if (!page.here()) return;
		pulling = true;
		again = false;
		try {
			// A page still streaming asks once its stream has ended: its late values are held by then, and no answer wakes it mid-stream.
			if (document.readyState === 'loading')
				await new Promise((done) => document.addEventListener('DOMContentLoaded', done, { once: true }));
			await (document as unknown as Record<string, Promise<void> | undefined>)[streamOpenProperty];
			if (!page.here()) return void (pulling = false);
			// Sorted, so every viewer holding the same answers asks for the same address.
			const names = Object.keys(held).sort();
			const digests = names.length
				? btoa(JSON.stringify(names.map((name) => [name, held[name]])))
						.replace(/\+/g, '-')
						.replace(/\//g, '_')
						.replace(/=+$/, '')
				: none;
			const response = await fetch(`${answersPrefix}/${version || none}/${digests}${address}`, {
				credentials: 'same-origin',
				cache: 'no-store',
				redirect: 'manual',
			});
			if (response.status === 200 && response.headers.get('content-type')?.startsWith('application/json')) {
				const text = await response.text();
				const answered = JSON.parse(text) as ChangesStamp & { readonly values?: unknown; readonly load?: unknown };
				Object.assign(held, answered.held);
				// A shared cache's "nothing differs" is an empty answer, which leaves the page asleep like a 204.
				if (answered.values || answered.load)
					if (handoff.deliver) handoff.deliver(text);
					else {
						handoff.queue.push(text);
						void wake();
					}
				// A redirect or a refusal means this viewer's session ended: the page stops following and stays as it is, never reloading.
			} else if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 500)) {
				handoff.ended = true;
				line.pages.delete(page);
				if (line.pages.size === 0) close();
			}
		} catch {}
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
			const heard = JSON.parse(event.data) as { readonly v?: string; readonly at?: number };
			line.version = heard.v;
			line.at = heard.at;
			for (const shown of line.pages)
				if (shown.here()) shown.hear(line.version, line.at);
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
	if (line.version !== undefined) page.hear(line.version, line.at);
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${[CHANGES_META_NAME, CHANGES_PATH, ANSWERS_PATH_PREFIX, ANSWERS_NONE, CHANGES_LATE_PROPERTY, PROTOCOL_STREAM_OPEN_PROPERTY, STREAM_TRAIN_IDLE_PROPERTY, resumeModuleUrl]
		.map((value) => JSON.stringify(value ?? null))
		.join(',')},${wakes.moduleLoader});`;
}
