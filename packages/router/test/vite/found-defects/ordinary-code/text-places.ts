import type { OrdinaryPage } from './page.ts';

const parts = `import { state, type Children } from '@markless/core';

type Props = { readonly children?: Children; readonly title?: string };

export function Seen({ children, title }: Props) @{ <p>see {children} end{title}</p> }
export function Has({ children }: Props) @{ <div>has {children}</div> }
export function Titled({ children, title }: Props) @{ <section><b>{title}</b>{children}</section> }
export function Through({ children, title }: Props) @{ <Titled title={title}>{children}</Titled> }
export function Plain({ children }: Props) @{ <p>{children}</p> }
export function Lamp({ children, start }: Props & { readonly start?: boolean }) @{
	let on = state(start === true);
	<u><button type="button" data-t="lamp" onClick={() => (on = !on)}></button>@if (on) { <>{children}</> }</u>
}
export function PassedLamp({ children }: Props) @{ <Lamp>{children}</Lamp> }
export function TwicePassedLamp({ children }: Props) @{ <PassedLamp>{children}</PassedLamp> }
export function Icon() @{ <i>*</i> }
export function Note({ children }: Props) @{ <p class={children ? 'full' : 'empty'}><Icon />{children}</p> }
export function Marked({ children }: Props) @{ <p class={children ? 'full' : 'empty'}><span>{children}</span></p> }
export function Hint({ children }: Props) @{ <abbr title={children}><Icon /></abbr> }
export function Choice({ children }: Props) @{ <p>@if (children) { <b>Yes</b> } @else { <b>No</b> }</p> }
export function Heading({ children }: Props) @{ <title>{children} | Site</title> }
export function Headed({ children, title }: Props) @{ <Heading>{children} of {title}</Heading> }
export function Entry({ children }: Props) @{ <textarea>{children} and more</textarea> }
export function Twice({ children }: Props) @{ <p>{children}<b>x</b>{children}</p> }
export function Bare({ children }: Props) @{ <><Icon />{children}</> }
`;

const page = (body: string) => `import { state } from '@markless/core';
import {
	Bare, Choice, Entry, Has, Headed, Heading, Hint, Icon, Marked, Note, PassedLamp, Plain, Seen, Through, Twice, TwicePassedLamp,
} from './parts.tsrx';

export default function Page() @{
	let word = state('a');
	let count = state(1);
	const { site } = { site: 'Home' };

	<main>
		${body}
		<button type="button" data-t="word" onClick={() => (word += 'b')}></button>
		<button type="button" data-t="count" onClick={() => count++}></button>
		<button type="button" data-t="clear" onClick={() => (word = '')}></button>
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
	{
		id: 'text-passed-into-closed-block',
		says: 'children passed on into a block that opens later are shown when it opens',
		files: { 'parts.tsrx': parts },
		page: page(
			'<PassedLamp>one</PassedLamp> <TwicePassedLamp>two</TwicePassedLamp> <PassedLamp><b>three</b></PassedLamp>',
		),
		shows: '',
		presses: [
			['lamp', 'one', 0],
			['lamp', 'one two', 1],
			['lamp', 'one two three', 2],
			['lamp', 'two three', 0],
		],
	},
	{
		id: 'children-in-attributes',
		says: 'a component whose class, title or @if reads its children keeps its own markup when they change',
		files: { 'parts.tsrx': parts },
		page: page('<Note>{word}</Note><Hint>{word}</Hint><Choice>{word}</Choice>'),
		reads: `[...document.querySelectorAll('main p, main abbr')].map((at) => at.className + '[' + at.title + ']' + at.textContent).join(' ')`,
		shows: 'full[]*a [a]* []Yes',
		presses: [
			['word', 'full[]*ab [ab]* []Yes'],
			['clear', 'empty[]* []* []No'],
			['word', 'full[]*b [b]* []Yes'],
		],
	},
	{
		id: 'mixed-children-in-attributes',
		says: 'a component whose class reads its children takes text beside a component as children',
		files: { 'parts.tsrx': parts },
		page: page('<Marked>{count} <Icon /></Marked><Note>{count} <Icon /></Note><p>{count}</p>'),
		reads: `[...document.querySelectorAll('main p')].map((at) => at.className + at.textContent).join(' ')`,
		shows: 'full1* full*1* 1',
		presses: [['count', 'full2* full*2* 2']],
	},
	{
		id: 'text-in-title',
		says: 'text beside text in a title or a textarea is only text',
		files: { 'parts.tsrx': parts },
		page: page('<Heading>{word}</Heading><Entry>{word}</Entry><textarea>{site} (home)</textarea><title>{word} of {count}</title>'),
		reads: `[...document.querySelectorAll('main title, main textarea')].map((at) => at.textContent).join(' / ')`,
		shows: 'a | Site / a and more / Home (home) / a of 1',
		presses: [
			['word', 'ab | Site / ab and more / Home (home) / ab of 1'],
			['count', 'ab | Site / ab and more / Home (home) / ab of 2'],
		],
	},
	{
		id: 'passed-on-into-title',
		says: 'children that reach a title through components are only text there',
		files: { 'parts.tsrx': parts },
		page: page('<Headed title="Shop">{word}</Headed><Heading>{site} ({count})</Heading><p>{count}</p>'),
		reads: `[...document.querySelectorAll('main title, main p')].map((at) => at.textContent).join(' / ')`,
		shows: 'a of Shop | Site / Home (1) | Site / 1',
		presses: [],
	},
	{
		id: 'children-twice',
		says: 'children shown twice in one element change in both places',
		files: { 'parts.tsrx': parts },
		page: `import { state } from '@markless/core';
import { Icon, Twice } from './parts.tsrx';
export default function Page() @{
	let word = state('a');
	<main>
		<button type="button" data-t="word" onClick={() => (word += 'b')}></button>
		<Twice>{word}</Twice> <Twice>{word}<Icon /></Twice>
	</main>
}
`,
		shows: 'axa a*xa*',
		presses: [['word', 'abxab ab*xab*']],
	},
	{
		id: 'root-children',
		says: 'text in a component that is the whole page changes',
		files: {
			'parts.tsrx': parts,
			'frame.tsrx': `import type { Children } from '@markless/core';
export function Frame({ children }: { readonly children?: Children }) @{ <main>{children}</main> }
`,
		},
		page: `import { state } from '@markless/core';
import { Icon } from './parts.tsrx';
import { Frame } from './frame.tsrx';
const shout = (text: string) => text.toUpperCase();
const list = ['x', 'y'];

export default function Page() @{
	let word = state('a');
	<Frame>
		<Icon />{shout(word)}<Icon />{list.join('+')} {new Date(0).getUTCFullYear()}
		<button type="button" data-t="word" onClick={() => (word += 'b')}></button>
	</Frame>
}
`,
		shows: '*A*x+y 1970',
		presses: [['word', '*AB*x+y 1970']],
	},
];
