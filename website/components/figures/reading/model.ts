// The guest-list file the reading figure prints, the parts a reader can press, and what each press says.

/** One printed line: how many indent steps it sits in, and its text. */
export interface Line {
	readonly indent: number;
	readonly text: string;
}

export const LINES: readonly Line[] = [
	{ indent: 0, text: 'export default function GuestList() @{' },
	{ indent: 1, text: "let guests = state(['Ada', 'Grace']);" },
	{ indent: 1, text: 'const clear = () => (guests = []);' },
	{ indent: 1, text: '<section>' },
	{ indent: 2, text: '@for (const name of guests; key name) {' },
	{ indent: 3, text: "<p class={name === 'Ada' ? 'host' : ''}>" },
	{ indent: 4, text: '{name}' },
	{ indent: 3, text: '</p>' },
	{ indent: 2, text: '}' },
	{ indent: 2, text: '@if (guests.length === 0) {' },
	{ indent: 3, text: '<p>No one yet</p>' },
	{ indent: 2, text: '}' },
	{ indent: 2, text: '<button onClick={clear}>Clear</button>' },
	{ indent: 1, text: '</section>' },
	{ indent: 0, text: '}' },
];

/** The file as it is printed, with a tab per indent step, so a highlighter can colour it. */
export const SOURCE = LINES.map((line) => '\t'.repeat(line.indent) + line.text).join('\n');

export type Kind = 'value' | 'instruction' | 'element' | 'block';
export type Guests = 'full' | 'empty';

/** A part of the file the reader can press: the characters it covers on `line`, and for a bracket the last line it spans. */
export interface Part {
	readonly key: string;
	readonly kind: Kind;
	readonly line: number;
	readonly text: string;
	readonly to: number;
	readonly name: string;
}

const whole = (line: number) => LINES[line]!.text;

/** In reading order, so arrow keys walk the file top to bottom. */
export const PARTS: readonly Part[] = [
	{ key: 'guests', kind: 'instruction', line: 1, text: whole(1), to: 1, name: 'let guests = state(…)' },
	{ key: 'clear', kind: 'instruction', line: 2, text: whole(2), to: 2, name: 'const clear = …' },
	{ key: 'section', kind: 'element', line: 3, text: whole(3), to: 13, name: 'the <section> element' },
	{ key: 'for', kind: 'block', line: 4, text: whole(4), to: 8, name: '@for' },
	{ key: 'class', kind: 'value', line: 5, text: "{name === 'Ada' ? 'host' : ''}", to: 5, name: 'the class value' },
	{ key: 'name', kind: 'value', line: 6, text: '{name}', to: 6, name: '{name}' },
	{ key: 'if', kind: 'block', line: 9, text: whole(9), to: 11, name: '@if' },
	{ key: 'onclick', kind: 'value', line: 12, text: '{clear}', to: 12, name: '{clear}' },
];

/** Every `{ }` in the markup, as the text it highlights on its line. */
export const VALUES = PARTS.filter((part) => part.kind === 'value');

const SHOWS_NOTHING = 'runs, shows nothing';

/** The hand note under the page for each part, while the list is full and once it is empty. */
export const NOTES: Readonly<Record<string, Readonly<Record<Guests, string>>>> = {
	guests: { full: SHOWS_NOTHING, empty: SHOWS_NOTHING },
	clear: { full: SHOWS_NOTHING, empty: SHOWS_NOTHING },
	section: { full: 'goes on the page', empty: 'goes on the page' },
	for: { full: 'a row per guest', empty: 'no guests, no rows' },
	class: { full: "value → 'host'", empty: 'no rows to fill' },
	name: { full: 'value → Ada, Grace', empty: 'no rows to fill' },
	if: { full: 'hidden: 2 guests', empty: 'shown: no guests' },
	onclick: { full: 'value → on click', empty: 'value → on click' },
};

const RUNS = ' is an instruction: it runs, and puts nothing on the page.';

const SAY: Readonly<Record<string, Readonly<Record<Guests, string>>>> = {
	guests: { full: "let guests = state(['Ada', 'Grace'])" + RUNS, empty: "let guests = state(['Ada', 'Grace'])" + RUNS },
	clear: { full: 'const clear = () => (guests = [])' + RUNS, empty: 'const clear = () => (guests = [])' + RUNS },
	section: {
		full: 'The section element ends the block, so it is what goes on the page.',
		empty: 'The section element ends the block, so it is what goes on the page.',
	},
	for: { full: '@for decides what shows: one row for each guest, Ada and Grace.', empty: '@for decides what shows: there are no guests, so it draws no rows.' },
	class: { full: "The class value is 'host' on Ada's row, so Ada is bold, and empty on Grace's.", empty: 'The class value fills each row, and there are no rows now.' },
	name: { full: '{name} is a value: it fills each row with a name, Ada then Grace.', empty: '{name} is a value that fills each row, and there are no rows now.' },
	if: { full: '@if decides what shows: No one yet appears only when the list is empty, so it is hidden.', empty: '@if decides what shows: the list is empty, so No one yet is showing.' },
	onclick: { full: "{clear} is a value: the clear function, handed to the Clear button's click.", empty: "{clear} is a value: the clear function, handed to the Clear button's click." },
};

export const CLEARED = 'Clear ran, and guests is now empty: the @for draws no rows and the @if shows No one yet. Reload or press Escape to bring them back.';
export const RELOADED = 'Reloaded: Ada and Grace are back.';

/** The one sentence the live region says for a selection; empty when nothing is selected. */
export const describePart = (key: string, guests: Guests) => SAY[key]?.[guests] ?? '';

/** The part an arrow key moves to from `key`, wrapping at both ends; from nothing it starts at the first or last. */
export function stepPart(key: string, by: 1 | -1): string {
	const at = PARTS.findIndex((part) => part.key === key);
	if (at === -1) return PARTS[by === 1 ? 0 : PARTS.length - 1]!.key;
	return PARTS[(at + by + PARTS.length) % PARTS.length]!.key;
}


const GUESTS = ['Ada', 'Grace', 'Linus', 'Margaret', 'Alan', 'Barbara', 'Edsger', 'Frances'];

/** The next guest the demo's Add button invites: the first on the list not already going, numbered once everyone is. */
export const nextGuest = (going: readonly string[]) => GUESTS.find((name) => !going.includes(name)) ?? 'Guest ' + (going.length + 1);

/** What the blocks demo's live region says after a press. */
export const describeBlocks = (count: number) =>
	count === 0 ? 'No guests. The @for draws no rows, and the @if line, No one yet, is shown.' : `${count} ${count === 1 ? 'guest' : 'guests'}. The @for draws ${count === 1 ? 'one row' : count + ' rows'}, and the @if line is hidden.`;
