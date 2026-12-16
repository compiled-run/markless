import { serializeRuntimeAsyncSnapshots, type ProtocolStatePayload } from '@markless/serializer';
import { renderSsrOutput, storageRenderContext, type SsrRenderable } from './render-to-string.ts';

/** One loaded value's answer as a page payload carries it: its key and value (or error) in payload form. */
export type LoadedAnswer = {
	readonly graphNodeId: string;
	readonly snapshot: NonNullable<ProtocolStatePayload['computed'][number]['snapshot']>;
};

type Run = { readonly promise?: Promise<unknown>; readonly async?: boolean; readonly settled?: { readonly status: string } };

/**
 * Renders a page as a document request would and returns the settled answer of each async value it shows. When every
 * value in `needed` settled in the first pass, those answers are returned without the second pass that would reach
 * values only a settled answer reveals.
 */
export async function renderLoadedAnswers(
	component: SsrRenderable,
	options: { readonly props?: unknown; readonly cookie?: string | null; readonly needed?: ReadonlySet<string> },
): Promise<LoadedAnswer[]> {
	const runs = new Map<string, Run>();
	const storage = storageRenderContext(options.cookie);
	let output = await renderSsrOutput(component, options.props, { ...storage, streaming: { runs, prestart: true } });
	if (runs.size > 0) await Promise.all([...runs.values()].map((run) => run.promise));
	const { needed } = options;
	if (needed && needed.size > 0 && [...needed].every((graphNodeId) => runs.get(graphNodeId)?.settled))
		return serializeRuntimeAsyncSnapshots(
			[...needed].map((graphNodeId) => ({ graphNodeId, async: true, snapshot: runs.get(graphNodeId)!.settled }) as never),
		)
			.filter((record) => record.snapshot?.status === 'fulfilled' || record.snapshot?.status === 'rejected')
			.map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! }));
	if (runs.size > 0) {
		output = await renderSsrOutput(component, options.props, {
			...storage,
			streaming: { runs, deadline: new Promise<never>(() => {}) },
		});
	}
	const computed = serializeRuntimeAsyncSnapshots(
		(output.state?.computed ?? []).filter(
			// A @try's own gate is derived on the page from the values it shows, so it is never sent.
			(record) =>
				record.async === true &&
				!record.boundaryGate &&
				(record.snapshot?.status === 'fulfilled' || record.snapshot?.status === 'rejected'),
		),
	);
	return computed.map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! }));
}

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
