import { serializeRuntimeAsyncSnapshots, type ProtocolStatePayload } from '@markless/serializer';

/** One loaded value's answer as a page payload carries it: its key and value (or error) in payload form. */
export type LoadedAnswer = {
	readonly graphNodeId: string;
	readonly snapshot: NonNullable<ProtocolStatePayload['computed'][number]['snapshot']>;
};

export type Run = { readonly promise?: Promise<unknown>; readonly async?: boolean; readonly settled?: { readonly status: string } };

type ShownRecord = { readonly graphNodeId: string; readonly async?: boolean; readonly boundaryGate?: true };

/**
 * Hands `onAnswers` the answers a page render served, once every run it started has settled: the same answers a check
 * of the page at that moment finds, so a page that connects is compared with what it holds and needs no check first.
 */
export function reportServedAnswers(
	runs: ReadonlyMap<string, Run>,
	records: ReadonlyArray<ShownRecord> | undefined,
	onAnswers: ((answers: LoadedAnswer[]) => void) | undefined,
): void {
	if (!onAnswers || runs.size === 0) return;
	const shown = (records ?? []).filter((record) => record.async === true && !record.boundaryGate).map((record) => record.graphNodeId);
	void Promise.all([...runs.values()].map((run) => run.promise)).then(() => {
		const settled = shown.filter((graphNodeId) => runs.get(graphNodeId)?.settled);
		if (settled.length !== shown.length) return;
		onAnswers(
			serializeRuntimeAsyncSnapshots(
				settled.map((graphNodeId) => ({ graphNodeId, async: true, snapshot: runs.get(graphNodeId)!.settled }) as never),
			).map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! })),
		);
	});
}
