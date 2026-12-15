import * as v from 'valibot';

const largestId = Number.MAX_SAFE_INTEGER;
const tooLargeId = `Enter a whole number no larger than ${largestId}`;
const oneLine = /^[^\p{Cc}]*$/u;
const linesOfText = /^(?:[^\p{Cc}]|[\t\n\r])*$/u;
const largestPayload = 20_000;

export const Timestamp = v.pipe(
	v.union([
		v.date(),
		v.pipe(v.string(), v.isoTimestamp('Enter a time like 2026-01-05T09:00:00Z')),
	]),
	v.transform((value) => new Date(value)),
);

export const IdText = v.pipe(
	v.string('Enter a whole number above 0'),
	v.regex(/^[1-9]\d*$/, 'Enter a whole number above 0'),
	v.maxLength(String(largestId).length, tooLargeId),
	v.transform(Number),
	v.safeInteger(tooLargeId),
);

export const IdParams = v.object({ id: IdText });

export function Query<Entries extends v.ObjectEntries>(entries: Entries) {
	const known = Object.keys(entries).join(', ');
	return v.strictObject(entries, `Ask only for ${known}`);
}

export function PageSize(usual: number, largest: number) {
	return v.optional(
		v.pipe(
			v.string(),
			v.regex(/^\d+$/, 'Enter a whole number'),
			v.transform(Number),
			v.minValue(1, 'Ask for at least 1'),
			v.maxValue(largest, `Ask for at most ${largest}`),
		),
		String(usual),
	);
}

export const Id = v.pipe(
	v.number('Enter an id'),
	v.safeInteger(tooLargeId),
	v.minValue(1, 'Enter a whole number above 0'),
);

export const largestCents = 1_000_000_000;

export const Cents = v.pipe(
	v.number('Enter an amount in cents'),
	v.safeInteger('Enter whole cents'),
	v.minValue(1, 'Enter an amount above zero'),
	v.maxValue(largestCents, 'Enter an amount no larger than £10,000,000.00'),
);

export function Text(largest: number, emptyMessage: string) {
	return v.pipe(
		v.string(emptyMessage),
		v.trim(),
		v.nonEmpty(emptyMessage),
		v.maxLength(largest, `Keep it to ${largest} characters`),
		v.regex(oneLine, 'Remove the control characters'),
	);
}

export function LongText(largest: number, emptyMessage: string) {
	return v.pipe(
		v.string(emptyMessage),
		v.trim(),
		v.nonEmpty(emptyMessage),
		v.maxLength(largest, `Keep it to ${largest} characters`),
		LinesOfText,
	);
}

export const LinesOfText = v.regex(linesOfText, 'Remove the control characters');

export const notStorable = `Keep the payload under ${largestPayload} characters, with no NUL characters`;

export const JsonPayload = v.pipe(
	v.record(v.string(), v.unknown()),
	v.check((payload) => isStorable(payload), notStorable),
);

export const Actor = v.pipe(
	v.string('Enter who is acting'),
	v.maxLength(100, 'Keep the actor to 100 characters'),
	v.regex(/^user:[^\s\p{Cc}]+$/u, 'Enter the actor as user:<id>'),
);

export function isStorable(payload: object): boolean {
	const json = JSON.stringify(payload);
	return json.length <= largestPayload && !json.includes('\\u0000');
}
