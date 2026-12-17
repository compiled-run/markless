import type { AsyncComputedPlane, RuntimeGraph, RuntimeGraphRead } from '@markless/runtime';
import type { SerializedGraphPayload } from '../../../serializer/src/value-decode-client.ts';
import { afterSaves } from '../resume-return-reask.ts';
import { CHANGES_HANDOFF_PROPERTY, type ChangesHandoff, type LoadsAnswer } from './changes-protocol.ts';

type Graph = {
	readonly asyncPlane?: () => AsyncComputedPlane | undefined;
	readonly read?: RuntimeGraphRead;
	readonly subscribe?: RuntimeGraph['subscribe'];
};
type Message = { readonly values?: ReadonlyArray<{ readonly graphNodeId: string; readonly value: unknown }>; readonly load?: readonly string[] };

/** Settles each answer the page's inline opener fetched, once the page is idle; the call it returns stops taking them. */
export function followWhenIdle(root: object, graph: Graph, shown: () => Iterable<string>): () => void {
	const handoff = (root as { [CHANGES_HANDOFF_PROPERTY]?: ChangesHandoff })[CHANGES_HANDOFF_PROPERTY];
	if (!handoff) return () => {};
	let stopped = false;
	let applying = Promise.resolve();
	// The server renders each value as this address serves it, so an answer fits only a value whose inputs are still those.
	const served = new Map<string, unknown>();
	const take = (answers: LoadsAnswer[]) => {
		if (stopped) return;
		const message: Message = {
			values: answers.filter((one) => !one.failed).map((one) => ({ graphNodeId: one.id, value: one.value })),
			load: answers.filter((one) => one.failed).map((one) => one.id),
		};
		// A page's own save reloads what it shows; an answer the save's signal fetched lands after that reload, not before.
		afterSaves(() => (applying = applying.then(() => apply(graph, served, message))));
	};
	// At idle, so answers that arrived before the runtime woke land after its blocks are wired to show them.
	const start = () => {
		if (stopped) return;
		const plane = graph.asyncPlane?.();
		if (graph.read)
			for (const graphNodeId of shown()) {
				const node = plane?.nodes.get(graphNodeId);
				if (node) served.set(graphNodeId, node.key(graph.read));
			}
		handoff.deliver = take;
		for (const answers of handoff.queue.splice(0)) take(answers);
	};
	if (typeof requestIdleCallback === 'function') requestIdleCallback(start);
	else setTimeout(start, 1);
	return () => {
		stopped = true;
		if (handoff.deliver === take) handoff.deliver = undefined;
	};
}

async function apply(graph: Graph, served: ReadonlyMap<string, unknown>, message: Message): Promise<void> {
	const plane = graph.asyncPlane?.();
	if (!plane) return;
	const load = new Set(message.load ?? []);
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
