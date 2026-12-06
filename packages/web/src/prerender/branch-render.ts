import type { ProtocolStatePayload } from '@markless/serializer';
import type { RuntimeGraph } from '@markless/runtime';
import type { SsrRenderable } from '../render-to-string.ts';
import type { ResumeArmRecordSet, ShownAsyncArm } from '../resume-types.ts';
import type { SsrDataStructure } from '../ssr-data/renderer.ts';
import { prerenderBranchArm } from './branch-arm.ts';
import {
	renderBranchOwner,
	type BranchOwnerRender,
	type PrerenderDataSurface,
	type PrerenderLoadSymbol,
} from './evaluator.ts';
import { boundariesInside, prepareSsrResumeRecords } from './records.ts';

export type PrerenderBranchArm = {
	readonly html: string;
	readonly armRecords: ResumeArmRecordSet;
	readonly computed: ProtocolStatePayload['computed'];
	readonly cells: ReadonlyArray<{ readonly graphNodeId: string; readonly value: unknown }>;
	readonly sharedDefinitions?: ProtocolStatePayload['sharedDefinitions'];
	// Bound symbol ids are spelled from the module root, which stands here on the page.
	readonly moduleRootPath?: string;
};

/**
 * Re-render the page and hand back one branch's markup with arm-relative
 * records. `commitArm` registers what comes back against the fresh DOM.
 */
export async function renderPrerenderBranch(
	page: SsrRenderable | PrerenderDataSurface,
	branchSiteId: string,
	graph: RuntimeGraph,
	propsOrLoadSymbol?: unknown | PrerenderLoadSymbol,
	pageBranchId?: string,
	shownAsyncArm?: (boundaryId: string) => ShownAsyncArm | undefined,
): Promise<PrerenderBranchArm> {
	return prerenderArm(
		await renderBranchOwner(page, branchSiteId, graph, propsOrLoadSymbol, pageBranchId, shownAsyncArm, (site) => site === branchSiteId),
	);
}

type StructureAnchor = SsrDataStructure['anchors'][number];

/** The arm of `rendered.siteId` the render drew, with records relative to that arm. */
export async function prerenderArm(rendered: BranchOwnerRender): Promise<PrerenderBranchArm> {
	const { output, owner, drawnAt, siteId, cells } = rendered;
	const records = await prepareSsrResumeRecords(output);
	const inArm = armBranchRange(output, records.view, siteId, drawnAt);
	// The widgets this render rooted, which a flip whose arm can root one files before its records register.
	const placed = { ...(owner && { moduleRootPath: owner.moduleRootPath }), sharedDefinitions: records.state.sharedDefinitions };
	if (inArm)
		return {
			...inArm,
			computed: records.state.computed,
			cells,
			...placed,
		};
	const arm = prerenderBranchArm({
		structure: output.structure,
		branchSiteId: drawnAt + siteId,
		// The structure's element ranges count the render's own elements; the
		// prepared view has already shifted for the container root, so the range
		// has to be read off the render's own locators.
		view: { ...records.view, locators: output.view?.locators ?? [] } as never,
	});
	// An escalating branch is armized while its own view is composed, so its
	// records already left the flat streams as one arm-relative set.
	const served = (
		output.view?.branches as
			| ReadonlyArray<{ readonly id: string; readonly servedArmRecords?: ResumeArmRecordSet }>
			| undefined
	)?.find((branch) => branch.id === siteId)?.servedArmRecords;
	const range = records.view.branches?.find((candidate) => candidate.id === siteId);
	const nested = range ? boundariesInside(records.view, range) : [];
	const flips = range ? branchesInside(records.view, range) : [];
	const armRecords = served ?? arm.armRecords;
	return {
		...arm,
		armRecords: {
			...armRecords,
			...(flips.length > 0 && { branches: [...(armRecords.branches ?? []), ...flips] }),
			...(nested.length > 0 && { asyncBoundaries: nested }),
		},
		computed: records.state.computed,
		cells,
		...placed,
	};
}

// A branch inside a @try arm: its records left the flat streams with that arm's, arm-relative to the @try.
function armBranchRange(
	output: BranchOwnerRender['output'],
	view: Awaited<ReturnType<typeof prepareSsrResumeRecords>>['view'],
	branchSiteId: string,
	drawnAt: string,
): { readonly html: string; readonly armRecords: ResumeArmRecordSet } | undefined {
	const anchors = (output.structure as SsrDataStructure | undefined)?.anchors ?? [];
	const range = anchors.find(
		(candidate) => candidate.kind === 'arm-branch' && candidate.id === drawnAt + branchSiteId,
	);
	if (!range) return undefined;
	let owner: StructureAnchor | undefined;
	for (const candidate of anchors)
		if (
			candidate.kind === 'async' &&
			candidate.startIndex < range.startIndex &&
			candidate.endIndex >= range.endIndex &&
			candidate.startIndex > (owner?.startIndex ?? -1)
		)
			owner = candidate;
	const served = view.asyncBoundaries.find((boundary) => drawnAt + boundary.id === owner?.id)?.armRecords;
	if (!owner || !served || Array.isArray(served))
		throw new Error(`MARKLESS_PRERENDER_BRANCH_MISSING: ${branchSiteId}`);
	const set = served as ResumeArmRecordSet;
	const arm = prerenderBranchArm({
		structure: { anchors: [{ ...range, kind: 'branch' }] },
		branchSiteId: range.id,
		view: {
			...set,
			locators: set.locators.map((locator) => ({
				...locator,
				index: locator.index + owner.elementStart,
			})),
		},
	});
	const nested = view.asyncBoundaries
		.filter(
			(boundary) =>
				boundary.startAnchor.index >= range.startIndex &&
				boundary.endAnchor.index < range.endIndex,
		)
		.map(({ armRecords: own, ...boundary }) => ({
			...boundary,
			...(own && !Array.isArray(own) && { armRecords: own as ResumeArmRecordSet }),
			startAnchor: {
				...boundary.startAnchor,
				index: boundary.startAnchor.index - range.startIndex,
			},
			endAnchor: {
				...boundary.endAnchor,
				index: boundary.endAnchor.index - range.startIndex,
			},
		}));
	// Branches the range's markup holds flip inside it, so the commit wires them again.
	const outer = new Map(anchors.map((anchor) => [anchor.id, anchor.outer]));
	const inRange = (id: string | undefined): boolean =>
		id !== undefined && (outer.get(id) === range.id || inRange(outer.get(id)));
	const branches = (set.branches ?? []).filter((branch) => inRange(drawnAt + branch.id));
	return {
		...arm,
		armRecords: {
			...arm.armRecords,
			...(branches.length > 0 && { branches }),
			...(nested.length > 0 && { asyncBoundaries: nested }),
		},
	};
}

// @if and @switch blocks inside a range, outside any @try in it (whose own records carry those);
// their comment anchors resolve by text against the committed content.
function branchesInside(
	view: Awaited<ReturnType<typeof prepareSsrResumeRecords>>['view'],
	range: {
		readonly id: string;
		readonly startAnchor: { readonly index: number };
		readonly endAnchor: { readonly index: number };
	},
): NonNullable<ResumeArmRecordSet['branches']> {
	type Range = {
		readonly startAnchor: { readonly index: number };
		readonly endAnchor: { readonly index: number };
	};
	const within = (inner: Range, outer: Range) =>
		inner.startAnchor.index > outer.startAnchor.index &&
		inner.endAnchor.index < outer.endAnchor.index;
	const boundaries = view.asyncBoundaries.filter((boundary) => within(boundary, range));
	return (view.branches ?? []).filter(
		(branch) =>
			branch.id !== range.id &&
			within(branch, range) &&
			!boundaries.some((boundary) => within(branch, boundary)),
	) as unknown as NonNullable<ResumeArmRecordSet['branches']>;
}
