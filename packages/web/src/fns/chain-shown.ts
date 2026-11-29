import type { DomJournalEntry, DomJournalResult } from '@markless/runtime';
import type {
	ResumeArmRecordSet,
	ResumeAsyncBoundaryRecord,
	ResumeDomElement,
	ResumePreparedCore,
	ResumeRuntimeInput,
	ResumeSymbolContext,
} from '../resume-types.ts';
import { asyncPlanes } from '../reconcile-plane-slot.ts';

type ChainSnapshot = { readonly status?: unknown; readonly value?: unknown } | undefined;
type ShownArmRecords = {
	readonly elementsByHostId: ReadonlyMap<string, ResumeDomElement>;
	readonly domUpdates: NonNullable<ResumeArmRecordSet['domUpdates']>;
};

// While a link of a chain the block shows has failed, the links above it paint the answers the block last settled with.
export function keepChainMatched(
	input: Pick<ResumeRuntimeInput, 'graph' | 'loadSymbol'> & Pick<ResumePreparedCore, 'elementHandles'>,
	boundary: ResumeAsyncBoundaryRecord,
	releases: Array<() => void>,
): void {
	if (!boundary.showsChain) return;
	const plane = input.graph.asyncPlane?.();
	const ids = boundary.asyncReads.flatMap((read) => (plane?.nodes.has(read.graphNodeId) ? [read.graphNodeId] : []));
	const above = new Map<string, string[]>();
	for (const id of ids) {
		const inputs = (plane?.withInputs([id]) ?? []).flatMap((node) =>
			node.graphNodeId !== id && ids.includes(node.graphNodeId) ? [node.graphNodeId] : [],
		);
		if (inputs.length > 0) above.set(id, inputs);
	}
	if (above.size === 0) return;
	const settled = new Map<string, ChainSnapshot>();
	let kept = new Set<string>();
	const paint = async (graphNodeIds: ReadonlySet<string>): Promise<DomJournalEntry[]> => {
		const records = (boundary.startAnchor as { __marklessArmRecords?: ShownArmRecords } | undefined)
			?.__marklessArmRecords;
		const entries: DomJournalEntry[] = [];
		for (const domUpdate of records?.domUpdates ?? []) {
			const id = domUpdate.graphNodeId;
			const element = records!.elementsByHostId.get(domUpdate.hostNodeId);
			if (!element || !domUpdate.symbolId || !graphNodeIds.has(id)) continue;
			const value = kept.has(id)
				? plane!.readAnswer(id, settled.get(id)?.value, domUpdate.path)
				: input.graph.read(id, domUpdate.path);
			const symbol = await input.loadSymbol(domUpdate.symbolId);
			const painted = (await symbol({
				graph: input.graph,
				element,
				getElementHandle: input.elementHandles.get,
				domUpdate,
				value,
			} as unknown as ResumeSymbolContext)) as DomJournalResult | void;
			if (painted) entries.push(...(Array.isArray(painted) ? painted : [painted as DomJournalEntry]));
		}
		return entries;
	};
	const check = () => {
		const now = new Map(ids.map((id) => [id, input.graph.read(id, []) as ChainSnapshot]));
		if ([...now.values()].every((snapshot) => snapshot?.status === 'fulfilled')) for (const [id, snapshot] of now) settled.set(id, snapshot);
		const next = new Set<string>();
		for (const [id, inputs] of above)
			if (now.get(id)?.status === 'rejected')
				for (const upstream of inputs) {
					const shown = now.get(upstream);
					if (shown?.status === 'fulfilled' && settled.has(upstream) && !Object.is(shown.value, settled.get(upstream)?.value))
						next.add(upstream);
				}
		const moved = new Set(ids.filter((id) => next.has(id) !== kept.has(id)));
		kept = next;
		return moved.size > 0 ? paint(moved) : undefined;
	};
	check();
	for (const id of ids)
		releases.push(
			input.graph.subscribe({ id: `async-boundary-chain:${boundary.id}:${id}`, graphNodeId: id, path: [], run: check }),
		);
}

export function installMarklessShownChain(): void {
	asyncPlanes.chain = keepChainMatched;
}
