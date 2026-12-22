import {
	marklessComposedGraphNodeId,
	marklessComposedInstancePath,
	marklessCsrRemapChildGraph,
	type ComposeGraphRead,
} from './composition.ts';
import {
	marklessSsrComposeView,
	marklessSsrPrefixArmRecord,
	type MarklessSsrComposedChild,
	type SsrBranchRecord,
} from './ssr.ts';

type BranchedView = {
	readonly branches?: ReadonlyArray<SsrBranchRecord>;
	readonly asyncBoundaries?: ReadonlyArray<{ readonly armRecords?: unknown }>;
};

/**
 * A row's values have no route up to the page: a kept row child's own prop cell
 * holds them and takes the new item, so an @if its own state decides reads them there.
 */
export function marklessSsrFollowRowValues<C extends { readonly view: object }>(
	composition: C,
	children: ReadonlyArray<MarklessSsrComposedChild>,
): C {
	const follows = new Map<string, (branch: SsrBranchRecord) => SsrBranchRecord>();
	for (const child of children) {
		const instancePath = marklessComposedInstancePath(child);
		if (!/(?:^|:)r:/.test(instancePath)) continue;
		const cellId = marklessComposedGraphNodeId('prop:props', instancePath);
		const graphProps = child.graphProps?.map((prop) =>
			prop.kind === 'opaque'
				? { ...prop, kind: 'graph-reference', graphNodeId: cellId, path: [prop.name] }
				: prop,
		);
		const inCell = <R extends ComposeGraphRead>(reads: ReadonlyArray<R> | undefined) =>
			(reads ?? []).flatMap((read) => {
				const mapped = marklessCsrRemapChildGraph(read, graphProps, instancePath);
				return mapped?.graphNodeId === cellId ? [{ ...read, ...mapped }] : [];
			});
		for (const source of viewBranches(child.output?.view as BranchedView | undefined))
			follows.set(child.hostPrefix + source.id, (branch) => {
				const contentReads = branch.symbolId ? inCell(source.contentReads) : [];
				return {
					...branch,
					testReads: [...(branch.testReads ?? []), ...inCell(source.testReads)],
					...(contentReads.length > 0 && {
						contentReads: [...(branch.contentReads ?? []), ...contentReads],
					}),
					...(branch.armRecords && {
						armRecords: branch.armRecords.map((arm, index) => {
							const planned = source.armRecords?.[index];
							const domUpdates = planned
								? marklessSsrPrefixArmRecord(planned, { ...child, graphProps }).domUpdates.filter(
										(update) => update.graphNodeId === cellId,
									)
								: [];
							return domUpdates.length > 0
								? { ...arm, domUpdates: [...(arm.domUpdates ?? []), ...domUpdates] }
								: arm;
						}),
					}),
				};
			});
	}
	if (follows.size === 0) return composition;
	// A branch only the row's values decide stands in a row that is built again when they change.
	const follow = (branch: SsrBranchRecord) =>
		(branch.testReads?.length && follows.get(branch.id)?.(branch)) || branch;
	const { branches, asyncBoundaries } = composition.view as BranchedView;
	return {
		...composition,
		view: {
			...composition.view,
			...(branches && { branches: branches.map(follow) }),
			...(asyncBoundaries && {
				asyncBoundaries: asyncBoundaries.map((boundary) => {
					const set = boundary.armRecords as BranchedView | undefined;
					return set?.branches
						? { ...boundary, armRecords: { ...set, branches: set.branches.map(follow) } }
						: boundary;
				}),
			}),
		},
	};
}

function viewBranches(view: BranchedView | undefined): ReadonlyArray<SsrBranchRecord> {
	return [
		...(view?.branches ?? []),
		...(view?.asyncBoundaries ?? []).flatMap(
			(boundary) => (boundary.armRecords as BranchedView | undefined)?.branches ?? [],
		),
	];
}

const compose: typeof marklessSsrComposeView = (structure, view, children, ...rest) =>
	marklessSsrFollowRowValues(marklessSsrComposeView(structure, view, children, ...rest), children);

/** What a render-data definition carries for a component whose rows pass their values to a child. */
export const marklessRowValues = { compose, follow: marklessSsrFollowRowValues };
