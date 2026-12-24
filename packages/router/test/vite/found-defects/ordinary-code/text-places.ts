import type { OrdinaryPage } from './page.ts';

const parts = `import type { Children } from '@markless/core';

type Props = { readonly children?: Children; readonly title?: string };

export function Seen({ children, title }: Props) @{ <p>see {children} end{title}</p> }
export function Has({ children }: Props) @{ <div>has {children}</div> }
export function Titled({ children, title }: Props) @{ <section><b>{title}</b>{children}</section> }
export function Through({ children, title }: Props) @{ <Titled title={title}>{children}</Titled> }
export function Plain({ children }: Props) @{ <p>{children}</p> }
export function Icon() @{ <i>*</i> }
`;

const page = (body: string) => `import { state } from '@markless/core';
import { Has, Icon, Plain, Seen, Through } from './parts.tsrx';

export default function Page() @{
	let word = state('a');
	let count = state(1);

	<main>
		${body}
		<button type="button" data-t="word" onClick={() => (word += 'b')}></button>
		<button type="button" data-t="count" onClick={() => count++}></button>
	</main>
}
`;

// Text that changes is written in its own place: what stands beside it stays.
export const textPlaces: readonly OrdinaryPage[] = [
	{
		id: 'text-around-children',
		says: "a component's own text around its children stays when they change",
		files: { 'parts.tsrx': parts },
		page: page(
			'<Seen>{word}</Seen><Seen title={word}>{word}<b>x</b>{word}</Seen><Has>{word}<b>x</b></Has><Has><Has>{word}<b>x</b></Has></Has>',
		),
		shows: 'see a end see axa enda has ax has has ax',
		presses: [
			['word', 'see ab end see abxab endab has abx has has abx'],
			['word', 'see abb end see abbxabb endabb has abbx has has abbx'],
		],
	},
	{
		id: 'text-passed-on',
		says: 'children a component passes on to another one keep their text current',
		files: { 'parts.tsrx': parts },
		page: page('<Through title="t">{count} of {word}</Through>'),
		shows: 't1 of a',
		presses: [
			['count', 't2 of a'],
			['word', 't2 of ab'],
		],
	},
	{
		id: 'text-beside-components',
		says: 'text beside components, in an element and in children, changes alone',
		files: { 'parts.tsrx': parts },
		page: page('<p><Icon />of {count}<Icon /></p><Plain>{count}<Icon /> of {word} <Icon /></Plain>'),
		shows: '*of 1* 1* of a *',
		presses: [
			['count', '*of 2* 2* of a *'],
			['word', '*of 2* 2* of ab *'],
		],
	},
	{
		id: 'text-in-fragments',
		says: 'a fragment inside an element or children leaves the text around it alone',
		files: { 'parts.tsrx': parts },
		page: page('<p>x<>{count}</>y{word}</p><p><><b>q</b>{count}:</>{word}</p><Plain><>{count}</>{word}</Plain>'),
		shows: 'x1ya q1:a 1a',
		presses: [
			['word', 'x1yab q1:ab 1ab'],
			['count', 'x2yab q2:ab 2ab'],
		],
	},
];
