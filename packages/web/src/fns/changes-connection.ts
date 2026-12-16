import type { AsyncComputedPlane } from '@markless/runtime';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import { nameSavesFor } from '../resume-return-reask.ts';
import { CHANGES_PATH } from './changes-protocol.ts';

type Graph = { readonly asyncPlane?: () => AsyncComputedPlane | undefined };
type Answer = { readonly graphNodeId: string; readonly snapshot: { readonly key?: unknown; readonly value?: unknown } };
type Message = { readonly at: string; readonly values?: readonly Answer[]; readonly load?: readonly string[] | 'all' };

const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];

/** Holds one connection while the page is shown and settles each value it is sent a new answer for; the call it returns closes it. */
export function followChanges(graph: Graph, shown: () => Iterable<string>, producedAt: string): () => void {
	const viewer = Math.random().toString(36).slice(2, 12);
	let at = producedAt;
	let source: EventSource | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
	let applying = Promise.resolve();
	nameSavesFor(viewer);

	const open = () => {
		clearTimeout(retry);
		if (source || document.hidden) return;
		const address = `${CHANGES_PATH}?page=${encodeURIComponent(location.pathname + location.search)}&viewer=${viewer}&at=${encodeURIComponent(at)}`;
		const opened = (source = new EventSource(address));
		opened.onmessage = (event) => {
			failures = 0;
			const message = JSON.parse(event.data) as Message;
			at = message.at;
			applying = applying.then(() => apply(graph, shown, message));
		};
		opened.onerror = () => {
			if (opened.readyState !== EventSource.CLOSED) return;
			close();
			retry = setTimeout(open, RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
		};
	};
	const close = () => {
		source?.close();
		source = undefined;
	};
	// A hidden page hears nothing; shown again, it reconnects with the count it last heard and is sent what differs.
	const visibility = () => (document.hidden ? close() : open());
	document.addEventListener('visibilitychange', visibility);
	open();
	return () => {
		document.removeEventListener('visibilitychange', visibility);
		clearTimeout(retry);
		close();
		nameSavesFor(undefined);
	};
}

async function apply(graph: Graph, shown: () => Iterable<string>, message: Message): Promise<void> {
	const plane = graph.asyncPlane?.();
	if (!plane) return;
	const load = new Set(message.load === 'all' ? shown() : (message.load ?? []));
	if (message.values?.length) {
		const { deserializeGraphValueForClient: decode } = await import('../../../serializer/src/value-decode-client-lazy.ts');
		for (const answer of message.values) {
			const key = await decode(answer.snapshot.key as SerializedGraphPayload);
			const value = await decode(answer.snapshot.value as SerializedGraphPayload);
			// A value the person keyed differently, or that the server's render did not show, loads again itself.
			if (!plane.answer?.(answer.graphNodeId, value, (held) => sameKey(held, key)) && plane.nodes.has(answer.graphNodeId))
				load.add(answer.graphNodeId);
		}
	}
	for (const graphNodeId of load) if (!plane.rerun(graphNodeId, true)) plane.rerun(graphNodeId);
}

function sameKey(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) return true;
	if (typeof left !== 'object' || typeof right !== 'object' || left === null || right === null) return false;
	if (left instanceof Date || right instanceof Date)
		return left instanceof Date && right instanceof Date && left.getTime() === right.getTime();
	if (left instanceof URL || right instanceof URL) return String(left) === String(right);
	if (Array.isArray(left) !== Array.isArray(right) || Object.getPrototypeOf(left) !== Object.getPrototypeOf(right)) return false;
	if (left instanceof Map || left instanceof Set) {
		const leftEntries = [...left.entries()];
		const rightEntries = [...(right as Map<unknown, unknown>).entries()];
		return leftEntries.length === rightEntries.length && leftEntries.every((entry, index) => sameKey(entry, rightEntries[index]));
	}
	const leftKeys = Object.keys(left);
	const rightKeys = Object.keys(right);
	return (
		leftKeys.length === rightKeys.length &&
		leftKeys.every((name) => sameKey((left as Record<string, unknown>)[name], (right as Record<string, unknown>)[name]))
	);
}
