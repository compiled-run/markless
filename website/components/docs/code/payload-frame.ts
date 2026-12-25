// Loaded by the frame only for a block that asked for its payload: reports the entry's saved values after each render, and whenever the result changes.
import type { ProtocolStatePayload, ProtocolViewPayload } from '../../../../packages/serializer/src/protocol.ts';
import { entryPayloadModule, payloadCells } from './payload.ts';
import type { CompiledModule, PayloadCell } from './protocol.ts';

type Graph = { readonly read: (graphNodeId: string) => unknown };

export async function watchPayload(input: {
	readonly modules: readonly CompiledModule[];
	readonly entry: string;
	readonly load: (id: string) => Promise<unknown>;
	/** The run's graph; a full runtime graph exists only once something demanded it, which no write can happen before. */
	readonly graph: () => Graph | undefined;
	readonly root: Node;
	readonly report: (cells: readonly PayloadCell[]) => void;
}): Promise<() => void> {
	const module = entryPayloadModule(input.modules, input.entry);
	const loaded = module ? ((await input.load(module.id)) as { readonly state?: ProtocolStatePayload; readonly view?: ProtocolViewPayload }) : {};
	let last = '';
	const report = () => {
		const graph = input.graph();
		const cells = loaded.state
			? payloadCells(loaded.state, loaded.view, (graphNodeId) => (graph ? { value: graph.read(graphNodeId) } : undefined))
			: [];
		const said = JSON.stringify(cells);
		if (said === last) return;
		last = said;
		input.report(cells);
	};
	report();
	let queued: ReturnType<typeof setTimeout> | undefined;
	const soon = () => {
		clearTimeout(queued);
		queued = setTimeout(report, 0);
	};
	// A write shows in the result or follows a use of it; either way the values are read again.
	const changes = new MutationObserver(soon);
	changes.observe(input.root, { subtree: true, childList: true, characterData: true, attributes: true });
	const uses = ['click', 'input', 'change', 'keyup', 'pointerup'] as const;
	for (const type of uses) document.addEventListener(type, soon, true);
	return () => {
		clearTimeout(queued);
		changes.disconnect();
		for (const type of uses) document.removeEventListener(type, soon, true);
	};
}
