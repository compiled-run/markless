/** What typing or a choice changes on a form field, so a handler that runs later would no longer find it. */
export const FIELD_PROPERTIES = [
	'checked',
	'selectedIndex',
	'selectionEnd',
	'selectionStart',
	'value',
	'valueAsDate',
	'valueAsNumber',
] as const;

export type FieldProperty = (typeof FIELD_PROPERTIES)[number];

/** On an event record: the properties of the event's form field its handlers read or write. */
export type FieldReads = { readonly fieldReads?: ReadonlyArray<FieldProperty> };
