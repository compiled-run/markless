import { prepareSsrResumeRecords } from './prerender/records.ts';
import { renderSsrOutput, storageRenderContext, type SsrRenderable } from './render-to-string.ts';
import { reportedRuns, type LoadReports } from './load-reports.ts';
import type { PageValues } from './fns/page-values-protocol.ts';

/**
 * Renders a page as a whole-page load would and returns the settled answers of the named async values, in the form its
 * payload carries them; a value the render does not show is left out.
 */
export async function renderPageValues(
	component: SsrRenderable,
	options: { readonly props?: unknown; readonly cookie?: string | null; readonly graphNodeIds: ReadonlySet<string>; readonly loadReports?: LoadReports },
): Promise<PageValues['values']> {
	const runs = reportedRuns<{ readonly promise?: Promise<unknown> }>(options.loadReports);
	const storage = storageRenderContext(options.cookie);
	let output = await renderSsrOutput(component, options.props, { ...storage, streaming: { runs, prestart: true, ...options.loadReports } });
	if (runs.size > 0) {
		await Promise.all([...runs.values()].map((run) => run.promise));
		output = await renderSsrOutput(component, options.props, {
			...storage,
			streaming: { runs, deadline: new Promise<never>(() => {}), ...options.loadReports },
		});
	}
	const { state } = await prepareSsrResumeRecords(output);
	const values: PageValues['values'][number][] = [];
	for (const record of state.computed) {
		const snapshot = record.snapshot as PageValues['values'][number]['snapshot'] | undefined;
		if (
			record.async === true &&
			options.graphNodeIds.has(record.graphNodeId) &&
			(snapshot?.status === 'fulfilled' || snapshot?.status === 'rejected')
		)
			values.push({ graphNodeId: record.graphNodeId, snapshot });
	}
	return values;
}
