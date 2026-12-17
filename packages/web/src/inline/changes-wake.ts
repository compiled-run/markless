import { CHANGES_META_NAME, CHANGES_PATH, type ChangesHandoff } from '../fns/changes-protocol.ts';
import type { InlineWakeSources } from './resumer.ts';

type Root = HTMLElement & {
	__mChanges?: ChangesHandoff;
	__mResume?: Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>;
	__marklessDelegatedDispatch?: boolean | string;
	__mReask?: unknown;
};

// Appended only to a page that shows loaded values: at idle it opens the changes connection without waking the page,
// and wakes the runtime only when an answer or a failure arrives.
export function runInlineChangesWake(
	metaName: string,
	path: string,
	resumeModuleUrl: string | undefined,
	loadModule: (url: string) => Promise<{ resumeContainerEvent(input: { root: Element; event: 0 }): unknown }>,
): void {
	const root = (document.currentScript as HTMLScriptElement | null)?.closest<Root>('[data-async-container]');
	const at = document.querySelector(`meta[name="${metaName}"]`)?.getAttribute('content');
	if (!root || !at || !resumeModuleUrl || typeof EventSource !== 'function' || root.__mChanges) return;
	const handoff: ChangesHandoff = (root.__mChanges = { viewer: Math.random().toString(36).slice(2, 12), at, queue: [] });
	const wake = async () => {
		if (typeof root.__mReask === 'function') return;
		root.__marklessDelegatedDispatch = true;
		const module = await (root.__mResume ||= loadModule(resumeModuleUrl).catch((error) => {
			throw ((root.__mResume = undefined), error);
		}));
		await module.resumeContainerEvent({ root, event: 0 });
	};
	const open = () => {
		if (handoff.taken || handoff.source || document.hidden) return;
		const source = (handoff.source = new EventSource(
			`${path}?page=${encodeURIComponent(location.pathname + location.search)}&viewer=${handoff.viewer}&at=${encodeURIComponent(handoff.at)}`,
		));
		source.onmessage = (event) => {
			if (handoff.taken) return;
			const message = JSON.parse(event.data) as { readonly at: string; readonly values?: unknown; readonly load?: unknown };
			handoff.at = message.at;
			if (!message.values && !message.load) return;
			handoff.queue.push(event.data);
			void wake();
		};
		source.onerror = () => {
			if (!handoff.taken && source.readyState === EventSource.CLOSED) void wake();
		};
	};
	const shown = () => {
		if (handoff.taken) return document.removeEventListener('visibilitychange', shown);
		if (!document.hidden) return open();
		handoff.source?.close();
		handoff.source = undefined;
	};
	document.addEventListener('visibilitychange', shown);
	(globalThis.requestIdleCallback ?? setTimeout)(open);
}

export function createInlineChangesWakeSource(resumeModuleUrl: string | undefined, wakes: InlineWakeSources): string {
	return `;(${wakes.changesWake})(${JSON.stringify(CHANGES_META_NAME)},${JSON.stringify(CHANGES_PATH)},${JSON.stringify(resumeModuleUrl)},${wakes.moduleLoader});`;
}
