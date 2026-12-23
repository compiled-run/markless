import type { DomJournalEntry, DomJournalResult, RuntimeGraph } from '@markless/runtime';
import { reportLostPlace, RuntimeResumeError, runtimeResumeError } from './inline/resume-errors.ts';
import { blockComments } from './resume-anchor-census.ts';
import type {
	ElementHandleRegistry,
	ResumeAsyncBoundaryRead,
	ResumeAsyncBoundaryRecord,
	ResumeDomElement,
	ResumeRuntimeInput,
	ResumeViewRecord,
} from './resume-types.ts';

export function wireAsyncBoundaries(input: {
	readonly root: ResumeDomElement;
	readonly graph: RuntimeGraph;
	readonly view: ResumeViewRecord;
	readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
	readonly renderBranchHtml?: ResumeRuntimeInput['renderBranchHtml'];
	readonly elementHandles: ElementHandleRegistry;
	readonly storeContainerSubscription: (release: () => void) => void;
}): Map<string, ResumeAsyncBoundaryRecord> {
	const boundaries = materializeAsyncBoundaryLocators(input.root, input.view.asyncBoundaries);
	for (const boundary of boundaries.values()) {
		for (const asyncRead of boundary.asyncReads)
			input.storeContainerSubscription(
				input.graph.subscribe({
					id: `async-boundary:${boundary.id}:${asyncRead.graphNodeId}:${asyncRead.path.join('.')}`,
					graphNodeId: asyncRead.graphNodeId,
					path: [],
					run(snapshot) {
						return boundary.updateSymbolId
							? settleAsyncBoundaryRange(input, boundary, snapshot)
							: createAsyncBoundaryJournalEntries(boundary, asyncRead, snapshot);
					},
				}),
			);
		if (boundary.updateSymbolId)
			for (const asyncRead of boundary.asyncReads)
				input.graph.read(asyncRead.graphNodeId, ['status']);
	}
	return boundaries;
}
async function settleAsyncBoundaryRange(
	input: {
		readonly graph: RuntimeGraph;
		readonly root: ResumeDomElement;
		readonly loadSymbol: ResumeRuntimeInput['loadSymbol'];
		readonly renderBranchHtml?: ResumeRuntimeInput['renderBranchHtml'];
		readonly elementHandles: ElementHandleRegistry;
	},
	boundary: ResumeAsyncBoundaryRecord,
	snapshot: unknown,
): Promise<DomJournalResult | void> {
	const status = (snapshot as { readonly status?: unknown } | null)?.status;
	if (status !== 'fulfilled' && status !== 'rejected') return;
	const symbol = await input.loadSymbol(boundary.updateSymbolId!);
	const update = await symbol({
		graph: input.graph,
		status,
		element: input.root,
		getElementHandle: input.elementHandles.get,
		asyncBoundary: boundary,
	});
	if (!isResumeBranchUpdate(update)) return;
	const fragment = input.renderBranchHtml ? input.renderBranchHtml(update.html) : update.html;
	return [
		{ type: 'removeRange', locator: asyncBoundaryRangeLocator(boundary.id) },
		{ type: 'insertRange', locator: asyncBoundaryStartLocator(boundary.id), fragment },
	];
}
export function createAsyncBoundaryJournalEntries(
	boundary: ResumeAsyncBoundaryRecord,
	asyncRead: ResumeAsyncBoundaryRead,
	snapshot: unknown,
): DomJournalEntry[] {
	return [
		{ type: 'removeRange', locator: asyncBoundaryRangeLocator(boundary.id) },
		{
			type: 'insertRange',
			locator: asyncBoundaryStartLocator(boundary.id),
			fragment: {
				type: 'async-boundary-snapshot',
				boundaryId: boundary.id,
				graphNodeId: asyncRead.graphNodeId,
				path: asyncRead.path,
				snapshot,
			},
		},
	];
}
export function asyncBoundaryRangeLocator(boundaryId: string): string {
	return `async-boundary:${boundaryId}`;
}
export function asyncBoundaryStartLocator(boundaryId: string): string {
	return `async-boundary:${boundaryId}:start`;
}
function isResumeBranchUpdate(
	value: unknown,
): value is { readonly arm: number; readonly html: string } {
	const update = value as { readonly arm?: unknown; readonly html?: unknown } | null;
	return typeof update?.arm === 'number' && typeof update?.html === 'string';
}
function materializeAsyncBoundaryLocators(
	root: ResumeDomElement,
	boundaries: ResumeViewRecord['asyncBoundaries'],
): Map<string, ResumeAsyncBoundaryRecord> {
	const comment = blockComments(root, 'async', boundaries),
		byId = new Map<string, ResumeAsyncBoundaryRecord>();
	for (const boundary of boundaries) {
		const startAnchor = comment(boundary.id, boundary.startAnchor.index),
			endAnchor = comment(boundary.id, boundary.endAnchor.index, true);
		if (!startAnchor || !endAnchor) {
			reportLostPlace(
				root,
				missingCommentAnchorError(
					boundary.id,
					startAnchor ? 'endAnchor' : 'startAnchor',
					boundary[startAnchor ? 'endAnchor' : 'startAnchor'].index,
				),
			);
			continue;
		}
		byId.set(boundary.id, {
			id: boundary.id,
			runnerGraphNodeId: boundary.runnerGraphNodeId,
			initiallyServedArm: boundary.initiallyServedArm,
			updateSymbolId: boundary.updateSymbolId,
			...(boundary.rerendersOnRefresh && { rerendersOnRefresh: true }),
			...(boundary.rerenderReads && { rerenderReads: boundary.rerenderReads }),
			...(boundary.catchesHandlers && { catchesHandlers: true }),
			startAnchor,
			endAnchor,
			asyncReads: boundary.asyncReads,
			...(boundary.composedGraphProps && {
				composedInstancePath: boundary.composedInstancePath,
				composedGraphProps: boundary.composedGraphProps,
			}),
		});
	}
	return byId;
}
function missingCommentAnchorError(
	id: string,
	name: 'startAnchor' | 'endAnchor',
	index: number,
): RuntimeResumeError {
	return runtimeResumeError(
		'MARKLESS_RESUME_LOCATOR_MISSING',
		`Resume locator ${id} ${name} expected a comment at DOM order index ${index}.`,
	);
}
