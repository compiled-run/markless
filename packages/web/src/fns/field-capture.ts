import type { FieldProperty } from './field-properties.ts';

export type FieldElement = Element & { __mF?: FieldSnapshot };
export type FieldValues = Partial<Record<FieldProperty, unknown>>;
/** A form field as it was at one event; `next` is the same field at the event after it. */
export type FieldSnapshot = {
	readonly field: FieldElement;
	readonly at: FieldValues;
	next?: FieldSnapshot;
};
export type FieldEvent = Event & { __mF?: FieldSnapshot };
type CaptureDocument = Document & {
	__mFC?: readonly [types: Set<string>, properties: Set<FieldProperty>];
};

/**
 * Notes on each event the field it happened on, for a handler whose code arrives after later typing.
 * Serialized into a served page's head, so it uses nothing outside its body. `input` is always heard:
 * a snapshot with a later one says the visitor went on editing.
 */
export function captureEventFields(
	types: ReadonlyArray<string>,
	properties: ReadonlyArray<FieldProperty>,
): void {
	const [heard, wanted] = ((document as CaptureDocument).__mFC ||= [new Set(), new Set()]);
	for (const property of properties) wanted.add(property);
	for (const type of ['input', ...types]) {
		if (heard.has(type)) continue;
		heard.add(type);
		addEventListener(
			type,
			(event) => {
				const field = event.target as FieldElement;
				const at: FieldValues = {};
				let holds = false;
				for (const property of wanted) {
					const value = (field as FieldValues)[property];
					if (value == null) continue;
					at[property] = value;
					holds = true;
				}
				if (!holds) return;
				const snapshot: FieldSnapshot = { field, at };
				if (field.__mF) field.__mF.next = snapshot;
				(event as FieldEvent).__mF = field.__mF = snapshot;
			},
			true,
		);
	}
}
