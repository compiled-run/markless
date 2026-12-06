import type { PrerenderBranchShare } from '../prerender/evaluator.ts';
import type { ResumeDomElement } from '../resume-types.ts';

type PassRender = {
	readonly page: unknown;
	readonly graph: unknown;
	readonly drawnAt: string;
	readonly share: PrerenderBranchShare;
	readonly brought: ReadonlySet<string>;
	readonly answered: Set<string>;
};

// Per flush pass, the owner render its first escalated flip made, which the other flips of the pass take.
const passRenders = new WeakMap<object, PassRender>();

/**
 * A branch escalation's render where the owner holds other escalating
 * branches. Every flip in a flush pass runs before any of the pass's commits
 * lands, so a render made for the first flip already shows each other branch
 * the pass flipped, and answers them too. `sharedArms` names, for each of the
 * owner's escalating branches, the arms whose flips share a render.
 */
export async function renderSharedPrerenderBranch(
	page: unknown,
	branchSiteId: string,
	graph: {
		readonly read: (graphNodeId: string, path?: ReadonlyArray<string>) => unknown;
		readonly pendingFlush?: () => object | undefined;
	},
	propsOrLoadSymbol: unknown,
	pageBranchId: string | undefined,
	root: Pick<ResumeDomElement, '__marklessShownAsyncArm' | '__marklessBranchArms'> | undefined,
	sharedArms: Readonly<Record<string, ReadonlyArray<number>>>,
	arm: number,
) {
	const evaluator = await import('../prerender/evaluator.ts');
	const render = (share: PrerenderBranchShare) =>
		evaluator.renderPrerenderBranch(
			page as never,
			branchSiteId,
			graph as never,
			propsOrLoadSymbol,
			pageBranchId,
			root?.__marklessShownAsyncArm,
			share,
		);
	const pass = sharedArms[branchSiteId]?.includes(arm) ? graph.pendingFlush?.() : undefined;
	// Where the owner render stands on the page, as the evaluator's render spells it.
	const drawnAt = pageBranchId?.endsWith(branchSiteId) ? pageBranchId.slice(0, pageBranchId.length - branchSiteId.length) : '';
	const shared = pass && passRenders.get(pass);
	if (
		shared &&
		shared.page === page &&
		shared.graph === graph &&
		shared.drawnAt === drawnAt &&
		!shared.answered.has(branchSiteId)
	) {
		shared.answered.add(branchSiteId);
		const made = await shared.share.render?.then(
			() => true,
			() => false,
		);
		if (made && shared.brought.has(branchSiteId)) return render(shared.share);
	}
	const shown = root?.__marklessBranchArms;
	const brought = new Set([branchSiteId]);
	const share: PrerenderBranchShare = {
		cellIds: new Set(),
		freshBranch: (site, next) => {
			if (site === branchSiteId) return true;
			const now = pass && sharedArms[site]?.includes(next) ? shown?.get(drawnAt + site)?.arm : undefined;
			return now !== undefined && now !== next && !!brought.add(site);
		},
	};
	const own = render(share);
	if (pass) passRenders.set(pass, { page, graph, drawnAt, share, brought, answered: new Set([branchSiteId]) });
	return own;
}
