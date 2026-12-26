// The game store figure: who owns which games, where everyone stands, and the sentence spoken after each change.
export type Player = 'ana' | 'bo' | 'kit';
export type Game = 'moth' | 'goat' | 'tide' | 'noodle' | 'cactus';

export const PLAYERS: readonly Player[] = ['ana', 'bo', 'kit'];
export const NAME: Record<Player, string> = { ana: 'Ana', bo: 'Bo', kit: 'Kit' };
export const OWNED: Record<Player, readonly Game[]> = {
	ana: ['noodle', 'tide', 'moth'],
	bo: ['goat', 'cactus'],
	kit: ['cactus', 'noodle', 'goat', 'moth'],
};
export const TITLE: Record<Game, string> = {
	moth: 'Moth Lantern',
	goat: 'Rally Goat',
	tide: 'Tide Keeper',
	noodle: 'Sky Noodle',
	cactus: 'Cactus Kart',
};

/** Left edge of each player's 112.5-unit box in the 720-unit frame: where they wait, and the spot in front of the library. */
export const HOME: Record<Player, number> = { ana: 6, bo: 104, kit: 202 };
export const AT_LIBRARY = 518;

export const gamesOn = (shelf: Player, prerendered: boolean): readonly Game[] => (prerendered ? [] : OWNED[shelf]);

export function said(visitor: Player, prerendered: boolean): string {
	const name = NAME[visitor];
	if (prerendered) return `${name} opened /library and got the file made at build time. The build was signed in as nobody, so it has no games.`;
	const games = OWNED[visitor].map((game) => TITLE[game]).join(', ');
	return `${name} opened /library and it was made for that visit: ${games}.`;
}

export const STUCK = 'The library is now prerendered: made once at build time, when nobody was signed in.';
export const UNSTUCK = 'The library is made on each visit again.';
