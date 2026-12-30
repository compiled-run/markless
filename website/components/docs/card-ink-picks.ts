// Which drawing each keyword card shows; plain data, so the highlighter reads it without loading the drawing code in card-ink.ts.

export type Keyword = '@try' | '@pending' | '@catch' | '@{' | '@if' | '@else' | '@else if' | '@for' | '@empty' | '@switch' | '@case' | '@default';

/** The candidates on the trial pages, in order. The async three are sets across the keywords: 1 Rex, 2 a parcel, 3 a page, 4 a toaster. */
export const IDEAS: Readonly<Record<Keyword, readonly string[]>> = {
	'@pending': [
		'Rex still running, the stick lying far off.',
		'A delivery van halfway along the road to the house.',
		'A page of grey placeholders with a spinner over them.',
		'A toaster with the lever down and heat rising.',
	],
	'@try': [
		'Rex back, sitting up with the stick in his mouth.',
		'The parcel on the mat at the front door.',
		'The page loaded: a photo, a heading and text where the placeholders were.',
		'Toast popped up, golden.',
	],
	'@catch': [
		'Rex lost: no stick, a question mark, his tracks going round in a circle.',
		'The parcel dropped and burst open, and a pink try-again loop.',
		'The page failed: a warning sign, and a pink try-again button.',
		'Burnt toast, smoking.',
	],
	'@{': [
		'A recipe card: three numbered steps, then the one dish they make.',
		'A to-do list ticked off from the top, ending in a packed suitcase.',
		'Code above, page below: setup lines, then the one element they show.',
		'The instructions sketch: lines in a bracket, numbered in run order, then the element.',
	],
	'@if': [
		'The same page twice: switch on, it has the pink banner; switch off, the banner is gone.',
		'A fridge door open: the light is on and the food shows.',
		'A ticket barrier, paddles open because the ticket went in.',
		'A mailbox with its flag up, because there is a letter.',
	],
	'@else': ['The lamp switched off, and a candle lit instead.', 'A road forking at a signpost: the left way carries on, the right way is taken.'],
	'@else if': ['Three doors: the first padlocked, the second open, the third never tried.', 'A coin sorter: too big for the first slot, it drops through the second.'],
	'@for': [
		'A list on the left, and the same card written out for each row.',
		'A row of the same mailbox, each door with its own number.',
		'A table laid for four: the same setting at every seat, a name card each.',
		'A muffin tin filled cup by cup from one scoop.',
	],
	'@empty': ['The cookie tray, empty but for crumbs.', 'An empty bookshelf with a cobweb.'],
	'@switch': ['Railway points: one track in, three out, one set.', 'A program dial pointing at one of five marks.'],
	'@case': ['A shape sorter: the star going into the star hole.', 'A puzzle piece dropping into the one gap it fits.'],
	'@default': ['The points set to no branch: the train runs into the siding buffer.', 'A blob that fits no hole, going in the basket beside the sorter.'],
};

/**
 * The candidate each keyword card shows, numbered as on the trial page, and whether the live cards show it yet.
 * Turning `live` on is the whole switch: the highlighter then marks that keyword's tips, and global.css paints the sheet.
 */
export const KEYWORD_INK: Readonly<Record<Keyword, { readonly pick: number; readonly live: boolean }>> = {
	// Set 1, Rex, is one flip away for the async three: pick: 1.
	'@pending': { pick: 3, live: true },
	'@try': { pick: 3, live: true },
	'@catch': { pick: 3, live: true },
	'@{': { pick: 3, live: true },
	'@if': { pick: 1, live: true },
	'@else': { pick: 2, live: true },
	'@else if': { pick: 2, live: true },
	'@for': { pick: 1, live: true },
	'@empty': { pick: 2, live: true },
	'@switch': { pick: 1, live: true },
	'@case': { pick: 1, live: true },
	'@default': { pick: 1, live: true },
};

/** The name a keyword's sheet file and `data-ink` value use: `@pending` is `pending`, `@else if` is `else-if`, `@{` is `block`. */
export const inkName = (keyword: Keyword) => (keyword === '@{' ? 'block' : keyword.slice(1).replace(' ', '-'));

/** The `data-ink` value for a token whose live card shows a drawing; undefined for every other token. */
export function liveInk(token: string): string | undefined {
	const entry = Object.hasOwn(KEYWORD_INK, token) ? KEYWORD_INK[token as Keyword] : undefined;
	return entry?.live ? inkName(token as Keyword) : undefined;
}

/** The glossary terms that have candidate drawings; a term card picks one later, the same way as a keyword. */
export type Term = 'state' | 'computed' | 'prop' | 'handle' | 'storage' | 'shared' | 'route' | 'slug' | 'stream' | 'chunk' | 'payload' | 'resume' | 'compile' | 'analyzer' | 'preset' | 'host';

/** The term candidates on the trial page, in order. */
export const TERM_IDEAS: Readonly<Record<Term, readonly string[]>> = {
	state: ['One watched value, with arrows to every place on the page that shows it.', 'A scoreboard flipping one digit over, the crowd in front.'],
	computed: ['1 and 3 going into a box that shows 4.', 'A campfire: the logs make the heat, the heat browns the marshmallow.'],
	prop: [
		'A parent card sliding a pink tag into the slot of the card inside it.',
		'A relay baton passed from one hand to the next.',
		'A photo handed into an empty picture frame.',
		'A name sticker peeled off its sheet and stuck on a badge.',
	],
	handle: [
		'A name label on a string tied to one button on the page.',
		'A remote pointed at one of three televisions, and only that one answers.',
		'A kite on its string: one string, one kite.',
		'A name with nothing to hold yet, then tied to the button once it is on the page.',
	],
	storage: ['A memory card, and a loop: still there after a reload.', 'A page with a drawer pulled out, a note kept in it.'],
	shared: ['One value in the middle, read by two components.', 'Two friends sharing one milkshake through two straws.'],
	route: ['An address bar over the page file that answers it.', 'A street sign beside the house it names.'],
	slug: ['An address with its last part washed pink.', 'Three doors, each with its own nameplate.'],
	stream: ['A page arriving in parts: top drawn, next part coming, the rest dotted.', 'A tap running into a half-full glass.'],
	chunk: ['Code split into separate files, one coming down on its own.', 'A chocolate bar with one piece snapped off.'],
	payload: ['A page with a sealed envelope clipped to it.', 'A rocket with its capsule on top.'],
	resume: ['A chess game left mid-move, and a play button.', 'A book left open with a bookmark in it.'],
	compile: ['Source pages through a press, out as one compact block.', 'A page of words turned into a page of machine dots.'],
	analyzer: ['A magnifying glass over a map of files and their links.', 'A suitcase in the airport scanner, its inside shown.'],
	preset: ['One plug with three heads, each for a different socket.', 'A row of radio preset buttons, the second pressed.'],
	host: ['A computer keeping the page, a phone and a laptop opening it.', 'A house with the page inside, visitors coming from both sides.'],
};

/** The name a term's sheet file uses. */
export const termName = (term: Term) => 'term-' + term;

/** Which candidate each glossary term card shows, numbered as on the trial page, and whether the live cards show it yet. */
export const TERM_INK: Readonly<Record<Term, { readonly pick: number; readonly live: boolean }>> = {
	state: { pick: 2, live: true },
	computed: { pick: 1, live: true },
	storage: { pick: 1, live: true },
	shared: { pick: 2, live: true },
	route: { pick: 1, live: true },
	slug: { pick: 1, live: true },
	stream: { pick: 1, live: true },
	chunk: { pick: 1, live: true },
	payload: { pick: 2, live: true },
	resume: { pick: 1, live: true },
	compile: { pick: 2, live: true },
	analyzer: { pick: 1, live: true },
	preset: { pick: 2, live: true },
	host: { pick: 1, live: true },
	prop: { pick: 2, live: true },
	handle: { pick: 3, live: true },
};

/** The sheet a glossary word's live card shows, as its `data-ink` value; undefined for a word with none. */
export function liveTermInk(word: string): string | undefined {
	const entry = Object.hasOwn(TERM_INK, word) ? TERM_INK[word as Term] : undefined;
	return entry?.live ? termName(word as Term) : undefined;
}

