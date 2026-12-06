import type { ResumeDomElement } from '../resume-types.ts';

// No settle-kernel shortcut here: the whole point of a branch escalation is
// that the arm holds a component the kernel cannot express without running it.
export async function renderPrerenderBranch(
	page: unknown,
	branchSiteId: string,
	graph: { readonly read: (graphNodeId: string, path?: ReadonlyArray<string>) => unknown },
	propsOrLoadSymbol?: unknown,
	pageBranchId?: string,
	root?: Pick<ResumeDomElement, '__marklessShownAsyncArm'>,
) {
	const branch = await import('../prerender/branch-render.ts');
	return branch.renderPrerenderBranch(
		page as never,
		branchSiteId,
		graph as never,
		propsOrLoadSymbol,
		pageBranchId,
		root?.__marklessShownAsyncArm,
	);
}
