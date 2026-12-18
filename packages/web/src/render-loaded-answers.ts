import { serializeRuntimeAsyncSnapshots } from '@markless/serializer';
import type { SsrValueRuns } from './fns/ssr.ts';
import { renderSsrOutput, storageRenderContext, type SsrRenderable } from './render-to-string.ts';

import type { LoadedAnswer, Run } from './served-answers.ts';

export type { LoadedAnswer };

/** The computeds a render's composed graph holds, with what each reads. */
export type ShownGraph = ReadonlyArray<{
	readonly graphNodeId: string;
	readonly async?: boolean;
	readonly dependencies?: ReadonlyArray<{ readonly graphNodeId: string; readonly path?: ReadonlyArray<string> }>;
}>;

/**
 * Renders a page as a whole-document request would, every pass included, and returns the settled answer of each async
 * value it shows. The caller reads the page's status after it, as the document request would.
 *
 * Given `only`, the first pass starts no value's load but those it names and the values they read. When that pass
 * reaches each of them and none decides the response, only their answers come back (`some`); otherwise the render goes
 * on as for every value, from the loads already started.
 */
export async function renderLoadedAnswers(
	component: SsrRenderable,
	options: {
		readonly props?: unknown;
		readonly cookie?: string | null;
		readonly valueRuns?: SsrValueRuns;
		readonly only?: ReadonlySet<string>;
	},
): Promise<{ readonly answers: LoadedAnswer[]; readonly some: boolean; readonly graph: ShownGraph }> {
	const runs = new Map<string, Run>();
	const storage = storageRenderContext(options.cookie);
	const { only } = options;
	let responds = false;
	const values: SsrValueRuns | undefined = only
		? {
				...options.valueRuns,
				wanted: (key) => only.has(key),
				responds: (key) => (responds ||= only.has(key)),
			}
		: options.valueRuns;
	let output = await renderSsrOutput(component, options.props, { ...storage, streaming: { runs, prestart: true, values } });
	if (only && !responds) {
		const asked = [...only].map((key) => [key, runs.get(key)] as const);
		if (asked.every(([, run]) => run?.promise && run.async !== false)) {
			await Promise.all(asked.map(([, run]) => run!.promise));
			const answers = serializeRuntimeAsyncSnapshots(
				asked.map(([graphNodeId, run]) => ({ graphNodeId, async: true, snapshot: run!.settled }) as never),
			).map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! }));
			return { answers, some: true, graph: output.state?.computed ?? [] };
		}
	}
	if (runs.size > 0) {
		await Promise.all([...runs.values()].map((run) => run.promise));
		output = await renderSsrOutput(component, options.props, {
			...storage,
			streaming: { runs, deadline: new Promise<never>(() => {}), values: options.valueRuns },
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
	return {
		answers: computed.map((record) => ({ graphNodeId: record.graphNodeId, snapshot: record.snapshot! })),
		some: false,
		graph: output.state?.computed ?? [],
	};
}
