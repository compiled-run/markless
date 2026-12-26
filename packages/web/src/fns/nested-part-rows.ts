import type { RuntimeGraph, RuntimeGraphSubscription } from '@markless/runtime';
import { marklessThen, type Awaitable } from '../ssr-data/awaitable.ts';
import { wireNestedRepeats } from './nested-repeats.ts';

type Landing = () => unknown;

/** Nested lists of component rows: an outer row can land after its write ran every subscriber, so the lists it wires then run with that landing. */
export function wireNestedPartRows(
	...[input, host]: Parameters<typeof wireNestedRepeats>
): ReturnType<typeof wireNestedRepeats> {
	return wireNestedRepeats({ ...input, graph: landingGraph(input.graph) }, host);
}

function landingGraph(graph: RuntimeGraph): RuntimeGraph {
	let landing: Set<RuntimeGraphSubscription> | undefined;
	const land = async (commit: Landing): Promise<void> => {
		const outer = landing,
			wired = (landing = new Set<RuntimeGraphSubscription>());
		let landed: unknown;
		try {
			landed = commit();
		} finally {
			landing = outer;
		}
		await landed;
		for (const { run } of wired) {
			const entries = await run(undefined);
			if (typeof entries === 'function') await entries();
		}
	};
	const wrapped = {
		...graph,
		marklessPageGraph:
			(graph as { readonly marklessPageGraph?: RuntimeGraph }).marklessPageGraph ?? graph,
		subscribe(subscription: RuntimeGraphSubscription) {
			const landed = {
				...subscription,
				run: (value: unknown) =>
					marklessThen(subscription.run(value) as Awaitable<unknown>, (entries) =>
						typeof entries === 'function' ? () => land(entries as Landing) : entries,
					),
			} as RuntimeGraphSubscription;
			const wiredIn = landing?.add(landed),
				release = graph.subscribe(landed);
			return () => {
				wiredIn?.delete(landed);
				release();
			};
		},
	};
	return wrapped as RuntimeGraph;
}
