interface Point {
	x: number;
	y: number;
}

export type Game = {
	score: number;
	shots: number;
	aim: number;
	result: 'Short!' | 'Too far!' | 'Bullseye!' | '';
} & ({phase: 'rest' | 'aim' | 'flight' | 'landed'} | {phase: 'pull'; origin: Point});

export const targetAt = (score: number) => 188 + ((56 + score * 53) % 119);
const inPond = (x: number) => Math.round(Math.min(319, Math.max(169, x)));

export const opening: Game = { phase:'rest', aim:targetAt(0), score:0, shots:0, result:'' };

export function begin(game: Game, origin: Point): Game {
	if (game.phase === 'flight') return game;
	const tap = origin.x >= 149 && origin.y >= 95;
	return {...game, phase:'pull', origin, aim:tap ? inPond(origin.x) : game.aim};
}

export function pull(game: Game, at: Point): Game {
	if (game.phase !== 'pull') return game;
	const drag = Math.hypot(Math.max(0,game.origin.x-at.x), Math.max(0,at.y-game.origin.y));
	return drag < 3 ? game : {...game, aim:inPond(163+drag*2.85)};
}

export function aim(game: Game, amount: number): Game {
	if (game.phase === 'flight') return game;
	return {...game, phase:'aim', aim:inPond(game.aim + amount)};
}

export function launch(game: Game): Game {
	if (game.phase === 'flight') return game;
	return {phase:'flight', shots:game.shots+1, score:game.score, result:'', aim:game.aim};
}

export function finish(game: Game): Game {
	if (game.phase !== 'flight') return game;
	const miss = game.aim - targetAt(game.score);
	const result = miss < -14 ? 'Short!' : miss > 14 ? 'Too far!' : 'Bullseye!';
	return {...game, phase:'landed', score:game.score+(result === 'Bullseye!' ? 1 : 0), result};
}

export function flight(game: Game) {
	const strength = (game.aim - 169) / 150;
	const tilt = 4 + strength * 23;
	const distance = game.aim - 109;
	const speed = 1.12 + strength * 1.8;
	// Cubic Bézier control points for y(t) = (1 + speed)t² - speed·t.
	const arc = 'cubic-bezier(.3333,' + (-speed/3) + ',.6667,' + ((1-speed)/3) + ')';
	return [
		'--board:' + tilt + 'deg',
		'--distance:' + distance + 'px',
		'--time:' + Math.round(480 + 210 * strength) + 'ms',
		'--arc:' + arc,
		'--rise:' + (speed*61) + 'px',
		'--turn:' + (strength > .78 ? 720 : 360) + 'deg',
		'--ring:' + targetAt(game.score) + 'px',
		'--hit:' + (game.aim - 235) + 'px',
		'--goal:' + game.aim + 'px',
	].join(';');
}

export function call(game: Game) {
	if (game.phase === 'aim' || game.phase === 'pull') {
		return 'Aim ' + game.aim + '. Ring at ' + targetAt(game.score) + '.';
	}
	if (game.phase !== 'landed') return '';
	const hits = game.score === 1 ? '1 hit' : game.score + ' hits';
	const dives = game.shots === 1 ? '1 dive' : game.shots + ' dives';
	return game.result + ' ' + hits + ' in ' + dives + '. Ring at ' + targetAt(game.score) + '.';
}
