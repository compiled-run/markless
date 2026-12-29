import type { SemanticMarkupChunk, SemanticMarkupSlot } from '../artifacts.ts';

/**
 * A browser takes a select's value only when one of its options has it by then, so the value is written after
 * everything else, in the order records and slots are listed.
 */
function valuesLast<Record>(records: ReadonlyArray<Record>, isSelectValue: (record: Record) => boolean): Record[] {
	return [...records.filter((record) => !isSelectValue(record)), ...records.filter(isSelectValue)];
}

/** Updates of the page, or of an arm of it, with what sets a select's value last. */
export function updatesInWriteOrder<
	Update extends { readonly hostNodeId: string; readonly target: { readonly kind: string; readonly name?: string } },
>(updates: ReadonlyArray<Update>, chunks: ReadonlyArray<SemanticMarkupChunk>): Update[] {
	const selects = new Set(
		chunks.flatMap(({ hosts }) => hosts.flatMap(({ tagName, hostNodeId }) => (isSelect(tagName) ? [hostNodeId] : []))),
	);
	return valuesLast(
		updates,
		({ hostNodeId, target }) => target.kind === 'property' && target.name === 'value' && selects.has(hostNodeId),
	);
}

/** The slots of a row or of an arm in it, in the order a patch writes them. */
export function slotsInWriteOrder({ slots, hosts }: SemanticMarkupChunk): SemanticMarkupSlot[] {
	const selects = new Set(hosts.flatMap(({ tagName, coordinate }) => (isSelect(tagName) ? [coordinate.path.join()] : [])));
	return valuesLast(
		slots,
		(slot) => slot.kind === 'attribute' && slot.name === 'value' && selects.has(slot.coordinate.path.join()),
	);
}

const isSelect = (tagName: string): boolean => tagName.toLowerCase() === 'select';
