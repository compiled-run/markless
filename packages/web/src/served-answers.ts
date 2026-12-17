import { serializeRuntimeAsyncSnapshots, type ProtocolStatePayload } from '@markless/serializer';

/** One loaded value's answer as a page payload carries it: its key and value (or error) in payload form. */
export type LoadedAnswer = {
	readonly graphNodeId: string;
	readonly snapshot: NonNullable<ProtocolStatePayload['computed'][number]['snapshot']>;
};

export type Run = { readonly promise?: Promise<unknown>; readonly async?: boolean; readonly settled?: { readonly status: string } };

type ShownRecord = { readonly graphNodeId: string; readonly async?: boolean; readonly boundaryGate?: true };

/** The answers a page render served, when every value it shows had settled before its shell went out; undefined otherwise. */
export function reportServedAnswers(
	runs: ReadonlyMap<string, Run>,
	records: ReadonlyArray<ShownRecord> | undefined,
	onAnswers: ((answers: LoadedAnswer[] | undefined) => void) | undefined,
): void {
	if (!onAnswers) return;
	const shown = (records ?? []).filter((record) => record.async === true && !record.boundaryGate).map((record) => record.graphNodeId);
	if (shown.some((graphNodeId) => !runs.get(graphNodeId)?.settled)) return onAnswers(undefined);
	onAnswers(
		serializeRuntimeAsyncSnapshots(
			shown.map((graphNodeId) => ({ graphNodeId, async: true, snapshot: runs.get(graphNodeId)!.settled }) as never),
		).map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! })),
	);
}
