import type { AsyncComputedPlane, RuntimeGraph, RuntimeGraphRead } from '@markless/runtime';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import { nameSavesFor } from '../resume-return-reask.ts';
import { CHANGES_HANDOFF_PROPERTY, type ChangesHandoff } from './changes-protocol.ts';

type Graph = {
	readonly asyncPlane?: () => AsyncComputedPlane | undefined;
	readonly read?: RuntimeGraphRead;
	readonly subscribe?: RuntimeGraph['subscribe'];
};
type Answer = { readonly graphNodeId: string; readonly value: unknown };
type Message = { readonly values?: readonly Answer[]; readonly load?: readonly string[] | 'all' };

/** Once the page is idle, settles each loaded value the page's own ask brought a new answer for; the call it returns stops. */
export function followWhenIdle(root: object, graph: Graph, shown: () => Iterable<string>): () => void {
	const handoff = (root as { [CHANGES_HANDOFF_PROPERTY]?: ChangesHandoff })[CHANGES_HANDOFF_PROPERTY];
	if (!handoff || handoff.ended) return () => {};
	let stop: (() => void) | undefined;
	let stopped = false;
	// At idle, so answers that arrived before the runtime woke land after its blocks are wired to show them; the opener
	// keeps queueing until then, so nothing is dropped in between.
	const start = () => {
		if (!stopped) stop = followChanges(graph, shown, handoff);
	};
	if (typeof requestIdleCallback === 'function') requestIdleCallback(start);
	else setTimeout(start, 1);
	return () => {
		stopped = true;
		stop?.();
	};
}

/** The run number of each loaded value as an ask went out. */
type Runs = ReadonlyMap<string, number>;

function runsOf(plane: AsyncComputedPlane | undefined): Runs {
	const runs = new Map<string, number>();
	for (const [graphNodeId, node] of plane?.nodes ?? []) runs.set(graphNodeId, node.version);
	return runs;
}

/** Applies each answer the opener's asks bring, in order; the call it returns stops. */
export function followChanges(graph: Graph, shown: () => Iterable<string>, handoff: ChangesHandoff): () => void {
	let applying = Promise.resolve();
	// The ask runs each value as this address serves it, so an answer fits only a value whose inputs are still those.
	const served = new Map<string, unknown>();
	const plane = graph.asyncPlane?.();
	if (graph.read)
		for (const graphNodeId of shown()) {
			const node = plane?.nodes.get(graphNodeId);
			if (node) served.set(graphNodeId, node.key(graph.read));
		}
	// Asks sent before the runtime woke predate every load it starts.
	const woke = runsOf(plane);
	nameSavesFor(handoff.viewer);
	const hear = (data: string, mark?: unknown) => {
		const message = JSON.parse(data) as Message;
		const asked = mark instanceof Map ? (mark as Runs) : woke;
		applying = applying.then(() => apply(graph, shown, served, message, asked, handoff));
	};
	for (const { data, mark } of handoff.queue.splice(0)) hear(data, mark);
	handoff.deliver = hear;
	handoff.asking = () => runsOf(graph.asyncPlane?.());
	return () => {
		if (handoff.deliver === hear) handoff.deliver = undefined;
		handoff.asking = undefined;
		nameSavesFor(undefined);
	};
}

async function apply(
	graph: Graph,
	shown: () => Iterable<string>,
	served: ReadonlyMap<string, unknown>,
	message: Message,
	asked: Runs,
	handoff: ChangesHandoff,
): Promise<void> {
	const plane = graph.asyncPlane?.();
	if (!plane) return;
	const load = new Set(message.load === 'all' ? shown() : (message.load ?? []));
	if (message.values?.length) {
		const { deserializeGraphValueForClient: decode } = await import('../../../serializer/src/value-decode-client-lazy.ts');
		for (const answer of message.values) {
			const node = plane.nodes.get(answer.graphNodeId);
			// The page loaded this value again itself after the ask went out, so what it loads is no older than the answer.
			const before = asked.get(answer.graphNodeId);
			if (node && before !== undefined && node.version !== before && node.version !== node.answered) {
				handoff.forget?.(answer.graphNodeId);
				continue;
			}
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
