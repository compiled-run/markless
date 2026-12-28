export const screens = ['browser', 'phone', 'mac'] as const;
export type Screen = (typeof screens)[number];
export type Flight = {
	screen: Screen;
	phase: 'ready' | 'flying' | 'falling' | 'over';
	distance: number;
	time: number;
	y: number;
	velocity: number;
	beats: number;
	score: number;
	best: Record<Screen, number>;
};

export const initial: Flight = {
	screen: 'browser', phase: 'ready', distance: 0, time: 0, y: 154,
	velocity: 0, beats: 0, score: 0, best: { browser: 0, phone: 0, mac: 0 },
};
export const birdX = 137;
const floor = 264;
const gravity = 950;
const spacing = 228;
const first = 335;
const reach = 54;

export function gate(index: number, path = 0) {
	return {
		x: first + index * spacing,
		center: index === 0 ? 149 : Math.round(148 + Math.sin(index * 1.93 + path) * 38 + Math.sin(index * .46) * 9),
		gap: Math.max(115, 150 - index * 3),
	};
}

export function switchTo(bird: Flight, screen: Screen): Flight {
	if (bird.screen === screen) return bird;
	return { ...initial, screen, best: bird.best, beats: bird.beats };
}

export function moving(bird: Flight) {
	return bird.phase === 'flying' || bird.phase === 'falling';
}

export function flap(bird: Flight, now: number, path = 0): Flight {
	const start = bird.phase === 'flying'
		? advance(bird, now, path)
		: { ...initial, screen: bird.screen, best: bird.best, time: now };
	if (start.phase === 'falling' || start.phase === 'over') return start;
	return { ...start, phase: 'flying', beats: bird.beats + 1, velocity: -256 };
}

function integrate(bird: Flight, dt: number, path: number) {
	const speed = Math.min(385, bird.velocity + gravity * dt);
	const y = bird.y + (bird.velocity + speed) * dt / 2;
	bird.velocity = speed;
	bird.y = Math.max(19, Math.min(floor, y));
	if (y <= 19) bird.velocity = Math.max(0, speed);
	if (y >= floor) {
		bird.phase = 'over';
		return;
	}
	if (bird.phase !== 'flying') return;
	bird.distance += dt * Math.min(196, 140 + bird.score * 3);
	const next = gate(bird.score, path);
	const dx = next.x - bird.distance - birdX;
	if (dx < -reach) {
		bird.score++;
		if (bird.score > bird.best[bird.screen]) bird.best = { ...bird.best, [bird.screen]: bird.score };
	} else if (dx < reach) {
		const offset = y - next.center;
		if (offset < 14 - next.gap / 2 || offset > next.gap / 2 - 26) {
			bird.phase = 'falling';
			bird.velocity = -100;
		}
	}
}

export function advance(bird: Flight, now: number, path = 0): Flight {
	if (!moving(bird) || now <= bird.time) return bird;
	const next = { ...bird, time: now };
	// A background tab can come back minutes later. Never skip through a whole stack.
	let left = Math.min(now - bird.time, 68);
	while (left > 0 && moving(next)) {
		const step = Math.min(left, 1000 / 120);
		integrate(next, step / 1000, path);
		left -= step;
	}
	return next;
}

export function scene(bird: Flight, path = 0) {
	const tilt = bird.phase === 'over' ? 20 : Math.max(-20, Math.min(65, bird.velocity * .145));
	const travel = bird.distance;
	const values = [
		'--lift:' + bird.y.toFixed(2) + 'px',
		'--tilt:' + tilt.toFixed(1) + 'deg',
		'--far:' + (-(travel * .12 % 600)).toFixed(1) + 'px',
		'--near:' + (-(travel * .39 % 600)).toFixed(1) + 'px',
	];
	for (let slot = 0; slot < 4; slot++) {
		const cycle = Math.max(0, Math.ceil((travel - first - slot * spacing - 66) / (spacing * 4)));
		const { x, center, gap } = gate(slot + cycle * 4, path);
		values.push('--x' + slot + ':' + (x - travel).toFixed(2) + 'px',
			'--top' + slot + ':' + (center - gap / 2) + 'px',
			'--base' + slot + ':' + (center + gap / 2) + 'px');
	}
	return values.join(';');
}
