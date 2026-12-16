import type { AsyncComputedPlane, RuntimeGraph, RuntimeGraphRead } from '@markless/runtime';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import { nameSavesFor } from '../resume-return-reask.ts';
import { CHANGES_HANDOFF_PROPERTY, CHANGES_META_NAME, CHANGES_PATH, type ChangesHandoff } from './changes-protocol.ts';

type Graph = {
	readonly asyncPlane?: () => AsyncComputedPlane | undefined;
	readonly read?: RuntimeGraphRead;
	readonly subscribe?: RuntimeGraph['subscribe'];
};
type Answer = { readonly graphNodeId: string; readonly value: unknown };
type Message = { readonly at: string; readonly values?: readonly Answer[]; readonly load?: readonly string[] | 'all' };

const RETRY_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000];

/** Takes over the page's inline connection, or opens one, once the page is idle; the call it returns closes it. */
export function followWhenIdle(root: object, graph: Graph, shown: () => Iterable<string>): () => void {
	const handoff = (root as { [CHANGES_HANDOFF_PROPERTY]?: ChangesHandoff })[CHANGES_HANDOFF_PROPERTY];
	const at = handoff?.at ?? document.querySelector(`meta[name="${CHANGES_META_NAME}"]`)?.getAttribute('content');
	if (!at || typeof EventSource !== 'function') return () => {};
	let stop: (() => void) | undefined;
	let stopped = false;
	// At idle, so answers that arrived before the runtime woke land after its blocks are wired to show them; the opener
	// keeps queueing until the connection is taken over here, so nothing is dropped in between.
	const start = () => {
		if (stopped) return;
		if (handoff) handoff.taken = true;
		stop = followChanges(graph, shown, handoff ?? { viewer: undefined, at, queue: [] });
	};
	if (typeof requestIdleCallback === 'function') requestIdleCallback(start);
	else setTimeout(start, 1);
	return () => {
		stopped = true;
		stop?.();
	};
}

/** Holds one connection while the page is shown and settles each value it is sent a new answer for; the call it returns closes it. */
export function followChanges(
	graph: Graph,
	shown: () => Iterable<string>,
	start: { source?: EventSource; readonly viewer: string | undefined; readonly at: string; readonly queue: readonly string[] },
): () => void {
	const viewer = start.viewer ?? Math.random().toString(36).slice(2, 12);
	let at = start.at;
	let source: EventSource | undefined;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let failures = 0;
	let applying = Promise.resolve();
	// The server checks each value as this address serves it, so an answer fits only a value whose inputs are still those.
	const served = new Map<string, unknown>();
	const plane = graph.asyncPlane?.();
	if (graph.read)
		for (const graphNodeId of shown()) {
			const node = plane?.nodes.get(graphNodeId);
			if (node) served.set(graphNodeId, node.key(graph.read));
		}
	nameSavesFor(viewer);

	const hear = (data: string) => {
		const message = JSON.parse(data) as Message;
		at = message.at;
		applying = applying.then(() => apply(graph, shown, served, message));
	};
	const listen = (opened: EventSource) => {
		source = opened;
		opened.onmessage = (event) => {
			failures = 0;
			hear(event.data);
		};
		opened.onerror = () => {
			if (opened.readyState !== EventSource.CLOSED) return;
			close();
			retry = setTimeout(open, RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
		};
		if (opened.readyState === EventSource.CLOSED) opened.onerror(new Event('error'));
	};
	const open = () => {
		clearTimeout(retry);
		if (source || document.hidden) return;
		listen(
			new EventSource(
				`${CHANGES_PATH}?page=${encodeURIComponent(location.pathname + location.search)}&viewer=${viewer}&at=${encodeURIComponent(at)}`,
			),
		);
	};
	const close = () => {
		source?.close();
		source = undefined;
	};
	// A hidden page hears nothing; shown again, it reconnects with the count it last heard and is sent what differs.
	const visibility = () => (document.hidden ? close() : open());
	document.addEventListener('visibilitychange', visibility);
	for (const data of start.queue) hear(data);
	if (start.source) listen(start.source);
	else open();
	return () => {
		document.removeEventListener('visibilitychange', visibility);
		clearTimeout(retry);
		close();
		nameSavesFor(undefined);
	};
}

async function apply(
	graph: Graph,
	shown: () => Iterable<string>,
	served: ReadonlyMap<string, unknown>,
	message: Message,
): Promise<void> {
	const plane = graph.asyncPlane?.();
	if (!plane) return;
	const load = new Set(message.load === 'all' ? shown() : (message.load ?? []));
	if (message.values?.length) {
		const { deserializeGraphValueForClient: decode } = await import('../../../serializer/src/value-decode-client-lazy.ts');
		for (const answer of message.values) {
			const value = await decode(answer.value as SerializedGraphPayload);
			const key = served.get(answer.graphNodeId);
			let inputsKept = false;
			const take = () =>
				served.has(answer.graphNodeId) &&
				plane.answer?.(answer.graphNodeId, value, (next) => (inputsKept = sameKey(next, key)));
			if (take()) continue;
			// A value still waiting for its first answer (one the page's own stream delivers) takes this one once it lands.
			if (inputsKept && plane.nodes.get(answer.graphNodeId)?.snapshot.status === 'pending' && graph.subscribe) {
				let landed = false;
				let stop: (() => void) | undefined;
				const settle = () => {
					if (landed || plane.nodes.get(answer.graphNodeId)?.snapshot.status === 'pending') return;
					landed = true;
					stop?.();
					take();
				};
				stop = graph.subscribe({ id: `markless:changes:${answer.graphNodeId}`, graphNodeId: answer.graphNodeId, run: settle });
				if (landed) stop();
				continue;
			}
			// A value the person keyed differently, or that was not shown when the page connected, loads again itself.
			if (plane.nodes.has(answer.graphNodeId)) load.add(answer.graphNodeId);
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
