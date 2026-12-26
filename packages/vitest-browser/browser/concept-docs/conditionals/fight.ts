export type Turn =
	| 'menu' | 'attack' | 'scratch' | 'raise'
	| 'cast' | 'struck' | 'flee'
	| 'fallen' | 'won';

export type Fight = {
	turn: Turn;
	fled: boolean;
	boss: number;
	down: number;
};

export const moves = [
	'Fight', 'Run', 'Try again',
] as const;
type Move = (typeof moves)[number];

// Her spell takes them out in this order.
const party = ['swordsman', 'archer', 'wizard'];

// A bar holds 30 points; each attack takes one.
const bar = 30;
const full = 99 * bar;

export const start = (): Fight => ({
	turn: 'menu',
	fled: false,
	boss: full,
	down: 0,
});

export const bars = ({ boss }: Fight) =>
	Math.ceil(boss / bar);

// How full her top bar is, from 0 to 1.
const top = (boss: number) =>
	boss && (((boss - 1) % bar) + 1) / bar;

export const look = ({ boss, down }: Fight) =>
	`--top:${top(boss)};--down:${down}`;

const standing = ({ down }: Fight) =>
	party.length - down;

const to = (fight: Fight, turn: Turn): Fight =>
	({ ...fight, turn });

const over = ({ turn }: Fight) =>
	turn === 'fallen' || turn === 'won';

function chosen(fight: Fight, move: Move): Fight {
	if (move === 'Try again')
		return over(fight) ? start() : fight;
	if (fight.turn !== 'menu') return fight;
	if (move === 'Run')
		return fight.fled ? fight : to(fight, 'flee');
	return to({ ...fight, fled: false }, 'attack');
}

const scratched = (fight: Fight): Fight => ({
	...fight,
	boss: Math.max(0, fight.boss - standing(fight)),
});

// What follows each moment once it is over.
function after(fight: Fight): Fight {
	switch (fight.turn) {
		case 'attack': {
			const hurt = scratched(fight);
			const next = hurt.boss ? 'scratch' : 'won';
			return to(hurt, next);
		}
		case 'scratch':
			return to(fight, 'raise');
		case 'raise':
			return to(fight, 'cast');
		case 'cast': {
			const down = fight.down + 1;
			return { ...to(fight, 'struck'), down };
		}
		case 'struck': {
			const gone = standing(fight) === 0;
			return to(fight, gone ? 'fallen' : 'menu');
		}
		case 'flee':
			return { ...to(fight, 'menu'), fled: true };
		default:
			return fight;
	}
}

type Line = Exclude<Turn, 'struck'>;

const lines: Record<Line, string> = {
	menu: 'Fight or run?',
	attack: 'They give it everything.',
	scratch: "She didn't notice.",
	raise: "She isn't even looking.",
	cast: 'She yawns.',
	flee: 'They run.',
	fallen: 'The party has fallen.',
	won: "She didn't see that coming.",
};

export function say({ turn, fled, down }: Fight) {
	if (fled) return 'She waves goodbye.';
	if (turn === 'struck')
		return `The ${party[down - 1]} is down.`;
	return lines[turn];
}

// These write the fight they are given.
export function act(fight: Fight, move: Move) {
	Object.assign(fight, chosen(fight, move));
}

export function next(fight: Fight) {
	Object.assign(fight, after(fight));
}
