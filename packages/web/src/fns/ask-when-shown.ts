import type { RuntimeGraph } from '@markless/runtime';
import { moveNode, NODE_BLOCKED, NODE_PLANNED, NODE_RUNNING, NODE_SETTLED } from '@markless/runtime/graph-async-load';
import { writerRuns } from '../resume-return-reask.ts';

const planes = new WeakSet<object>();

/** From here on, a save leaves each async value it does not ask again to run the next time something shows it. */
export function marklessAskAgainWhenShown(graph: RuntimeGraph): void {
	const plane = graph.asyncPlane?.();
	if (!plane || planes.has(plane)) return;
	planes.add(plane);
	const { refreshAfterWrite } = plane;
	const asking: typeof refreshAfterWrite = (versions, started) => {
		for (const [graphNodeId, node] of plane.nodes) {
			if (versions.has(graphNodeId) || writerRuns.has(node)) continue;
			// A run that left before the save landed may carry the old answer, and what waits on it needs one.
			if (node.phase === NODE_RUNNING) plane.rerun(graphNodeId, true);
			else if (node.phase === NODE_SETTLED || (node.phase === NODE_BLOCKED && node.snapshot.status === 'rejected')) {
				// Closed while the save was out: publishing the end of its mark would read it, and so ask for what nobody sees.
				if (node.entryHold) node.snapshot = node.entryHold.previous;
				node.entryHold = undefined;
				moveNode(node, NODE_PLANNED);
			}
		}
		return refreshAfterWrite(versions, started);
	};
	Object.assign(plane, { refreshAfterWrite: asking });
}
