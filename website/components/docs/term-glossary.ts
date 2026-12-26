/** The words a `Term` can explain, each with the one line a screen reader also hears. */
export const GLOSSARY = {
	elements: 'The building blocks of a page: headings, paragraphs, buttons, inputs.',
	events: 'What the browser tells your code when something happens, like a click, a tap or a key press.',
	values: 'Anything that produces a result, like guests.length. Written inside {\u00a0}.',
	instructions: 'Lines that run in order, top to bottom, like let\u00a0guests\u00a0=\u00a0state([]). Written inside @{\u00a0}.',
	state: 'A variable the page watches: change it, and every spot that shows it updates.',
	computed: 'A value worked out from other values, and worked out again when they change.',
	component: 'A function that returns a piece of page you can use again, like a card or a menu.',
	prop: 'A value one component hands to another, written like an HTML attribute.',
	handle: 'A name that points at one real element on the page, once that element exists.',
	storage: 'A value kept in the browser, so it is still there after a reload.',
	shared: 'One value that several components read and change together.',
	middleware: 'Code that runs before a page, so one file can check or change every request.',
	route: 'One address in your app, and the page file that answers it.',
	slug: 'The readable part of an address that names one item, like hello-world in /blog/hello-world.',
	stream: 'A page sent in parts, so the first part shows before the last part is ready.',
	chunk: "One of the few files the build splits a page's code into.",
	payload: 'The data that comes with the page, so your compiled code can carry on from it.',
	resume: 'To carry on from where the compiled code left off, without starting the page again.',
	compile: 'To turn your source files into the code that actually runs.',
	analyzer: 'A tool that opens your app in a browser and checks how it runs.',
	preset: 'A named setting that shapes the build for one kind of host.',
} as const;

export type TermWord = keyof typeof GLOSSARY;

/** One way a picture is drawn in its card: a hand label under it, and how the part is turned or moved from where it is drawn. */
export interface Pose {
	readonly label: string;
	readonly rotate: string;
	readonly translate: string;
}

/** A drawing from an example, shown in the card so the reader knows the part when they meet it there. */
export interface Picture {
	readonly src: string;
	/** Width of the drawing in rem; its height follows from `ratio` (width over height). */
	readonly width: number;
	readonly ratio: number;
	/** Height of the box each pose sits in, in rem: room for the part to turn or move. */
	readonly room: number;
	/** The point the part turns about, as CSS `transform-origin`. */
	readonly origin: string;
	readonly poses: readonly Pose[];
}

/** Words from an example rather than from Markless: a caption and the example's own drawing, and no glossary card. */
export const PICTURES: Readonly<Record<string, { readonly caption: string; readonly picture: Picture }>> = {
	plunger: {
		caption: 'The spring-loaded rod you pull back and let go to shoot the ball.',
		picture: {
			src: '/examples/ink/el-table-plunger.svg',
			width: 6,
			ratio: 1,
			room: 7.2,
			origin: '50% 50%',
			poses: [
				{ label: 'resting', rotate: '0rad', translate: '0 -10%' },
				{ label: 'pulled back', rotate: '0rad', translate: '0 10%' },
			],
		},
	},
	flipper: {
		caption: 'One of the two bats at the bottom that swing up to hit the ball.',
		picture: {
			src: '/examples/ink/el-table-flipper.svg',
			width: 5.75,
			ratio: 226 / 56,
			room: 5,
			origin: '12.39% 50%',
			poses: [
				{ label: 'down', rotate: '0.49rad', translate: '0 -40%' },
				{ label: 'up', rotate: '-0.38rad', translate: '0 30%' },
			],
		},
	},
};

/** Phrases that point at a place one page's sentence names, not a word the site defines: a caption and a sketch, and no glossary card. */
export const PLACES: Readonly<Record<string, string>> = {
	'pages folder': 'Where a file sits in this folder is its address.',
	'in text': 'The result shows as words on the page.',
	'in an attribute': 'The result sets the attribute. Here it grows the balloon.',
	'as a handler': 'The function named here runs on every press.',
};

export const inGlossary = (word: string): boolean => Object.hasOwn(GLOSSARY, word);

export const captionOf = (word: string): string => (GLOSSARY as Record<string, string>)[word] ?? PICTURES[word]?.caption ?? PLACES[word] ?? '';

/** Term words whose glossary card has another id. */
const ALIASES: Readonly<Record<string, string>> = { handle: 'element-handle' };

/** The id of a word's glossary card. */
export const glossaryId = (word: string) => ALIASES[word] ?? word;

/** The glossary card a term tooltip links to. */
export const glossaryHref = (word: string) => '/reference/glossary#' + glossaryId(word);
