import { serializeRuntimeAsyncSnapshots, type ProtocolStatePayload } from '@markless/serializer';

/** One loaded value's answer as a page payload carries it: its key and value (or error) in payload form. */
export type LoadedAnswer = {
	readonly graphNodeId: string;
	readonly snapshot: NonNullable<ProtocolStatePayload['computed'][number]['snapshot']>;
};

export type Run = { readonly promise?: Promise<unknown>; readonly async?: boolean; readonly settled?: { readonly status: string } };

type ShownRecord = { readonly graphNodeId: string; readonly async?: boolean; readonly boundaryGate?: true };

/** Hands `onAnswers` the answers of the loaded values a render shows that have been fulfilled by now, in payload form. */
export function reportServedAnswers(
	runs: ReadonlyMap<string, Run>,
	records: ReadonlyArray<ShownRecord> | undefined,
	onAnswers: ((answers: LoadedAnswer[]) => void) | undefined,
): void {
	if (!onAnswers || runs.size === 0) return;
	const settled = (records ?? [])
		.filter(
			(record) =>
				record.async === true && !record.boundaryGate && runs.get(record.graphNodeId)?.settled?.status === 'fulfilled',
		)
		.map((record) => record.graphNodeId);
	onAnswers(
		serializeRuntimeAsyncSnapshots(
			settled.map((graphNodeId) => ({ graphNodeId, async: true, snapshot: runs.get(graphNodeId)!.settled }) as never),
		).map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! })),
	);
}
