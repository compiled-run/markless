// The two cards, where a drag lands, and the sentence the live region speaks after each stroke.
export type Card = 'left' | 'right';
export type Aim = Card | 'none';

/** The class Markless adds to each file's elements, as the compiler made it for that file. */
export type Scopes = { readonly left: string; readonly right: string };

export const FILES: Record<Card, string> = { left: 'left.tsui', right: 'right.tsui' };

/** A card's face in viewBox units. */
export type Face = { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };

/** The card under a point in viewBox units, or none. */
export function cardAt(faces: Record<Card, Face>, x: number, y: number): Aim {
	for (const card of ['left', 'right'] as const) {
		const face = faces[card];
		if (x >= face.x0 && x <= face.x1 && y >= face.y0 - 8 && y <= face.y1) return card;
	}
	return 'none';
}

/** The class list a card's element carries: the added class shows once the card has been brushed. */
export function classOf(card: Card, scopes: Scopes, brushed: boolean): string {
	return brushed ? 'card ' + scopes[card] : 'card';
}

/** The pot's rule, as written and as Markless ships it. */
export function ruleOf(scopes: Scopes, shown: boolean): string {
	return shown ? '.card.' + scopes.left : '.card';
}

export function describeStroke(card: Card, scopes: Scopes): string {
	if (card === 'left') return `The paint takes on the left card. Its class is now card ${scopes.left}, and the pot's rule is .card.${scopes.left}.`;
	return `The paint runs off the right card. Its class is card ${scopes.right}, and the pot's rule only reaches ${scopes.left}.`;
}
