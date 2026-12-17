import {
	CHANGES_META_NAME,
	CHANGES_PATH,
	LOADS_HELD_PARAM,
	LOADS_PATH_PREFIX,
	LOADS_SIGNAL_PARAM,
	type ChangesHandoff,
	type LoadsAnswer,
} from '../fns/changes-protocol.ts';
import type { InlineWakeSources } from './resumer.ts';

type Root = HTMLElement & {
	__mChanges?: ChangesHandoff;
	__mResume?: Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>;
	__marklessDelegatedDispatch?: boolean | string;
	__mReask?: unknown;
};

// Appended only to a page that shows loaded values. At idle it holds the signal connection; on a signal it asks for the
// page's loads as the page's own request, and wakes the runtime only when an answer differs from what the page holds.
export function runInlineChangesWake(
	metaName: string,
	path: string,
	loadsPrefix: string,
	heldParam: string,
	signalParam: string,
	resumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>,
): void {
	const root = (document.currentScript as HTMLScriptElement | null)?.closest<Root>('[data-async-container]');
	const meta = [...document.querySelectorAll(`meta[name="${metaName}"]`)].at(-1)?.getAttribute('content');
	if (!root || !meta || !resumeModuleUrl || typeof EventSource !== 'function' || root.__mChanges) return;
	const handoff: ChangesHandoff = (root.__mChanges = { queue: [] });
	// The answers it holds are this page's; a page the router swaps in asks for its own over the same connection.
	const page = location.pathname + location.search;
	let [at, held = ''] = meta.split(' ') as [string, string?];
	let wanted = at;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let fetching = false;
	let stopped = false;
	// One signal connection per document, however many pages the router swaps in: a browser allows six per host.
	const doc = document as Document & { __mSignals?: Signals };
	const signals = (doc.__mSignals ??= { hear: new Set() });
	const wake = async () => {
		if (typeof root.__mReask === 'function') return;
		root.__marklessDelegatedDispatch = true;
		const module = await (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		}));
		await module.resumeContainerEvent({ root, event: 0 });
	};
	const stop = () => {
		stopped = true;
		clearTimeout(timer);
		signals.hear.delete(hear);
		if (signals.hear.size === 0) {
			signals.source?.close();
			signals.source = undefined;
		}
	};
	// One fetch at a time: a signal heard while one runs is answered by one more fetch after it, for the newest signal.
	const ask = async () => {
		timer = undefined;
		if (fetching || stopped || wanted === at || document.hidden) return;
		fetching = true;
		const asked = wanted;
		try {
			const [path, search] = page.split('?') as [string, string?];
			const query = new URLSearchParams(search);
			query.set(heldParam, held);
			query.set(signalParam, asked);
			const answer = await fetch(`${loadsPrefix}${path}?${query}`, { redirect: 'manual', credentials: 'same-origin' });
			if (answer.status === 204) return void (at = asked);
			// A guard or a redirect answers as a fresh load of the page would, so nothing more is shown here; a server
			// failure waits for the next signal.
			if (answer.status !== 200) return void (answer.status < 500 && stop());
			const answers = (await answer.json()) as LoadsAnswer[];
			at = asked;
			held = answers.map((one) => one.digest).join('.');
			const changed = answers.filter((one) => 'value' in one || one.failed);
			if (changed.length === 0) return;
			if (handoff.deliver) handoff.deliver(changed);
			else {
				handoff.queue.push(changed);
				void wake();
			}
		} catch {
			// The next signal asks again.
		} finally {
			fetching = false;
			if (wanted !== at && !stopped) timer = setTimeout(ask, 0);
		}
	};
	function hear(signal: { readonly at: string; readonly spread: number }) {
		// A page the router swapped away, or left by a navigation, follows nothing more.
		if (!root!.isConnected || location.pathname + location.search !== page) return stop();
		wanted = signal.at;
		if (wanted === at || timer || fetching) return;
		timer = setTimeout(ask, Math.random() * signal.spread);
	}
	signals.hear.add(hear);
	const open = () => {
		if (signals.source || signals.hear.size === 0 || document.hidden) return;
		const source = (signals.source = new EventSource(path));
		source.onmessage = (event) => {
			const signal = JSON.parse(event.data) as { readonly at: string; readonly spread: number };
			for (const listener of signals.hear) listener(signal);
		};
	};
	// A hidden page holds no connection; shown again, it reconnects, hears the current signal and asks once if it moved.
	if (!signals.watching) {
		signals.watching = true;
		document.addEventListener('visibilitychange', () => {
			if (!document.hidden) return signals.open?.();
			signals.source?.close();
			signals.source = undefined;
		});
	}
	signals.open = open;
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

type Signals = {
	source?: EventSource;
	readonly hear: Set<(signal: { readonly at: string; readonly spread: number }) => void>;
	watching?: true;
	open?: () => void;
};

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${[CHANGES_META_NAME, CHANGES_PATH, LOADS_PATH_PREFIX, LOADS_HELD_PARAM, LOADS_SIGNAL_PARAM, resumeModuleUrl]
		.map((value) => JSON.stringify(value))
		.join(',')},${wakes.moduleLoader});`;
}
