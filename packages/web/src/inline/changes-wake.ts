import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	CHECK_HEADER,
	HELD_HEADER,
	ONLY_HEADER,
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

// What the page read, as its latest answers say: the tokens the whole page depends on and each value's.
type Known = {
	readonly k: string;
	readonly page: readonly string[];
	readonly values: ReadonlyMap<string, readonly string[]>;
	readonly check: number;
};

// An ask: every value (true), or only these.
type Asked = true | ReadonlySet<string>;

// Appended only to a page that shows loaded values. The document's connection says only that something changed; the
// page then asks for its loaded values again through an ordinary request of its own, with its own cookies, and wakes
// the runtime only when an answer differs from what it shows.
export function runInlineChangesWake(
	metaName: string,
	path: string,
	answersPrefix: string,
	heldHeader: string,
	onlyHeader: string,
	checkHeader: string,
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
	// A stamp's tokens replace those of the values it answers; the values an ask left out, and the page's own when the
	// answer carries none, keep theirs.
	const learn = (answer: ChangesStamp, asked: Asked): Known | undefined => {
		const { k, t } = answer;
		if (!k || !t || (asked !== true && known?.k !== k)) return undefined;
		const values = new Map(asked !== true ? known!.values : []);
		if (asked !== true) for (const id of asked) values.delete(id);
		for (const [id, at] of Object.entries(answer.n ?? {})) values.set(id, at.map((index) => t[index]!));
		const page = answer.g ? answer.g.map((index) => t[index]!) : asked === true ? t : known!.page;
		return { k, page, values, check: answer.c ?? 0 };
	};
	let version = stamp.v;
	let known = learn(stamp, true);
	let asking: Asked | undefined;
	let next: Asked | undefined;
	// The signals some value slept through since the page last asked for every value, which a check names.
	let slept: string[] = [];
	let checkedAt = Date.now();
	let heard = Promise.resolve();
	const blind = async (salt: string, token: string) => {
		const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}.${token}`)));
		let text = '';
		for (const byte of bytes.subarray(0, 9)) text += String.fromCharCode(byte);
		return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	};
	// The values a signal's write may have changed: every one when the page itself read what it touched.
	const touched = async (signal: ChangesSignal, from: Known): Promise<Asked> => {
		if (!globalThis.crypto?.subtle) return true;
		const sent = new Set(signal.t);
		const hit = new Set<string>();
		for (const token of new Set([...from.page, ...[...from.values.values()].flat()]))
			if (sent.has(await blind(signal.s!, token))) hit.add(token);
		if (from.page.some((token) => hit.has(token))) return true;
		// A value the stamp gave no tokens reads what the browser can change, or what its load could not say.
		const asked = new Set<string>();
		for (const id in held) if (from.values.get(id)?.some((token) => hit.has(token)) ?? true) asked.add(id);
		return asked;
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
	const ask = (what: Asked) => {
		next = next === true || what === true ? true : new Set([...(next ?? []), ...what]);
		if (!asking) void pull();
	};
	const page = {
		here: () => !handoff.ended && root.isConnected && location.pathname + location.search === address,
		hear: (signal: ChangesSignal) => {
			heard = heard.then(async () => {
				if (signal.v === version) return;
				const previous = version;
				version = signal.v;
				// A page that heard every signal since it was answered asks only for the values that read what this one names.
				let what: Asked =
					signal.t && signal.p === previous && known && signal.k === known.k ? await touched(signal, known) : true;
				// What an ask in flight read may be older than this write.
				if (what !== true && asking) what = asking === true ? true : new Set([...what, ...asking]);
				if (what === true) return ask(true);
				if (what.size > 0) ask(what);
				if (Object.keys(held).every((id) => what.has(id))) return;
				// Past 64 the server no longer keeps the writes, so the check would blame too few of them.
				if (slept.length <= 64) slept.push(signal.v);
				// A sampled check, and a long-interval backstop, ask for every value and name the writes slept through.
				if (Math.random() < known!.check || Date.now() - checkedAt > 900_000) ask(true);
			});
		},
	};
	// One ask in flight; signals that arrive meanwhile make one more ask once it lands.
	const pull = async (): Promise<void> => {
		if (!next || !page.here()) return;
		const what = (asking = next);
		next = undefined;
		// Only when the latest signal is one it slept through: else a value may differ from that signal's own write.
		const check = what === true && slept.at(-1) === version ? slept.join(',') : undefined;
		if (what === true) {
			slept = [];
			checkedAt = Date.now();
		}
		const holding: Record<string, string> = {};
		if (what !== true) for (const id of what) holding[id] = held[id] ?? '';
		try {
			const response = await fetch(answersPrefix + address, {
				headers: {
					[heldHeader]: JSON.stringify(what === true ? held : holding),
					...(what !== true && { [onlyHeader]: '1' }),
					...(check && { [checkHeader]: `${version} ${check}` }),
				},
				credentials: 'same-origin',
				cache: 'no-store',
				redirect: 'manual',
			});
			if (response.status === 200 && response.headers.get('content-type')?.startsWith('application/json')) {
				const text = await response.text();
				const answer = JSON.parse(text) as ChangesStamp & {
					readonly values?: unknown;
					readonly load?: unknown;
					readonly missed?: string;
				};
				Object.assign(held, answer.held);
				known = learn(answer, what);
				if (answer.values || answer.load) {
					if (handoff.deliver) handoff.deliver(text);
					else {
						handoff.queue.push(text);
						void wake();
					}
				}
				if (answer.missed) setTimeout(() => {
					throw new Error(answer.missed);
				});
				// A redirect, a refusal or an error is what a request for the page now answers: these values are no longer this viewer's.
			} else if (response.status === 204) known = undefined;
			else handoff.ended = true;
		} catch {
			known = undefined;
		}
		asking = undefined;
		if (next && page.here()) setTimeout(pull, 250);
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
	return `;(${wakes.changesWake})(${[
		CHANGES_META_NAME,
		CHANGES_PATH,
		ANSWERS_PATH_PREFIX,
		HELD_HEADER,
		ONLY_HEADER,
		CHECK_HEADER,
		resumeModuleUrl,
	]
		.map((value) => JSON.stringify(value ?? null))
		.join(',')},${wakes.moduleLoader});`;
}
