// The array figures' values: each figure's list, the one view state a press changes with a real array method, where each item stands, and what the live region says.
export type Method = 'push' | 'pop' | 'shift' | 'splice' | 'reverse' | 'sort';
export type Beat = 'rest' | 'odd' | 'even';

export interface Spec {
	/** The variable's name, as the readout under the drawing writes it. */
	readonly name: string;
	/** Item ids at the start, front first. */
	readonly start: readonly string[];
	/** Every item id, in the order push brings them. */
	readonly pool: readonly string[];
	/** What each item id shows. */
	readonly label: Readonly<Record<string, string>>;
	readonly cap: number;
	readonly one: string;
	readonly many: string;
	/** What the list is called in a spoken sentence: "the line", "the train". */
	readonly the: string;
}

const named = (names: readonly string[]) => Object.fromEntries(names.map((n) => [n, n]));

export const TRACKS: Spec = {
	name: 'songs',
	start: ['So What', 'Freddie', 'Blue in Green'],
	pool: ['So What', 'Freddie', 'Blue in Green', 'All Blues', 'Milestones', 'Nardis'],
	label: named(['So What', 'Freddie', 'Blue in Green', 'All Blues', 'Milestones', 'Nardis']),
	cap: 6,
	one: 'song',
	many: 'songs',
	the: 'the tracklist',
};

const PEOPLE = ['Melon', 'Ram', 'Frodough', 'Linus', 'Grandalf', 'Smeagle', 'Legolass', 'Mark'];
export const QUEUE: Spec = {
	name: 'line',
	start: ['Melon', 'Ram', 'Frodough', 'Linus'],
	pool: PEOPLE,
	label: named(PEOPLE),
	cap: 5,
	one: 'person',
	many: 'people',
	the: 'the line',
};

const CARGO = ['milk', 'coal', 'mail', 'logs', 'fish', 'hay', 'gold'];
export const TRAIN: Spec = {
	name: 'train',
	start: ['milk', 'coal', 'mail', 'logs'],
	pool: CARGO,
	label: named(CARGO),
	cap: 6,
	one: 'carriage',
	many: 'carriages',
	the: 'the train',
};

const TITLES = ['Emma', 'Dune', 'Ulysses', 'Beloved', 'Kim', 'Hamlet', 'Ivanhoe'];
export const SHELF: Spec = {
	name: 'books',
	start: ['Emma', 'Dune', 'Ulysses', 'Beloved'],
	pool: TITLES,
	label: named(TITLES),
	cap: 7,
	one: 'book',
	many: 'books',
	the: 'the shelf',
};

/** Two tiles can show the same letter, so a tile's id is not its letter. */
export const TILES: Spec = {
	name: 'tiles',
	start: ['s1', 't1', 'o1', 'p1'],
	pool: ['s1', 't1', 'o1', 'p1', 's2', 'e1', 'a1'],
	label: { s1: 'S', t1: 'T', o1: 'O', p1: 'P', s2: 'S', e1: 'E', a1: 'A' },
	cap: 7,
	one: 'tile',
	many: 'tiles',
	the: 'the rack',
};

/** The list now, the list before the last accepted press, the method pressed, the item that left, the beat that restarts the motion, and when it started. */
export interface View {
	readonly items: readonly string[];
	readonly before: readonly string[];
	readonly method: Method | '';
	readonly gone: string;
	readonly beat: Beat;
	readonly at: number;
}

export const startOf = (spec: Spec): View => ({ items: spec.start, before: spec.start, method: '', gone: '', beat: 'rest', at: -1e9 });

/** How long one press plays, in milliseconds. */
export const DURATION = 760;
/** A press this soon after the last accepted one is ignored: the move lands first. */
export const GAP = DURATION + 40;

/** The next item push brings: the first one not in the list, skipping the one that has only just left. */
export const nextOf = (spec: Spec, view: View) => spec.pool.find((id) => !view.items.includes(id) && id !== view.gone);

/** Why a method cannot run on this list, as one plain sentence; '' when it can. */
export function refusal(spec: Spec, view: View, method: Method): string {
	const n = view.items.length;
	if (method === 'push' && (n >= spec.cap || !nextOf(spec, view))) return `${cap(spec.the)} is full, so push has no room. Press Escape to start again.`;
	if ((method === 'pop' || method === 'shift') && n === 0) return `${cap(spec.the)} is empty, so ${method} has nothing to take.`;
	if (method === 'splice' && n < 2) return `${cap(spec.the)} has nothing at index 1 for splice to take.`;
	return '';
}

const flip = (beat: Beat): Beat => (beat === 'odd' ? 'even' : 'odd');

/** Runs the named method on a copy of the list. A press while the last one is still moving, or one the list refuses, changes nothing. */
export function press(spec: Spec, view: View, method: Method, now: number, gap = GAP): View {
	if (now - view.at < gap || refusal(spec, view, method) !== '') return view;
	const items = [...view.items];
	let gone = '';
	if (method === 'push') items.push(nextOf(spec, view)!);
	else if (method === 'pop') gone = items.pop()!;
	else if (method === 'shift') gone = items.shift()!;
	else if (method === 'splice') gone = items.splice(1, 1)[0]!;
	else if (method === 'reverse') items.reverse();
	else items.sort((a, b) => spec.label[a]!.localeCompare(spec.label[b]!));
	return { items, before: view.items, method, gone, beat: flip(view.beat), at: now };
}

const cap = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const count = (spec: Spec, n: number) => `${cap(spec.the)} has ${n} ${n === 1 ? spec.one : spec.many}.`;
const labels = (spec: Spec, items: readonly string[]) => items.map((id) => spec.label[id]).join(', ');

/** One plain sentence for the live region after an accepted press. */
export function describe(spec: Spec, view: View): string {
	const last = spec.label[view.items.at(-1) ?? ''];
	const gone = spec.label[view.gone];
	switch (view.method) {
		case 'push':
			return `push added ${last} at the end. ${count(spec, view.items.length)}`;
		case 'pop':
			return `pop took ${gone} off the end. ${count(spec, view.items.length)}`;
		case 'shift':
			return `shift took ${gone} from the front. ${count(spec, view.items.length)}`;
		case 'splice':
			return `splice(1, 1) took ${gone} out of index 1, and the rest closed up. ${count(spec, view.items.length)}`;
		case 'reverse':
			return `reverse turned the order round: ${labels(spec, view.items)}.`;
		case 'sort':
			return view.before.join() === view.items.join() ? `sort kept the order: it was already sorted. ${labels(spec, view.items)}.` : `sort put them in order: ${labels(spec, view.items)}.`;
		default:
			return `Back to the start: ${labels(spec, view.items)}.`;
	}
}

/** The array as code, for the small readout under the drawing. */
export const readout = (spec: Spec, items: readonly string[]) => `${spec.name} = [${items.map((id) => `'${spec.label[id]}'`).join(', ')}]`;

export type Placement = 'in' | 'enter' | 'leave' | 'out';

/** Where one item is: in the list, just arriving, just leaving, or not there. */
export function placement(view: View, id: string): Placement {
	if (view.items.includes(id)) return view.before.includes(id) ? 'in' : 'enter';
	return id === view.gone ? 'leave' : 'out';
}

/** An item's classes: where it is, plus the beat so each accepted press restarts its motion once. */
export const itemClass = (view: View, id: string) => {
	const where = placement(view, id);
	return view.beat === 'rest' ? `item ${where}` : `item ${where} ${where}-${view.beat}`;
};

export interface Track {
	/** The x of each numbered slot, in the drawing's units. */
	readonly slots: readonly number[];
	/** Where an arriving item comes from, and where a leaving one goes. */
	readonly entry: number;
	readonly exit: number;
	/** How high an item lifts over the others when the order changes. */
	readonly hop: number;
	/** How high an item lifts on its way in (push) or out (by the method that took it). */
	readonly lift: Partial<Record<Method, number>>;
}

/** An item's place as CSS variables: `--x` where it ends, `--wx` where it was, `--hop` how high it lifts on the way. */
export function itemStyle(view: View, id: string, track: Track): string {
	const where = placement(view, id);
	const at = view.items.indexOf(id);
	const was = view.before.indexOf(id);
	const reorder = view.method === 'reverse' || view.method === 'sort';
	let x = track.exit;
	let wx = track.exit;
	let hop = 0;
	if (where === 'in') {
		x = track.slots[at]!;
		wx = track.slots[was]!;
		hop = reorder && at < was ? track.hop : 0;
	} else if (where === 'enter') {
		x = track.slots[at]!;
		wx = track.entry;
		hop = track.lift.push ?? 0;
	} else if (where === 'leave') {
		wx = track.slots[was]!;
		hop = view.method === '' ? 0 : (track.lift[view.method] ?? 0);
	}
	return `--x: ${x}; --wx: ${wx}; --hop: ${hop}`;
}

/** The tracklist writes by slot, not by item: the slots whose text changed re-ink, and the slot an item left is struck. */
export function slotClass(view: View, slot: number): string {
	const now = view.items[slot];
	const was = view.before[slot];
	if (now === undefined) {
		const struck = view.beat !== 'rest' && view.gone !== '' && slot === view.before.length - 1 && view.method === 'pop';
		return struck ? `slot struck struck-${view.beat}` : 'slot';
	}
	const changed = view.beat !== 'rest' && now !== was;
	return changed ? `slot on reink reink-${view.beat}` : 'slot on';
}

/** What a tracklist slot shows: its song, or the song just popped from it while it is struck through. */
export const slotText = (spec: Spec, view: View, slot: number) => spec.label[view.items[slot] ?? (slot === view.before.length - 1 && view.method === 'pop' ? view.gone : '')] ?? '';
