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
	const meta = document.querySelector(`meta[name="${metaName}"]`)?.getAttribute('content');
	if (!root || !meta || !resumeModuleUrl || typeof EventSource !== 'function' || root.__mChanges) return;
	const handoff: ChangesHandoff = (root.__mChanges = { queue: [] });
	let [at, held = ''] = meta.split(' ') as [string, string?];
	let wanted = at;
	let source: EventSource | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let fetching = false;
	let stopped = false;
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
		source?.close();
		clearTimeout(timer);
		document.removeEventListener('visibilitychange', shown);
	};
	// One fetch at a time: a signal heard while one runs is answered by one more fetch after it, for the newest signal.
	const ask = async () => {
		timer = undefined;
		if (fetching || stopped || wanted === at || document.hidden) return;
		fetching = true;
		const asked = wanted;
		try {
			const query = new URLSearchParams(location.search);
			query.set(heldParam, held);
			query.set(signalParam, asked);
			const answer = await fetch(`${loadsPrefix}${location.pathname}?${query}`, { redirect: 'manual', credentials: 'same-origin' });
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
	const open = () => {
		if (source || stopped || document.hidden) return;
		source = new EventSource(path);
		source.onmessage = (event) => {
			const signal = JSON.parse(event.data) as { readonly at: string; readonly spread: number };
			wanted = signal.at;
			if (wanted === at || timer || fetching) return;
			timer = setTimeout(ask, Math.random() * signal.spread);
		};
	};
	// A hidden page holds no connection; shown again, it reconnects, hears the current signal and asks once if it moved.
	const shown = () => {
		if (!document.hidden) return open();
		source?.close();
		source = undefined;
	};
	document.addEventListener('visibilitychange', shown);
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${[CHANGES_META_NAME, CHANGES_PATH, LOADS_PATH_PREFIX, LOADS_HELD_PARAM, LOADS_SIGNAL_PARAM, resumeModuleUrl]
		.map((value) => JSON.stringify(value))
		.join(',')},${wakes.moduleLoader});`;
}
