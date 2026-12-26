import { captureEventFields } from '../fns/field-capture.ts';
import type { FieldReads } from '../fns/field-properties.ts';

type FieldReadingEvent = FieldReads & { readonly eventName: string };

/** The capture as authored; a build serves it minified. */
export function authoredFieldCaptureSource(): string {
	return captureEventFields.toString();
}

/** The call served only when a handler among these records reads its event's form field. */
export function createInlineFieldCaptureSource(
	events: ReadonlyArray<FieldReadingEvent>,
	capture = authoredFieldCaptureSource(),
): string {
	const reading = events.filter((event) => event.fieldReads?.length);
	if (!reading.length) return '';
	const types = [...new Set(reading.map((event) => event.eventName))].filter(
		(type) => type !== 'input',
	);
	const properties = [...new Set(reading.flatMap((event) => event.fieldReads!))].sort();
	return `;(${capture})(${JSON.stringify(types)},${JSON.stringify(properties)});`;
}
