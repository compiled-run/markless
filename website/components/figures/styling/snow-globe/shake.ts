// The globe in a hand: it lags the pointer and springs back, and loose flakes are thrown up, swirl inside the glass, then drift down and settle. Writes transforms, and data-slosh on each jolt that throws flakes up.
import { REACH } from './model.ts';

export type Bowl = { cx: number; cy: number; r: number; width: number; floorFrom: number; floorStep: number; floor: number[] };
export type FlakeArt = { id: number; x: number; y: number; r: number; sink: number; sway: number; phase: number };

type Flake = { art: FlakeArt; x: number; y: number; vx: number; vy: number; up: boolean; shown: number };

const STIFF = 1300;
const DAMP = 15;
const LAG = 16;
const WATER = 1.5;
const KICK = 500;
/** At most one slosh signal per this many ms, so a hard shake reads as sloshes rather than a buzz. */
const SLOSH_GAP = 250;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function snowGlobe(bowl: Bowl, art: readonly FlakeArt[], globe: () => HTMLElement | undefined, flakeEls: () => readonly SVGElement[]) {
	const flakes: Flake[] = art.map((one) => ({ art: one, x: one.x, y: one.y, vx: 0, vy: 0, up: false, shown: 0 }));
	const reach = REACH / 2;
	let held = false;
	let target = 0;
	let x = 0;
	let v = 0;
	let seen = 0;
	let swirl = 0;
	let knocked = false;
	let startX = 0;
	let lastX = 0;
	let scale = 1;
	let travel = 0;
	let frame = 0;
	let last = 0;
	let sloshed = -Infinity;

	const floorAt = (fx: number) => {
		const i = Math.round((fx - bowl.floorFrom) / bowl.floorStep);
		return bowl.floor[Math.max(0, Math.min(bowl.floor.length - 1, i))] ?? bowl.cy + bowl.r;
	};

	function throwUp(push: number, strength: number) {
		const resting = flakes.filter((one) => !one.up);
		const count = Math.min(resting.length, Math.round(strength * 22));
		for (let k = 0; k < count; k++) {
			const one = resting.splice(Math.floor(Math.random() * resting.length), 1)[0];
			if (!one) break;
			const lift = Math.min(1.4, 0.5 + strength);
			one.up = true;
			one.vx = -Math.sign(push) * (25 + Math.random() * 70) * lift;
			one.vy = -(90 + Math.random() * 210) * lift;
		}
		swirl = Math.max(-1, Math.min(1, swirl + Math.sign(push) * Math.min(1, strength) * 0.5));
	}

	function step(dt: number, now: number) {
		if (held) {
			const next = x + (target - x) * (1 - Math.exp(-dt * LAG));
			v = (next - x) / dt;
			x = next;
		} else {
			v += (-STIFF * x - DAMP * v) * dt;
			x += v * dt;
		}
		const jolt = (v - seen) / dt;
		seen = v;
		if ((held || knocked) && Math.abs(jolt) > KICK) {
			throwUp(jolt, Math.abs(jolt) / 6000);
			if (now - sloshed > SLOSH_GAP) {
				sloshed = now;
				const body = globe();
				if (body) body.dataset.slosh = String(Math.round(now));
			}
		}
		knocked = false;
		swirl *= Math.exp(-dt * 4);
		const drag = Math.exp(-dt * WATER);
		for (const one of flakes) {
			if (!one.up) {
				one.shown = Math.max(0, one.shown - dt * 4);
				continue;
			}
			one.shown = Math.min(1, one.shown + dt * 10);
			const dx = one.x - bowl.cx;
			const dy = one.y - bowl.cy;
			const d = Math.hypot(dx, dy) || 1;
			one.vx += (-jolt * 0.04 + (-dy / d) * swirl * 260) * dt;
			one.vy += ((dx / d) * swirl * 260 + one.art.sink * (1 - Math.min(0.5, Math.abs(swirl)))) * dt;
			if (one.vy > 0) one.vx += Math.sin(now * one.art.sway * 0.002 + one.art.phase) * 40 * dt;
			one.vx *= drag;
			one.vy *= drag;
			one.x += one.vx * dt;
			one.y += one.vy * dt;
			const room = bowl.r - one.art.r - 2;
			const ex = one.x - bowl.cx;
			const ey = one.y - bowl.cy;
			const out = Math.hypot(ex, ey);
			if (out > room) {
				const nx = ex / out;
				const ny = ey / out;
				one.x = bowl.cx + nx * room;
				one.y = bowl.cy + ny * room;
				const along = one.vx * nx + one.vy * ny;
				one.vx -= nx * along * 1.3;
				one.vy -= ny * along * 1.3;
			}
			const ground = floorAt(one.x) - one.art.r;
			if (one.y >= ground && one.vy >= 0) {
				one.y = ground;
				one.up = false;
			}
		}
	}

	function paint() {
		const body = globe();
		if (body) {
			body.style.translate = ((x / bowl.width) * 100).toFixed(3) + '% 0';
			body.style.rotate = (x * 0.32 + v * 0.004).toFixed(3) + 'deg';
		}
		const els = flakeEls();
		for (const one of flakes) {
			const el = els[one.art.id];
			if (!el) continue;
			el.style.transform = 'translate(' + (one.x - one.art.x).toFixed(2) + 'px,' + (one.y - one.art.y).toFixed(2) + 'px)';
			el.style.opacity = one.shown.toFixed(2);
		}
	}

	function loop(now: number) {
		const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000));
		last = now;
		step(dt, now);
		paint();
		const still = !held && Math.abs(x) < 0.05 && Math.abs(v) < 0.5 && flakes.every((one) => !one.up && one.shown === 0);
		if (still) {
			x = 0;
			v = 0;
			seen = 0;
			paint();
			frame = 0;
			return;
		}
		frame = requestAnimationFrame(loop);
	}

	function run() {
		if (calm() || frame) return;
		last = performance.now();
		frame = requestAnimationFrame(loop);
	}

	return {
		grab(clientX: number, artPerPixel: number) {
			held = true;
			startX = clientX;
			lastX = clientX;
			scale = artPerPixel;
			travel = 0;
			target = x;
			run();
		},
		drag(clientX: number) {
			if (!held) return;
			travel += Math.abs(clientX - lastX) * scale;
			lastX = clientX;
			target = Math.max(-reach, Math.min(reach, (clientX - startX) * scale * 0.4));
		},
		/** Lets go and returns how far the hand travelled, in design units. */
		release(): number {
			held = false;
			target = 0;
			run();
			return travel * 2;
		},
		/** One shake from the keyboard or a tap: a sideways knock, then the same throw and settle. */
		knock(direction: number) {
			v += direction * 320;
			knocked = true;
			run();
		},
		isHeld: () => held,
	};
}

const hands = new WeakMap<HTMLElement, ReturnType<typeof snowGlobe>>();

/** The one motion for this globe element, made on first use. */
export function handFor(globe: HTMLElement, bowl: Bowl, art: readonly FlakeArt[], flakeEls: () => readonly SVGElement[]) {
	const known = hands.get(globe);
	if (known) return known;
	const made = snowGlobe(bowl, art, () => globe, flakeEls);
	hands.set(globe, made);
	return made;
}
