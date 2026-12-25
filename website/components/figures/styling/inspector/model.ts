// What the reader has picked, the tree and rule the inspector shows for it, and the sentence the live region speaks after each pick.
import type { File, Scopes } from '../two-files/model.ts';

export type { File, Scopes };
export type Pick = File | 'none';

export const FILES: Record<File, string> = { profile: 'profile.tsrx', product: 'product.tsrx' };
/** The line of each file the .card rule starts on. */
export const LINE = 4;
/** The colour each file's .card rule gives its card. */
export const COLOURS: Record<File, string> = { profile: 'pink', product: 'khaki' };

const CARDS: Record<File, string> = { profile: 'profile card', product: 'product card' };

export function describePick(pick: File, scopes: Scopes): string {
	const scope = scopes[pick];
	return `Picked the ${CARDS[pick]}. The inspector shows <div class="card ${scope}">, and the one rule on it is .card.${scope}, from ${FILES[pick]} line ${LINE}: background ${COLOURS[pick]}.`;
}

export const SHUT = 'Closed the main element in the tree. Nothing is picked.';
export const OPENED = 'Opened the main element in the tree: two div elements with the class card, each with its own added class.';
export const RESET = 'Nothing is picked, and the tree is closed.';
