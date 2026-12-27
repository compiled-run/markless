import { marklessControlWriteHeld } from '../control-edit-hold.ts';
import type { FieldEvent } from './field-capture.ts';

type WritingGraph = Partial<
	Record<(typeof WRITES)[number], (operation: { readonly graphNodeId: string; readonly value?: unknown }) => unknown>
> & {
	readonly pendingFlush?: () => Promise<void> | undefined;
	readonly marklessPageGraph?: object;
};
type FollowingContext = { readonly event?: unknown; readonly element?: unknown; readonly graph?: object };

const WRITES = ['write', 'update', 'call', 'delete', 'changed'] as const;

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
	// Text an input method is still composing is not to be touched.
	if (!field || !graph || (event as InputEvent | undefined)?.isComposing) return context;
	const typed = field[property];
	const later = () => event?.__mF?.next && event.__mF.next.at[property] !== event.__mF.at[property];
	let waiting = false;
	let number = field.type === 'number';
	const follow = async () => {
		await undefined;
		for (let flush; (flush = graph.pendingFlush?.()); ) await flush;
		waiting = false;
		// Edited or painted since, or half of a number or a date, which reads as no value yet.
		if (field[property] !== typed || later() || field.validity?.badInput) return;
		const shown = shownIn(field, property) ?? '';
		if (reads(property, typed, shown, number)) return;
		if (!marklessControlWriteHeld(field, { name: property, value: shown }))
			(field as { [name in 'value' | 'checked']: unknown })[property] = shown;
	};
	const following = { ...graph, marklessPageGraph: graph.marklessPageGraph ?? graph } as WritingGraph;
	for (const method of WRITES)
		following[method] = (operation) => {
			const result = graph[method]!(operation);
			if (graphNodeIds.includes(operation.graphNodeId)) {
				number ||= typeof operation.value === 'number';
				if (!waiting) void follow();
				waiting = true;
			}
			return result;
		};
	return { ...context, graph: following };
}

// What a flush last wrote to the field, or else what it was drawn with.
function shownIn(field: HTMLInputElement & { __mW?: Map<string, unknown> }, property: 'value' | 'checked'): unknown {
	const last = field.__mW;
	return last?.has(property) ? last.get(property) : field[property === 'value' ? 'defaultValue' : 'defaultChecked'];
}

// `1.` and `1.0` are ways to type the number 1, so they stay.
function reads(property: string, typed: unknown, shown: unknown, number: boolean): boolean {
	if (property === 'checked') return typed === !!shown;
	const text = String(shown);
	return (
		typed === text ||
		(number &&
			Object.is(typed === '' ? NaN : Number(typed), Number(text)))
	);
}
