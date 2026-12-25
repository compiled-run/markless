import type { Door } from './rooms.ts';

type Through = (door: Door) => void;

export const pads = [
	{ way: -1, name: 'left', label: 'Walk left' },
	{ way: 1, name: 'right', label: 'Walk right' },
];

// His feet, in units of the 240-unit hall; the
// room he is in; the way he walks; the spot a
// click sent him to.
let x = 120;
let room: Door | undefined;
let way = 0;
let target: number | undefined;
let last = 0;
let hall: HTMLElement | undefined;
let go: Through = () => {};

const SPEED = 120;

// Where each door puts him: in the room behind
// it, or back in the corridor beside it.
const sides: Record<
	Door,
	{ inRoom: number; outside: number }
> = {
	red: { inRoom: 176, outside: 64 },
	blue: { inRoom: 64, outside: 176 },
};

// Red door at the left end, blue at the right.
function edgeAt(at: number): Door | undefined {
	if (at <= 40) return 'red';
	if (at >= 200) return 'blue';
	return undefined;
}

function halt() {
	way = 0;
	target = undefined;
	if (!hall) return;
	delete hall.dataset.walking;
	delete hall.dataset.held;
}

// A door he reaches takes him through it; in a
// room, the far wall is no way out.
function through() {
	const edge = edgeAt(x);
	if (!edge || edge === room) return;
	const door = room ?? edge;
	const side = sides[door];
	x = room ? side.outside : side.inRoom;
	room = room ? undefined : edge;
	if (target !== undefined) halt();
	go(door);
}

function step(now: number) {
	if (!way || !hall) return;
	x += (way * SPEED * (now - last)) / 1000;
	x = Math.min(228, Math.max(12, x));
	last = now;
	const aim = target;
	if (aim !== undefined && (aim - x) * way <= 0) {
		x = aim;
		halt();
	}
	through();
	hall.style.setProperty('--x', `${x}`);
	requestAnimationFrame(step);
}

function start(
	event: Event,
	to: number,
	then: Through,
) {
	const scene = event.currentTarget;
	if (!(scene instanceof HTMLElement)) return;
	hall = scene;
	go = then;
	hall.dataset.walking = '';
	hall.style.setProperty('--facing', `${to}`);
	const still = way === 0;
	way = to;
	last = performance.now();
	if (still) requestAnimationFrame(step);
}

// Holding an arrow key or a pad key walks him
// evenly; key repeats change nothing.
function hold(
	event: Event,
	to: number,
	then: Through,
) {
	target = undefined;
	start(event, to, then);
	if (hall) hall.dataset.held = `${to}`;
}

export function key(
	event: KeyboardEvent,
	then: Through,
) {
	if (
		event.key !== 'ArrowLeft' &&
		event.key !== 'ArrowRight'
	) return;
	event.preventDefault();
	if (event.repeat) return;
	const to = event.key === 'ArrowLeft' ? -1 : 1;
	hold(event, to, then);
}

export function press(
	event: PointerEvent,
	then: Through,
) {
	const pad = event.target;
	if (!(pad instanceof HTMLElement)) return;
	const to = Number(pad.dataset.way);
	if (to) hold(event, to, then);
}

function stop() {
	if (target === undefined) halt();
}

// A finger or mouse leaving a pad key lets go.
export function lift(event: PointerEvent) {
	const pad = event.target;
	if (!(pad instanceof HTMLElement)) return;
	if (pad.dataset.way) stop();
}

export function release(event: KeyboardEvent) {
	const left = event.key === 'ArrowLeft';
	const right = event.key === 'ArrowRight';
	if (left && way < 0) stop();
	if (right && way > 0) stop();
}

// Focus moving to a pad key stays in the scene.
export function leave(event: FocusEvent) {
	const to = event.relatedTarget;
	const scene = event.currentTarget;
	if (!(scene instanceof HTMLElement)) return;
	if (to instanceof Node && scene.contains(to))
		return;
	halt();
}

// A click on the floor or a room sends him there;
// on a door, through it. The loading screen, the
// pad and the line under the scene do nothing.
export function click(
	event: MouseEvent,
	then: Through,
) {
	const spot = event.target;
	const scene = event.currentTarget;
	if (!(scene instanceof HTMLElement)) return;
	const onRoom = spot instanceof HTMLElement
		&& spot.dataset.room;
	if (spot !== scene && !onRoom) return;
	const box = scene.getBoundingClientRect();
	const unit = box.width / 240;
	const top = event.clientY - box.top;
	if (top > 240 * unit) return;
	const at = (event.clientX - box.left) / unit;
	target = spotAt(at);
	if (Math.abs(target - x) < 1) return halt();
	start(event, Math.sign(target - x), then);
}

// A click on a door aims past its edge.
function spotAt(at: number) {
	if (at < 60) return 24;
	if (at > 180) return 216;
	return at;
}
