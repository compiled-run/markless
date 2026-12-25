// The two files, the colours a swatch press steps through, and the sentence the live region speaks after each edit.
export type File = 'profile' | 'product';

/** The class Markless adds to each file's elements, as the compiler made it for that file's path. */
export type Scopes = { readonly profile: string; readonly product: string };

export const FILES: Record<File, string> = { profile: 'profile.tsrx', product: 'product.tsrx' };

/** The values a swatch press writes into each file's rule, in order; real CSS colour names, and no colour appears in both files. */
export const COLOURS = {
	profile: ['pink', 'plum', 'peachpuff'],
	product: ['khaki', 'palegreen', 'lightblue'],
} as const satisfies Record<File, readonly string[]>;
export type Colour = (typeof COLOURS)[File][number];

/** The colour a file's rule holds after `edits` presses. */
export function colourOf(file: File, edits: number): Colour {
	const list = COLOURS[file];
	return list[edits % list.length] ?? list[0];
}

const CARDS: Record<File, string> = { profile: 'profile card', product: 'product card' };

export function describeEdit(file: File, edits: number, other: number, scopes: Scopes): string {
	const mine = colourOf(file, edits);
	const theirs = colourOf(file === 'profile' ? 'product' : 'profile', other);
	const rest = file === 'profile' ? 'product' : 'profile';
	return `${FILES[file]} now says background: ${mine}. The ${CARDS[file]} is ${mine} and the ${CARDS[rest]} stays ${theirs}, because Markless ends this rule with .${scopes[file]}, a class only the ${CARDS[file]} has.`;
}

export const RESET = 'Both files are back to how they started: the profile card is pink and the product card is khaki.';
