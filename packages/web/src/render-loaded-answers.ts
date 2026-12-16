import { serializeRuntimeAsyncSnapshots, type ProtocolStatePayload } from '@markless/serializer';
import { renderSsrOutput, storageRenderContext, type SsrRenderable } from './render-to-string.ts';

/** One loaded value's answer as a page payload carries it: its key and value (or error) in payload form. */
export type LoadedAnswer = {
	readonly graphNodeId: string;
	readonly snapshot: NonNullable<ProtocolStatePayload['computed'][number]['snapshot']>;
};

/** Renders a page as a document request would and returns the settled answer of each async value it shows. */
export async function renderLoadedAnswers(
	component: SsrRenderable,
	options: { readonly props?: unknown; readonly cookie?: string | null },
): Promise<LoadedAnswer[]> {
	const runs = new Map<string, { readonly promise?: Promise<unknown> }>();
	const storage = storageRenderContext(options.cookie);
	let output = await renderSsrOutput(component, options.props, { ...storage, streaming: { runs, prestart: true } });
	if (runs.size > 0) {
		await Promise.all([...runs.values()].map((run) => run.promise));
		output = await renderSsrOutput(component, options.props, {
			...storage,
			streaming: { runs, deadline: new Promise<never>(() => {}) },
		});
	}
	const computed = serializeRuntimeAsyncSnapshots(
		(output.state?.computed ?? []).filter(
			(record) => record.async === true && (record.snapshot?.status === 'fulfilled' || record.snapshot?.status === 'rejected'),
		),
	);
	return computed.map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! }));
}
