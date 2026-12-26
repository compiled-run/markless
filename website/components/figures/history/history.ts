// The two strips of stops and the five pairs on the history page: names, short labels, stories and which drawing each shows.

export interface Stop {
	readonly name: string;
	readonly small: string;
	readonly art: string;
	readonly story: string;
}

export interface Strip {
	readonly label: string;
	readonly stops: readonly Stop[];
}

const WRITTEN = {
	idea: {
		label: 'Where the idea came from',
		stops: [
			{
				name: 'Angular',
				small: '2010',
				art: 'angular',
				story: 'Miško Hevery builds it at Google. A generation of web apps follows, and an idea with it: a compiler can read the template before the app runs.',
			},
			{
				name: 'React',
				small: '2013',
				art: 'react',
				story: 'Composition wins. Everyone builds UI out of small pieces, and most of the web still does. The cost: the browser rebuilds the page in JavaScript before it can answer you.',
			},
			{
				name: 'Marko',
				small: '2014',
				art: 'marko',
				story: 'At eBay, the compiler works out which parts of a page need code, and sends only those, in pieces as they are ready.',
			},
			{
				name: 'Wiz',
				small: 'behind the wall',
				art: 'wiz',
				story: 'Inside Google, a framework that knows which code each button needs, and sends none of it until you touch the page. It runs Search. Few outside ever see it.',
			},
			{
				name: 'Qwik',
				small: '2021',
				art: 'qwik',
				story: 'Miško brings that out into the open and names it resumability: the page arrives with a note of where it got to, and the browser picks up from there.',
			},
			{
				name: 'The Qwik team',
				small: '2023 on',
				art: 'team',
				story: 'Years of making resumability real together, and of watching where teams got stuck: switching, marks in the code, slow migrations.',
			},
		],
	},
	made: {
		label: 'What Markless is made of',
		stops: [
			{
				name: 'Solid',
				small: 'precision',
				art: 'solid',
				story: 'Only the spot that changed updates. Markless keeps that, and works out the wiring before anyone visits the page.',
			},
			{
				name: 'Svelte',
				small: 'the compiler',
				art: 'svelte',
				story: 'Let the compiler do the work. Markless takes that further by reading the whole app at once, not one file at a time.',
			},
			{
				name: 'Vue',
				small: 'plain objects',
				art: 'vue',
				story: 'Plain objects that the page can watch. In Markless, `user.name = "Ada"` and `items.push(item)` just work, with no special collection types.',
			},
			{
				name: 'Ripple and TSRX',
				small: 'the syntax',
				art: 'tsui',
				story: 'Dominic Gannaway’s language for writing UI: markup and JavaScript together, with real control flow. Markless is written in it.',
			},
			{
				name: 'yuku',
				small: 'the reader',
				art: 'yuku',
				story: 'Arshad’s parser and analyzer. It reads every file, every read and every write, which is what lets nothing need marking.',
			},
		],
	},
} as const satisfies Record<string, Strip>;

export type StripName = keyof typeof WRITTEN;

const numbered = (strip: Strip) => ({ label: strip.label, stops: strip.stops.map((stop, at) => ({ ...stop, at })) });

/** Each strip's stops, numbered from 0 in the order they stand on the line. */
export const STRIPS: Readonly<Record<StripName, { readonly label: string; readonly stops: readonly (Stop & { readonly at: number })[] }>> = {
	idea: numbered(WRITTEN.idea),
	made: numbered(WRITTEN.made),
};

export interface Side {
	readonly caption: string;
	readonly art: string;
}

export const PAIRS: readonly { readonly hard: Side; readonly fix: Side }[] = [
	{ hard: { caption: 'Too hard to switch', art: 'switch-hard' }, fix: { caption: 'One page at a time', art: 'switch-fix' } },
	{ hard: { caption: 'Marks in the code', art: 'marks-hard' }, fix: { caption: 'Nothing to mark', art: 'marks-fix' } },
	{ hard: { caption: 'Slow migrations', art: 'migrate-hard' }, fix: { caption: 'An agent moves it', art: 'migrate-fix' } },
	{ hard: { caption: 'Company politics', art: 'politics-hard' }, fix: { caption: 'One page, with an undo', art: 'politics-fix' } },
	{ hard: { caption: 'Old foundations', art: 'foundations-hard' }, fix: { caption: 'One fresh analysis', art: 'foundations-fix' } },
];

/** A story cut into plain text and the code written between backticks, in reading order. */
export function storyParts(story: string): readonly { readonly text: string; readonly code: boolean; readonly at: number }[] {
	return story
		.split('`')
		.map((text, at) => ({ text, code: at % 2 === 1, at }))
		.filter((part) => part.text.length > 0);
}

/** The stop an arrow key moves to: one along, stopping at either end. */
export function step(at: number, key: string, count: number): number {
	if (key === 'ArrowRight') return Math.min(count - 1, at + 1);
	if (key === 'ArrowLeft') return Math.max(0, at - 1);
	return at;
}
