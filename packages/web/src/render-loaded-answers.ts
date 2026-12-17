import { serializeRuntimeAsyncSnapshots } from '@markless/serializer';
import { renderSsrOutput, storageRenderContext, type SsrRenderable } from './render-to-string.ts';

import type { LoadedAnswer, Run } from './served-answers.ts';

export type { LoadedAnswer };

/** Renders a page as a document request would and returns the settled answer of each async value it shows. */
export async function renderLoadedAnswers(
	component: SsrRenderable,
	options: { readonly props?: unknown; readonly cookie?: string | null },
): Promise<LoadedAnswer[]> {
	const runs = new Map<string, Run>();
	const storage = storageRenderContext(options.cookie);
	let output = await renderSsrOutput(component, options.props, { ...storage, streaming: { runs, prestart: true } });
	if (runs.size > 0) await Promise.all([...runs.values()].map((run) => run.promise));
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

