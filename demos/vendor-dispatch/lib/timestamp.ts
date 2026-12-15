import * as v from 'valibot';

export const Timestamp = v.pipe(
	v.union([
		v.date(),
		v.pipe(v.string(), v.isoTimestamp('Enter a time like 2026-01-05T09:00:00Z')),
	]),
	v.transform((value) => new Date(value)),
);
