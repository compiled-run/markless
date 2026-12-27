type Kind =
	| 'fire' | 'water' | 'leaf' | 'ice' | 'normal';
type Effect = 'super' | 'weak' | 'plain';
type Move = { kind: Kind; power: number };
type Side = { name: string; kind: Kind };

export type Turn =
	| 'menu' | 'you' | 'hit' | 'miss'
	| 'foe' | 'struck' | 'won' | 'lost';

export type Fight = {
	move: string;
	reply: string;
	turn: Turn;
	hp: { you: number; foe: number };
};

export const moves = [
	'pounce', 'downpour', 'wiggle', 'fireball',
];

const book = new Map<string, Move>([
	['fireball', { kind: 'fire', power: 30 }],
	['downpour', { kind: 'water', power: 30 }],
	['pounce', { kind: 'normal', power: 25 }],
	['snowball', { kind: 'ice', power: 30 }],
	['thorn whip', { kind: 'leaf', power: 40 }],
	['dew spray', { kind: 'water', power: 30 }],
]);
const still: Move = { kind: 'normal', power: 0 };

export const kind = (move: string) =>
	(book.get(move) ?? still).kind;

const pip: Side = { name: 'Pip', kind: 'fire' };
const sprig: Side = {
	name: 'Sprig',
	kind: 'leaf',
};

// Each kind beats one other kind.
const beats: Partial<Record<Kind, Kind>> = {
	fire: 'leaf',
	leaf: 'water',
	water: 'fire',
	ice: 'leaf',
};

function effect(move: string, { kind }: Side) {
	const used = (book.get(move) ?? still).kind;
	if (beats[used] === kind) return 'super';
	if (used === kind || beats[kind] === used)
		return 'weak';
	return 'plain';
}

const times: Record<Effect, number> = {
	super: 2,
	weak: 0.5,
	plain: 1,
};

function hurt(
	hp: number, move: string, to: Side,
) {
	const { power } = book.get(move) ?? still;
	const lost = power * times[effect(move, to)];
	return Math.max(0, hp - Math.round(lost));
}

// Sprig whips while healthy and sprays once hurt.
const replyAt = (hp: number) =>
	hp > 50 ? 'thorn whip' : 'dew spray';

export const start = (): Fight => ({
	move: '',
	reply: '',
	turn: 'menu',
	hp: { you: 100, foe: 100 },
});

function pick(fight: Fight, move: string): Fight {
	if (fight.turn !== 'menu') return fight;
	return { ...fight, move, turn: 'you' };
}

// Pip's attack reached Sprig: the hit lands once.
function landed(fight: Fight): Fight {
	const { turn, move, hp } = fight;
	if (turn !== 'you') return fight;
	return {
		...fight,
		turn: 'hit',
		hp: { ...hp, foe: hurt(hp.foe, move, sprig) },
	};
}

// What follows each moment once it is over.
function after(fight: Fight): Fight {
	const { turn, hp, reply } = fight;
	const to = (next: Turn): Fight =>
		({ ...fight, turn: next });
	switch (turn) {
		case 'you':
			return to('miss');
		case 'hit':
		case 'miss': {
			if (hp.foe === 0) return to('won');
			const next = replyAt(hp.foe);
			return { ...to('foe'), reply: next };
		}
		case 'foe': {
			const you = hurt(hp.you, reply, pip);
			const now = { ...hp, you };
			return { ...to('struck'), hp: now };
		}
		case 'struck':
			return to(hp.you === 0 ? 'lost' : 'menu');
		default:
			return fight;
	}
}

const verdicts: Record<Effect, string> = {
	super: "It's super effective!",
	weak: "It's not very effective…",
	plain: '',
};

const title = (move: string) =>
	move.replace(/\b\w/g, (a) => a.toUpperCase());

export function say(fight: Fight) {
	const { turn, move, reply } = fight;
	const wild = `The wild ${sprig.name}`;
	const used = `${pip.name} used ${title(move)}!`;
	const whips = `${wild} used ${title(reply)}!`;
	const hit = verdicts[effect(move, sprig)];
	const struck = verdicts[effect(reply, pip)];
	switch (turn) {
		case 'menu':
			return `What will ${pip.name} do?`;
		case 'you':
			return used;
		case 'hit':
			return hit || used;
		case 'miss':
			return 'But nothing happened!';
		case 'foe':
			return whips;
		case 'struck':
			return struck || whips;
		case 'won':
			return `${wild} fainted!`;
		case 'lost':
			return `${pip.name} fainted!`;
	}
}

export const hp = ({ hp: { foe, you } }: Fight) =>
	`--foe:${foe};--you:${you}`;

// These write the fight they are given.
export function play(fight: Fight, move: string) {
	Object.assign(fight, pick(fight, move));
}

export function land(fight: Fight) {
	Object.assign(fight, landed(fight));
}

export function next(fight: Fight) {
	Object.assign(fight, after(fight));
}

export function again(fight: Fight) {
	Object.assign(fight, start());
}
