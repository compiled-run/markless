import { indexRecordsByNode, refreshSyncComputed } from '../resume-sync-computed.ts';
import type { ResumeDomElement } from '../resume-types.ts';
import { syncComputedDemands } from '../resume-sync-demand.ts';

/** Derives each of these values the page did not send, because nothing in the browser read it until this arm. */
export async function deriveUnsentProps(root: ResumeDomElement, graphNodeIds: ReadonlyArray<string>): Promise<void> {
	for (const demand of syncComputedDemands.get(root) ?? []) {
		const byNode = indexRecordsByNode(demand.computed);
		for (const computed of demand.computed)
			if (
				computed.async === false &&
				computed.deriveSymbolId &&
				graphNodeIds.includes(computed.graphNodeId) &&
				demand.graph.read(computed.graphNodeId) === undefined
			)
				await refreshSyncComputed({ ...demand, computed: { ...computed, deriveSymbolId: computed.deriveSymbolId }, byNode });
	}
}
