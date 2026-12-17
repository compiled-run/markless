import {
	ANSWERS_PATH_PREFIX,
	CHANGES_META_NAME,
	CHANGES_PATH,
	HELD_HEADER,
	type ChangesHandoff,
	type ChangesStamp,
} from '../fns/changes-protocol.ts';
import type { InlineWakeSources } from './resumer.ts';

type Root = HTMLElement & {
	__mChanges?: ChangesHandoff;
	__mResume?: Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>;
	__marklessDelegatedDispatch?: boolean | string;
	__mReask?: unknown;
};

// Appended only to a page that shows loaded values. It holds a connection that says only that something changed; the
// page then asks for its loaded values again through an ordinary request of its own, with its own cookies, and wakes the
// runtime only when an answer differs from what it shows.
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
	const page = location.pathname + location.search;
	const handoff: ChangesHandoff = (root.__mChanges = { viewer: Math.random().toString(36).slice(2, 12), queue: [] });
	let version = stamp.v;
	let source: EventSource | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
	let pulling = false;
	let again = false;
	const wake = async () => {
		if (typeof root.__mReask === 'function') return;
		root.__marklessDelegatedDispatch = true;
		const module = await (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		}));
		await module.resumeContainerEvent({ root, event: 0 });
	};
	const end = () => {
		handoff.ended = true;
		clearTimeout(retry);
		source?.close();
		source = undefined;
		document.removeEventListener('visibilitychange', shown);
	};
	// One ask in flight; signals that arrive meanwhile make one more ask once it lands.
	const pull = async (): Promise<void> => {
		if (pulling) return void (again = true);
		if (location.pathname + location.search !== page) return end();
		pulling = true;
		again = false;
		try {
			const response = await fetch(answersPrefix + page, {
				headers: { [heldHeader]: JSON.stringify(held) },
				credentials: 'same-origin',
				cache: 'no-store',
				redirect: 'manual',
			});
			if (response.status === 200 && response.headers.get('content-type')?.startsWith('application/json')) {
				const text = await response.text();
				Object.assign(held, (JSON.parse(text) as ChangesStamp).held);
				if (handoff.deliver) handoff.deliver(text);
				else {
					handoff.queue.push(text);
					void wake();
				}
				// A redirect, a refusal or an error is what a request for the page now answers: these values are no longer this viewer's.
			} else if (response.status !== 204) end();
		} catch {}
		pulling = false;
		if (again && !handoff.ended) setTimeout(pull, 250);
	};
	const open = () => {
		clearTimeout(retry);
		if (handoff.ended || source || document.hidden) return;
		const opened = (source = new EventSource(`${path}?viewer=${handoff.viewer}`));
		opened.onmessage = (event) => {
			failures = 0;
			const message = JSON.parse(event.data) as { readonly v?: string };
			if (message.v === version) return;
			version = message.v;
			void pull();
		};
		opened.onerror = () => {
			if (opened.readyState !== EventSource.CLOSED) return;
			if (source === opened) source = undefined;
			retry = setTimeout(open, [1, 2, 4, 8, 16, 30][Math.min(failures++, 5)]! * 1000);
		};
	};
	const shown = () => {
		if (!document.hidden) return open();
		source?.close();
		source = undefined;
	};
	document.addEventListener('visibilitychange', shown);
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${[CHANGES_META_NAME, CHANGES_PATH, ANSWERS_PATH_PREFIX, HELD_HEADER, resumeModuleUrl]
		.map((value) => JSON.stringify(value ?? null))
		.join(',')},${wakes.moduleLoader});`;
}
