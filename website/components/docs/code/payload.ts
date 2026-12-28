// The saved values a render of the entry component would write into its markless/state script, encoded as the serializer encodes a render's values.
import { serializeRuntimeStateCells } from '../../../../packages/serializer/src/protocol/state.ts';
import type { ProtocolStatePayload, ProtocolViewPayload } from '../../../../packages/serializer/src/protocol.ts';
import { moduleKey } from './link.ts';
import type { CompiledModule, PayloadCell } from './protocol.ts';

/** The compiler's payload module the entry module imports, by the import sites the build recorded. */
export function entryPayloadModule(modules: readonly CompiledModule[], entry: string): CompiledModule | undefined {
	const byKey = new Map(modules.map((module) => [moduleKey(module.id), module]));
	const sites = byKey.get(moduleKey(entry))?.imports ?? [];
	for (const site of sites) {
		const target = byKey.get(moduleKey(site.specifier));
		if (target?.payload) return target;
	}
	return undefined;
}

/** Each state cell as the payload ships it, with `read` answering the value the page holds now, and the tags of the elements the view says show it. */
export function payloadCells(
	state: ProtocolStatePayload,
	view: ProtocolViewPayload | undefined,
	read: (graphNodeId: string) => { readonly value: unknown } | undefined,
): PayloadCell[] {
	const tags = new Map((view?.locators ?? []).map((locator) => [locator.hostNodeId, locator.tagName]));
	const readers = new Map<string, string[]>();
	for (const computed of state.computed)
		for (const dependency of computed.dependencies ?? []) readers.set(dependency.graphNodeId, [...(readers.get(dependency.graphNodeId) ?? []), computed.graphNodeId]);
	// A value shown inside a longer text reaches its element through the computed the compiler made of that text.
	const reached = (graphNodeId: string): Set<string> => {
		const seen = new Set([graphNodeId]);
		for (const node of seen) for (const reader of readers.get(node) ?? []) seen.add(reader);
		return seen;
	};
	return state.cells.map((cell) => {
		const nodes = reached(cell.graphNodeId);
		const shownBy = (view?.domUpdates ?? [])
			.filter((update) => nodes.has(update.graphNodeId))
			.map((update) => tags.get(update.hostNodeId) ?? update.hostNodeId);
		const now = read(cell.graphNodeId);
		const named = { graphNodeId: cell.graphNodeId, name: cell.name, shownBy };
		try {
			const [served] = serializeRuntimeStateCells([now ? { ...cell, value: undefined, directValue: now.value } : cell]);
			return { ...named, value: JSON.stringify(served!.value) };
		} catch (error) {
			return { ...named, refused: error instanceof Error ? error.message : String(error) };
		}
	});
}
