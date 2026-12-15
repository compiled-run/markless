import * as v from 'valibot';

export const trades = [
	'plumbing',
	'electrical',
	'heating',
	'roofing',
	'locksmith',
	'glazing',
] as const;

export const Trade = v.pipe(
	v.string('Choose a trade'),
	v.trim(),
	v.picklist(trades, `Choose one of ${trades.join(', ')}`),
);

export type Trade = (typeof trades)[number];
