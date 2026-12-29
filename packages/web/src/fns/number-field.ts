import { currentDispatch } from '../event-current-target.ts';

type NumberField = HTMLInputElement & { __mW?: Map<string, unknown> };
type HandlerContext = { readonly event?: unknown; readonly element?: unknown; readonly graph?: object };
type Write = (operation: { readonly graphNodeId: string; readonly path?: ReadonlyArray<string>; readonly value?: unknown }) => unknown;
export type WritingGraph = Partial<Record<(typeof WRITES)[number], Write>> & {
	readonly pendingFlush?: () => Promise<void> | undefined;
	readonly marklessPageGraph?: object;
};

const WRITES = ['write', 'update', 'call', 'delete', 'changed'] as const;

// Text on its way to a number: a sign, a separator, or an exponent without its digits.
const HALF_TYPED = /^[-+]?[.,]?$|\de[-+]?$/i;

/**
 * Whether a write of a number would only spell what the visitor is typing another way: `12` over `12.`, `1` over `1.0`,
 * `0` over `-`. The text and the caret stay until the visitor leaves the field.
 */
export function marklessNumberHeld(target: unknown, value: unknown): boolean {
	const field = target as NumberField | undefined;
	if (!field?.matches(':focus') || !marklessReadsAs(field, field.value, value)) return false;
	(field.__mW ??= new Map()).set('value', value);
	return marklessSettleOnLeave(field);
}

// As a number is typed; a number written with zeros in front, or with a space, may be text.
const NUMBER_TEXT = /^-?(?!0\d)[\d.,]*(?:e[-+]?\d*)?$/i;

/** A handler's graph whose writes run through `around`. */
export function marklessWatchedGraph(graph: WritingGraph, around: (write: () => unknown, operation: Parameters<Write>[0]) => unknown): WritingGraph {
	const watched = { ...graph, marklessPageGraph: graph.marklessPageGraph ?? graph } as WritingGraph;
	for (const method of WRITES) watched[method] = (operation) => around(() => graph[method]!(operation), operation);
	return watched;
}

// Fields whose row a state write is painting now, inside the handler that made it.
const painting = new WeakSet<object>();

/** A handler's context, for a number field in a list row: the row writes `value` as text, so the field itself leaves that write out. */
export function marklessRowNumberField<Context extends HandlerContext>(context: Context): Context {
	const field = (context.element ?? (context.event as Event | undefined)?.target) as NumberField | undefined;
	const { graph } = context;
	if (!field || !graph) return context;
	const native = Object.getPrototypeOf(field) as object;
	if (!Object.hasOwn(field, 'value')) Object.defineProperty(field, 'value', {
		configurable: true,
		get: () => Reflect.get(native, 'value', field) as unknown,
		set(value: unknown) {
			const number = value !== '' && NUMBER_TEXT.test(field.value) ? Number(value) : NaN;
			// What a handler writes to the field itself always lands.
			if ((!currentDispatch() || painting.has(field)) && marklessNumberHeld(field, Number.isNaN(number) ? value : number)) field.__mW!.set('value', value);
			else Reflect.set(native, 'value', value, field);
		},
	});
	const painted = marklessWatchedGraph(graph, (write) => {
		painting.add(field);
		try {
			return write();
		} finally {
			painting.delete(field);
		}
	});
	return { ...context, graph: painted };
}

/** Whether text typed in a field already says `value`, or is a number only half there. */
export function marklessReadsAs(field: HTMLInputElement, text: string, value: unknown): boolean {
	if (field.validity?.badInput || text === String(value ?? '')) return true;
	// `Number('')` is 0, and an emptied field is on its way to another number.
	if (text === '') return value === 0 || Number.isNaN(value);
	return (
		value !== '' &&
		(typeof value === 'number' || field.type === 'number') &&
		(HALF_TYPED.test(text) || Number(text.replace(',', '.')) === Number(value))
	);
}

export function marklessSettleOnLeave(field: NumberField): true {
	field.addEventListener('blur', settle, { once: true });
	return true;
}

function settle({ target }: Event): void {
	const field = target as NumberField;
	const shown = field.__mW?.get('value') ?? field.defaultValue;
	const number = shown === '' ? shown : Number(shown);
	if (!Number.isNaN(number) && marklessReadsAs(field, field.value, number)) field.value = String(shown);
}
