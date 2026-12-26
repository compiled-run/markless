import { capture } from '../ink/pointer.ts';
import {
	fps,
	launch,
	nine,
	opening,
	pocketCenter,
	rack,
	rad,
	rolling,
	step,
	tapPower,
	trajectory,
	white,
	type Layout,
	type Point,
	type Table,
} from './physics.ts';

const strike = 78;
const wrap = (degrees: number) => (((degrees % 360) + 540) % 360) - 180;
const bearing = (from: Point, to: Point) => Math.atan2(to.y - from.y, to.x - from.x) / rad;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
type Grip = {
	phase: 'cue';
	pointer: number;
	initial: number;
	since: number;
	pull: number;
	start: Point;
	unit: number;
	left: number;
	top: number;
};
export type Shot = { angle: number; power: number; layout: Layout } & (
	| Grip
	| { phase: 'ready' }
	| { phase: 'armed'; since: number }
	| { phase: 'rolling' | 'played'; since: number; table: Table }
);

export function ready(angle = opening, layout: Layout = rack): Shot {
	return { phase: 'ready', angle, power: tapPower, layout };
}

export function lineUp(shot: Shot) {
	if (shot.phase !== 'played') return shot;
	if (shot.table.nine.pocket || shot.table.white.pocket) return ready();
	const { white, nine } = shot.table;
	const layout = {
		white: { x: white.x, y: white.y },
		nine: { x: nine.x, y: nine.y },
		turn: shot.layout.turn + nine.travel / 24,
	};
	return ready(bearing(layout.white, layout.nine), layout);
}

export function aim(shot: Shot, degrees: number): Shot {
	if (shot.phase === 'rolling') return shot;
	const base = lineUp(shot);
	return ready(wrap(base.angle + degrees), base.layout);
}

export function arm(shot: Shot, now: number): Shot {
	if (shot.phase === 'rolling') return shot;
	const { angle, layout } = lineUp(shot);
	return { phase: 'armed', angle, layout, since: now, power: 0 };
}

export function start(shot: Shot, event: PointerEvent): Shot {
	if (
		(shot.phase !== 'ready' && shot.phase !== 'played') ||
		(shot.phase === 'played' && (shot.table.nine.pocket || shot.table.white.pocket)) ||
		!event.isPrimary ||
		event.button !== 0 ||
		!(event.currentTarget instanceof HTMLElement) ||
		!event.currentTarget.parentElement
	)
		return shot;
	const { angle, layout } = lineUp(shot);
	const rect = event.currentTarget.parentElement.getBoundingClientRect();
	const unit = 700 / rect.width;
	capture(event);
	return {
		phase: 'cue',
		angle,
		layout,
		initial: angle,
		pointer: event.pointerId,
		since: event.timeStamp,
		pull: 0,
		power: 0,
		start: { x: (event.clientX - rect.left) * unit, y: (event.clientY - rect.top) * unit },
		unit,
		left: rect.left,
		top: rect.top,
	};
}

export function move(shot: Shot, event: PointerEvent): Shot {
	if (!('pointer' in shot) || event.pointerId !== shot.pointer) return shot;
	const point = {
		x: (event.clientX - shot.left) * shot.unit,
		y: (event.clientY - shot.top) * shot.unit,
	};
	const center = shot.layout.white;
	const radius = distance(point, center);
	if (radius < 8) return shot;
	const turn = bearing(center, point) - bearing(center, shot.start);
	return {
		...shot,
		angle: wrap(shot.initial + turn),
		pull: Math.max(0, radius - distance(shot.start, center)),
	};
}

function charge(shot: Shot, now: number) {
	if (shot.phase !== 'cue' && shot.phase !== 'armed') return tapPower;
	const pull = shot.phase === 'cue' ? shot.pull / 105 : 0;
	return Math.min(1, Math.max(0, pull, (now - shot.since - 100) / 1180));
}

export function fire(shot: Shot, now: number, reduced: boolean): Shot {
	if (shot.phase === 'rolling') return shot;
	const { angle, layout } = lineUp(shot);
	const value = charge(shot, now);
	const tap =
		(shot.phase === 'cue' || shot.phase === 'armed') && now - shot.since < 135 && value < 0.05;
	const power = tap ? tapPower : value;
	const table = launch(angle, power, layout);
	if (reduced) while (rolling(table)) step(table);
	return { phase: reduced ? 'played' : 'rolling', angle, layout, power, since: now, table };
}

export function finish(shot: Shot, event: PointerEvent, reduced: boolean): Shot {
	if (!('pointer' in shot) || event.pointerId !== shot.pointer) return shot;
	if (event.type !== 'pointerup') return ready(shot.initial, shot.layout);
	return fire(move(shot, event), event.timeStamp, reduced);
}

export function active(shot: Shot) {
	return (
		shot.phase === 'rolling' ||
		((shot.phase === 'cue' || shot.phase === 'armed') && shot.power < 1)
	);
}

export function advance(shot: Shot, now: number): Shot {
	if (shot.phase === 'cue' || shot.phase === 'armed')
		return { ...shot, power: charge(shot, now) };
	if (shot.phase !== 'rolling') return shot;
	const table = { ...shot.table, white: { ...shot.table.white }, nine: { ...shot.table.nine } };
	const frames = Math.floor(((now - shot.since - strike) * fps) / 1000);
	while (table.frame < frames && rolling(table)) step(table);
	return { ...shot, table, phase: rolling(table) ? 'rolling' : 'played' };
}

const n = (value: number) => Math.round(value * 100) / 100;
const xy = (p: Point) => n(p.x) + ' ' + n(p.y);
const pair = (x: number, y: number) => n(x) + 'px ' + n(y) + 'px';
function offset(p: Point, angle: number, by: number) {
	return { x: p.x + by * Math.cos(angle), y: p.y + by * Math.sin(angle) };
}

function arrow(tip: Point, angle: number) {
	const back = (r: number, a = 0) => xy(offset(tip, angle + a, -r));
	return 'M' + back(15, -0.55) + ' L' + xy(tip) + ' L' + back(15, 0.55) +
		' M' + back(18) + ' L' + xy(tip);
}

function guide(shot: Shot) {
	const sim = trajectory(shot.angle, shot.power, shot.layout);
	const legs: { from: Point; to: Point; angle: number; lead: boolean }[] = [];
	const turns: Point[] = [];
	function trace(path: Point[], pocket: string, lead: boolean) {
		const start = path[0]!;
		for (let i = 1; i < path.length && i <= 2; i++) {
			const a = path[i - 1]!, b = path[i]!;
			const angle = bearing(a, b) * rad;
			const gap = i === 1 ? 30 : 8;
			let end = distance(a, b) - (i < path.length - 1 ? 13 : pocket ? 38 : 0);
			if (i === 2) {
				// A straight rebound would draw the same line in both directions.
				if (Math.cos(angle - bearing(start, a) * rad) < -0.94) break;
				for (const ball of [shot.layout.white, shot.layout.nine]) {
					const dx = ball.x - a.x, dy = ball.y - a.y;
					const along = dx * Math.cos(angle) + dy * Math.sin(angle);
					const across = dx * Math.sin(angle) - dy * Math.cos(angle);
					if (along > 0 && Math.abs(across) < 35)
						end = Math.min(end, along - Math.sqrt(35 * 35 - across * across));
				}
			}
			if (end > gap + 3)
				legs.push({ from: offset(a, angle, gap), to: offset(a, angle, end), angle, lead });
			if (i === 1 && i < path.length - 1 && distance(start, b) > 37) turns.push(b);
		}
	}
	const hit = sim.contacts > 0 && sim.approach.length <= 1;
	trace(sim.lead, sim.scratch, hit);
	if (hit) trace(sim.path, sim.pocket, false);
	const last = legs.findLast((leg) => distance(leg.from, leg.to) >= 20);
	const tip = last?.to ?? offset(shot.layout.white, shot.angle * rad, 10);
	if (last) last.to = offset(tip, last.angle, -18);
	const draw = (lead: boolean) => legs.filter((leg) => leg.lead === lead)
		.map(({ from, to }) => 'M' + xy(from) + ' L' + xy(to)).join(' ');
	return {
		guide: draw(false),
		approach: draw(true),
		arrow: arrow(tip, last?.angle ?? shot.angle * rad),
		dots: turns.map((p) => 'M' + n(p.x - 6) + ' ' + n(p.y) + 'a6 6 0 1 0 12 0a6 6 0 1 0 -12 0').join(' '),
	};
}

function drawBall(name: string, at: Point, origin: Point, drop: number) {
	const depth = drop * drop;
	const rim = depth > 0 ? pocketCenter(at) : undefined;
	const mask = rim ? 'circle(22px at ' + pair(rim.x, rim.y) + ')' : 'none';
	return [
		'--' + name + ':' + pair(at.x - origin.x, at.y - origin.y + 54 * depth * depth),
		'--' + name + '-mask:' + mask,
		'--' + name + '-light:' + n(1 - 0.84 * depth),
	];
}

export function plan(shot: Shot) {
	const table = 'table' in shot ? shot.table : undefined;
	const base = lineUp(shot);
	const scratch = table?.white.pocket ?? '',
		pocket = table?.nine.pocket ?? '';
	const finished = shot.phase === 'played' && !!(scratch || pocket);
	const line = finished || shot.phase === 'rolling'
		? { guide: '', dots: '', arrow: '', approach: '' }
		: guide(base);
	const heading = base.angle * rad;
	const { x, y } = base.layout.white;
	const dx = Math.cos(heading),
		dy = Math.sin(heading);
	const room = Math.min(
		dx === 0 ? Infinity : (dx > 0 ? x - 16 : x - 684) / dx,
		dy === 0 ? Infinity : (dy > 0 ? y - 15 : y - 365) / dy,
	);
	const power = base.phase === 'ready' ? 0 : shot.power * 51 + 5;
	const pull = Math.min(power, (room - 34) * 0.48);
	const length = Math.min(1, (room - pull - 34) / 184);
	const grip = pull + 34 + length * 86;
	const cue = (d: number) => pair(x - white.x - d * dx, y - white.y - d * dy);
	const style = [
		'--heading:' + n(base.angle + 38.8) + 'deg',
		'--grip-x:' + n((x - grip * dx) / 7) + '%',
		'--grip-y:' + n((y - grip * dy) / 7) + 'cqw',
		'--grip-width:' + n((length * 172 + 10) / 7) + '%',
		'--reach:' + n(length),
		'--pull:' + cue(pull + 34 * (1 - length)),
		'--contact:' + cue(24 - 34 * length),
		'--charge:' + n(shot.power),
		'--turn:' + n(shot.layout.turn + (table?.nine.travel ?? 0) / 24) + 'rad',
		...drawBall('white', table?.white ?? shot.layout.white, white, table?.white.drop ?? 0),
		...drawBall('nine', table?.nine ?? shot.layout.nine, nine, table?.nine.drop ?? 0),
	];
	return {
		...line,
		grip: shot.phase !== 'cue' && shot.phase !== 'armed' ? undefined
			: shot.power === 1 ? 'full' : shot.power > 0.03 ? 'drawing' : 'start',
		style: style.join(';'),
		contacts: table?.contacts ?? 0,
		banks: table ? table.white.banks + table.nine.banks : 0,
		pocket,
		scratch,
		dropped: table ? Number(table.nine.drop > 0.4) + Number(table.white.drop > 0.4) : 0,
		finished,
	};
}
