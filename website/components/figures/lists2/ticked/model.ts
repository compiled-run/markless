// The to-do list both phones show, the move a drag or an arrow key makes, and the sentences the live region speaks.
export const TODOS = [
	{ id: 'milk', text: 'Buy milk' },
	{ id: 'cat', text: 'Feed the cat' },
	{ id: 'taxes', text: 'Do the taxes' },
	{ id: 'gran', text: 'Call Gran' },
] as const;

export type TodoId = (typeof TODOS)[number]['id'];

/** The job already ticked when the figure loads, and the line it is on then. */
export const DONE: TodoId = 'cat';
export const DONE_LINE = 1;

/** Nobody is being dragged. */
export const NONE = -9;

export function textOf(id: string): string {
	return TODOS.find((todo) => todo.id === id)?.text ?? 'nothing';
}

/** The list with the job at `from` taken out and put back at `to`; the jobs between shift one line. */
export function move<T>(list: readonly T[], from: number, to: number): T[] {
	const next = list.slice();
	const [taken] = next.splice(from, 1);
	if (taken === undefined) return next;
	next.splice(Math.max(0, Math.min(to, next.length)), 0, taken);
	return next;
}

/** The line a drag of `dy` pixels from line `from` lands on, for lines `height` pixels tall. */
export function landing(from: number, dy: number, height: number, count: number): number {
	if (height <= 0) return from;
	return Math.max(0, Math.min(count - 1, from + Math.round(dy / height)));
}

/** A ticked line in one phone: the job it shows and its line, counted from 0. */
export type Tick = { id: string; line: number };

const lines = (ticks: readonly Tick[]) => ticks.map((tick) => `${textOf(tick.id)} on line ${tick.line + 1}`).join(' and ');

function phone(name: string, ticks: readonly Tick[]): string {
	if (!ticks.length) return `The ${name} phone has nothing ticked.`;
	return `The ${name} phone has ${lines(ticks)} ticked.`;
}

/** One move, then what is ticked in the first phone (rows told apart by the item) and the second (by their place). */
export function describeMove(id: string, to: number, first: readonly Tick[], second: readonly Tick[]): string {
	return `${textOf(id)} moves to line ${to + 1} in both phones. ${phone('first', first)} ${phone('second', second)}`;
}

/** The reader ticked or unticked a line in one phone. */
export function describeTick(id: string, line: number, on: boolean, first: boolean): string {
	return `${on ? 'Ticked' : 'Unticked'} ${textOf(id)} on line ${line + 1} of the ${first ? 'first' : 'second'} phone.`;
}

export const EDGE = 'It is already at the end of the list.';

export const RESET = `Both lists are back as they started, with ${textOf(DONE)} ticked on line ${DONE_LINE + 1}.`;
