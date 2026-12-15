import * as v from 'valibot';

export const Timestamp = v.pipe(
	v.union([
		v.date(),
		v.pipe(v.string(), v.isoTimestamp('Enter a time like 2026-01-05T09:00:00Z')),
	]),
	v.transform((value) => new Date(value)),
);

export const IdText = v.pipe(
	v.string(),
	v.regex(/^[1-9]\d*$/, 'Enter a whole number above 0'),
	v.transform(Number),
);

export const IdParams = v.object({ id: IdText });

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

export const Id = v.pipe(v.number('Enter an id'), v.integer('Enter a whole number'), v.minValue(1));

export const Cents = v.pipe(
	v.number('Enter an amount in cents'),
	v.safeInteger('Enter whole cents'),
	v.minValue(1, 'Enter an amount above zero'),
);

export const Actor = v.pipe(
	v.string('Enter who is acting'),
	v.regex(/^user:\S+$/, 'Enter the actor as user:<id>'),
);
