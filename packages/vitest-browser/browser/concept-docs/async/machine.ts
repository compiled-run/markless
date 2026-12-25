// Each toy's half-width where the arms close on
// it, and how far below the hub it then hangs.
export const toys = [
	{ name: 'Whale', grip: 18, hang: 19.4 },
	{ name: 'Octopus', grip: 14, hang: 25.4 },
	{ name: 'Toast', grip: 18, hang: 31.4 },
	{ name: 'Cactus', grip: 17, hang: 25 },
	{ name: 'Cloud', grip: 19, hang: 20.8 },
];

const duck = toys.length;

// The claw holds on every third go.
let goes = 0;

// Every prize so far, the newest in the chute.
const won = [duck];

// The go in play: no new coin while it runs.
let current = { toy: -1 };
let running: Promise<Chute> | undefined;

export const start = current;

export function drop(aim: number) {
	if (!running) current = { toy: aim };
	return current;
}

export function hold(turn: { toy: number }) {
	const { grip = 18, hang = 21 } =
		toys[turn.toy] ?? {};
	const size = `--grip:${grip};--hang:${hang}`;
	return `--toy:${turn.toy};${size}`;
}

// Out of the machine once won; the newest is
// still on its way to the chute.
function spot(k: number, fresh: boolean) {
	if (!won.includes(k)) return `--k:${k}`;
	const out = `--k:${k};--out:1`;
	const flying = fresh && k === won.at(-1);
	return flying ? `${out};--won:1` : out;
}

function chute(fresh: boolean, screen?: string) {
	const last = won.at(-1) ?? duck;
	const was = won.at(-2) ?? last;
	return {
		screen: screen ?? toys[last]?.name ?? 'Duck',
		kind: fresh ? 'prize fresh' : 'prize',
		look: `--k:${last};--was:${was}`,
		pile: toys.map((_, k) => spot(k, fresh)),
	};
}

type Chute = ReturnType<typeof chute>;

export function grab(turn: { toy: number }) {
	if (turn.toy < 0)
		return Promise.resolve(chute(false));
	if (won.includes(turn.toy))
		return Promise.resolve(
			chute(false, 'Nothing there!'),
		);
	if (running) return running;
	goes++;
	const holds = goes % 3 === 0;
	running = new Promise<Chute>(
		(resolve, reject) =>
			setTimeout(() => {
				running = undefined;
				if (!holds)
					return reject(new Error('It slipped!'));
				won.push(turn.toy);
				resolve(chute(true));
			}, 1400),
	);
	return running;
}
