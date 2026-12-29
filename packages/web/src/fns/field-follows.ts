import { marklessControlWriteHeld } from '../control-edit-hold.ts';
import type { FieldEvent } from './field-capture.ts';
import { marklessReadsAs, marklessSettleOnLeave, marklessWatchedGraph, type WritingGraph } from './number-field.ts';

type FollowingContext = { readonly event?: unknown; readonly element?: unknown; readonly graph?: object };

/**
 * A handler's context that puts its field right after it writes a state the field shows: a write that leaves
 * the state as it was paints nothing, and the field would keep text the handler clamped or filtered away.
 */
export function marklessFieldFollows<Context extends FollowingContext>(
	context: Context,
	property: 'value' | 'checked',
	graphNodeIds: ReadonlyArray<string>,
): Context {
	const event = context.event as FieldEvent | undefined;
	const field = (context.element ?? event?.currentTarget ?? event?.target) as HTMLInputElement | undefined;
	const graph = context.graph as WritingGraph | undefined;
	if (!field || !graph) return context;
	const typed = field[property];
	const later = () => event?.__mF?.next && event.__mF.next.at[property] !== event.__mF.at[property];
	const composed = (event as InputEvent | undefined)?.isComposing && compositionOver(field);
	let waiting = false;
	let number = field.type === 'number';
	const follow = async () => {
		await composed;
		for (let flush; (flush = graph.pendingFlush?.()); ) await flush;
		waiting = false;
		// Edited or painted since, or half of a date, which reads as no value yet.
		if (field[property] !== typed || later() || (field.type !== 'number' && field.validity?.badInput)) return;
		const shown = shownIn(field, property) ?? '';
		if (typed === (property === 'checked' ? !!shown : shown)) return;
		// Another way to write the number stays while the visitor types; a menu's options are no such spellings.
		const same = property === 'value' && !('options' in field) && marklessReadsAs(field, typed as string, number && shown !== '' ? Number(shown) : shown);
		if (same && !(event?.isTrusted && !field.matches(':focus'))) return void marklessSettleOnLeave(field);
		if (!marklessControlWriteHeld(field, { name: property, value: shown }))
			(field as { [name in 'value' | 'checked']: unknown })[property] = shown;
		if (field.type === 'radio') chooseAgain(field);
	};
	const following = marklessWatchedGraph(graph, (write, { graphNodeId, value }) => {
		const result = write();
		if (graphNodeIds.includes(graphNodeId)) {
			number ||= typeof value === 'number';
			if (!waiting) void follow();
			waiting = true;
		}
		return result;
	});
	return { ...context, graph: following };
}

// The browser unchecked the group's other button for the refused one.
function chooseAgain(field: HTMLInputElement): void {
	const { name, form } = field;
	for (const other of (field.getRootNode() as ParentNode).querySelectorAll<HTMLInputElement>('input[type="radio"]'))
		if (other.name === name && other.form === form && shownIn(other, 'checked')) other.checked = true;
}

// Text an input method is still composing is not to be touched. Leaving the field ends one too.
function compositionOver(field: HTMLInputElement): Promise<unknown> {
	return new Promise((over) => {
		for (const type of ['compositionend', 'blur']) field.addEventListener(type, over, { once: true });
	});
}

// What a flush last wrote to the field, or else what it was drawn with.
function shownIn(field: (HTMLInputElement | HTMLSelectElement) & { __mW?: Map<string, unknown> }, property: 'value' | 'checked'): unknown {
	const last = field.__mW;
	if (last?.has(property)) return last.get(property);
	if ('options' in field) return (Array.from(field.options).find((option) => option.defaultSelected) ?? field.options[0])?.value;
	return field[property === 'value' ? 'defaultValue' : 'defaultChecked'];
}
