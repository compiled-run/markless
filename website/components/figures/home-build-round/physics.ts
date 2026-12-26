export const rad = Math.PI / 180;
export const nine = { x: 317, y: 146 };
export const white = { x: 245, y: 204 };
const radius = 24;
const left = 55 + radius;
const right = 642 - radius;
const top = 48 + radius;
const bottom = 260 - radius;
const pocketX = [49, 348, 648] as const;
const pocketY = [47, 259] as const;
const mouth = 16;
const cushion = 0.82;
const railDrag = 0.97;
const friction = 248;
export const fps = 240;
const dt = 1 / fps;
const bankAngle =
	-Math.atan2(nine.y - top + ((pocketY[1] - top) * railDrag) / cushion, pocketX[2] - nine.x) / rad;
export const tapPower = 0.56;

export type Point = { x: number; y: number };
export type Layout = { white: Point; nine: Point; turn: number };
export const rack = { white, nine, turn: 0 };
function ball(at: Point) {
	return { x: at.x, y: at.y, vx: 0, vy: 0, travel: 0, pocket: '', drop: 0, banks: 0 };
}
type Ball = ReturnType<typeof ball>;

export function cut(angle: number, layout: Layout = rack) {
	const x = layout.nine.x - 2 * radius * Math.cos(angle * rad) - layout.white.x;
	const y = layout.nine.y - 2 * radius * Math.sin(angle * rad) - layout.white.y;
	return Math.atan2(y, x) / rad;
}

export const opening = cut(bankAngle);

export function launch(angle: number, power: number, layout: Layout = rack) {
	const cue = ball(layout.white);
	const speed = 210 + 680 * power;
	cue.vx = speed * Math.cos(angle * rad);
	cue.vy = speed * Math.sin(angle * rad);
	return { white: cue, nine: ball(layout.nine), contacts: 0, frame: 0 };
}
export type Table = ReturnType<typeof launch>;

function rebound(b: Ball, nx: number, ny: number, depth: number) {
	const normal = b.vx * nx + b.vy * ny;
	if (normal >= 0) return;
	b.x += 2 * nx * depth;
	b.y += 2 * ny * depth;
	b.vx = railDrag * b.vx - (railDrag + cushion) * normal * nx;
	b.vy = railDrag * b.vy - (railDrag + cushion) * normal * ny;
	b.banks++;
}

// A ball can graze the rounded end of either cushion before reaching the opening.
function jaw(b: Ball, x: number, y: number) {
	const dx = b.x - x, dy = b.y - y;
	const d = Math.hypot(dx, dy);
	if (d > 0 && d < radius) rebound(b, dx / d, dy / d, radius - d);
}

export function pocketCenter(at: Point) {
	return {
		x: Math.abs(at.x - pocketX[1]) < 150 ? pocketX[1] : at.x < pocketX[1] ? pocketX[0] : pocketX[2],
		y: at.y < 150 ? pocketY[0] : pocketY[1],
	};
}

function rails(b: Ball, distance: number) {
	if (b.x > left && b.x < right && b.y > top && b.y < bottom) return;
	const { x, y } = pocketCenter(b);
	const middle = x === pocketX[1];
	const west = x === pocketX[0];
	const north = y === pocketY[0];
	const dx = b.x - x, dy = b.y - y;
	if (dx * dx + dy * dy <= mouth * mouth) {
		// Drop at the closest point on this shot, without steering toward the centre.
		const speed = Math.hypot(b.vx, b.vy);
		const past = speed ? (dx * b.vx + dy * b.vy) / speed : 0;
		if (past < 0) return;
		const back = speed ? Math.min(distance, past) / speed : 0;
		b.x -= b.vx * back;
		b.y -= b.vy * back;
		b.pocket = (north ? 'top ' : 'bottom ') + (middle ? 'middle' : west ? 'left' : 'right');
		b.vx = b.vy = 0;
		return;
	}

	const end = north ? top : bottom;
	const side = west ? left : right;
	const inwardY = north ? 1 : -1;
	const inwardX = west ? 1 : -1;
	const gap = middle ? 39 : 45;
	if (Math.abs(dx) >= gap) {
		const depth = (end - b.y) * inwardY;
		if (depth >= 0) rebound(b, 0, inwardY, depth);
	} else {
		jaw(b, x + (dx < 0 ? -gap : gap), end - inwardY * radius);
	}
	if (!middle) {
		if (Math.abs(dy) >= 39) {
			const depth = (side - b.x) * inwardX;
			if (depth >= 0) rebound(b, inwardX, 0, depth);
		} else {
			jaw(b, side - inwardX * radius, y + inwardY * 39);
		}
	}
	// Outside the mouth, the back of the rim acts as a stop.
	if (dy * inwardY < 0) rebound(b, 0, inwardY, Math.abs(dy));
	if (!middle && dx * inwardX < 0) rebound(b, inwardX, 0, Math.abs(dx));
}

function roll(b: Ball) {
	if (b.pocket) {
		b.drop = Math.min(1, b.drop + dt / 0.2);
		return;
	}
	const speed = Math.hypot(b.vx, b.vy);
	if (!speed) return;
	const next = Math.max(0, speed - friction * dt);
	const distance = (speed + next) * 0.5 * Math.min(dt, speed / friction);
	b.travel += distance;
	b.x += (b.vx * distance) / speed;
	b.y += (b.vy * distance) / speed;
	b.vx = next ? (b.vx * next) / speed : 0;
	b.vy = next ? (b.vy * next) / speed : 0;
	rails(b, distance);
}

// Rewind to first contact so a thin cut keeps its angle even on a fast stroke.
function collide(a: Ball, b: Ball) {
	if (a.pocket || b.pocket) return false;
	const dx = b.x - a.x,
		dy = b.y - a.y;
	const gap = dx * dx + dy * dy - 4 * radius * radius;
	if (gap > 0) return false;
	const vx = a.vx - b.vx,
		vy = a.vy - b.vy;
	const approach = dx * vx + dy * vy;
	if (approach <= 0) return false;
	const back = -gap / (approach + Math.sqrt(approach * approach - gap * (vx * vx + vy * vy)));
	const nx = (dx + back * vx) / (2 * radius);
	const ny = (dy + back * vy) / (2 * radius);
	const impulse = 0.975 * (vx * nx + vy * ny);
	a.vx -= nx * impulse;
	a.vy -= ny * impulse;
	b.vx += nx * impulse;
	b.vy += ny * impulse;
	a.x -= nx * impulse * back;
	a.y -= ny * impulse * back;
	b.x += nx * impulse * back;
	b.y += ny * impulse * back;
	return true;
}

export function step(table: Table) {
	roll(table.white);
	roll(table.nine);
	if (collide(table.white, table.nine)) table.contacts++;
	table.frame++;
}

function moving(b: Ball) {
	return b.pocket ? b.drop < 1 : b.vx !== 0 || b.vy !== 0;
}

export function rolling(table: Table) {
	return moving(table.white) || moving(table.nine);
}

export function trajectory(angle: number, power = tapPower, layout: Layout = rack) {
	const table = launch(angle, power, layout);
	const path: Point[] = [layout.nine];
	const lead: Point[] = [layout.white];
	const approach: Point[] = [];
	const banks: Point[] = [];
	const b = table.nine;
	const cue = table.white;
	while (rolling(table)) {
		const hits = table.contacts;
		step(table);
		if (!hits && cue.banks > approach.length) {
			const point = { x: cue.x, y: cue.y };
			approach.push(point);
			lead.push(point);
		}
		if (!hits && table.contacts) lead.push({ x: cue.x, y: cue.y });
		if (b.banks > banks.length) {
			const point = { x: b.x, y: b.y };
			path.push(point);
			banks.push(point);
		} else if (table.contacts > hits && hits > 0) {
			path.push({ x: b.x, y: b.y });
		}
	}
	path.push({ x: b.x, y: b.y });
	if (!table.contacts) lead.push({ x: cue.x, y: cue.y });
	return {
		path,
		banks,
		pocket: b.pocket,
		lead,
		approach,
		contacts: table.contacts,
		scratch: cue.pocket,
	};
}
