import type { OrdinaryPage } from './page.ts';

// A child in a file of its own calls the callback it was handed, once per case.
const child = (props: string, types: string, body: string) => `import { state } from '@markless/core';

export function Child({ ${props} }: { ${types} }) @{
	${body}
}
`;

export const callbackProps: readonly OrdinaryPage[] = [
	{
		id: 'callback-next-line',
		says: "a callback prop's write is there on the caller's next line",
		files: {
			'child.tsrx': child(
				'onBump, total',
				'readonly onBump: () => void; readonly total: number',
				`let seen = state(-1);
	<div>
		<button type="button" data-t="go" onClick={() => { onBump(); seen = total; }}>go</button>
		<i>{seen}</i>
	</div>`,
			),
		},
		page: `import { state } from '@markless/core';
import { Child } from './child.tsrx';

export default function Page() @{
	let total = state(0);
	<main><Child total={total} onBump={() => { total = total + 1; }} /><b>{total}</b></main>
}
`,
		shows: 'go -1 0',
		presses: [
			['go', 'go 1 1'],
			['go', 'go 2 2'],
		],
	},
	{
		id: 'callback-answers',
		says: "a callback prop's answer is a value, in an array method and in an if",
		files: {
			'child.tsrx': child(
				'fmt, keep',
				'readonly fmt: (n: number) => string; readonly keep: (n: number) => boolean',
				`let seen = state('-');
	<button
		type="button"
		data-t="go"
		onClick={() => {
			if (keep(0)) { seen = 'wrong'; return; }
			seen = [1, 2, 3].filter((n) => keep(n)).map((n) => fmt(n)).join();
		}}
	>{seen}</button>`,
			),
		},
		page: `import { state } from '@markless/core';
import { Child } from './child.tsrx';

export default function Page() @{
	let least = state(2);
	<main><Child fmt={(n) => 'n' + n * least} keep={(n) => n >= least} /><b>{least}</b></main>
}
`,
		shows: '- 2',
		presses: [['go', 'n4,n6 2']],
	},
	{
		id: 'callback-throws',
		says: 'a callback prop that throws is caught where it was called',
		files: {
			'child.tsrx': child(
				'check',
				'readonly check: () => void',
				`let seen = state('-');
	<button
		type="button"
		data-t="go"
		onClick={() => {
			try { check(); seen = 'fine'; } catch (error) { seen = 'caught ' + (error as Error).message; }
		}}
	>{seen}</button>`,
			),
		},
		page: `import { state } from '@markless/core';
import { Child } from './child.tsrx';
const refuse = (reason: string) => { throw new Error(reason); };

export default function Page() @{
	let word = state('bad');
	<main><Child check={() => { refuse(word); }} /><b>{word}</b></main>
}
`,
		shows: '- bad',
		presses: [['go', 'caught bad bad']],
	},
	{
		id: 'callback-async',
		says: "the statement after a callback prop nobody awaited runs before that callback's later writes",
		files: {
			'child.tsrx': child(
				'onSave, onNext',
				'readonly onSave: () => Promise<number>; readonly onNext: () => void',
				`let got = state(0);
	<div>
		<button type="button" data-t="go" onClick={() => { onSave(); onNext(); }}>go</button>
		<button type="button" data-t="wait" onClick={async () => { got = await onSave(); }}>wait</button>
		<i>{got}</i>
	</div>`,
			),
		},
		page: `import { state } from '@markless/core';
import { Child } from './child.tsrx';

export default function Page() @{
	let steps = state([] as string[]);
	<main>
		<Child
			onSave={async () => {
				steps = [...steps, 'sent'];
				await new Promise((done) => setTimeout(done, 5));
				steps = [...steps, 'saved'];
				return steps.length;
			}}
			onNext={() => { steps = [...steps, 'next']; }}
		/>
		<b>{steps.join()}</b>
	</main>
}
`,
		shows: 'go wait 0',
		presses: [
			['go', 'go wait 0 sent,next,saved'],
			['wait', 'go wait 5 sent,next,saved,sent,saved'],
		],
	},
	{
		id: 'callback-two-files',
		says: 'a callback prop handed on through two components answers its caller at once',
		files: {
			'child.tsrx': child(
				'ask',
				'readonly ask: (n: number) => number',
				`let seen = state(0);
	<button type="button" data-t="go" onClick={() => { seen = ask(seen + 1); }}>{seen}</button>`,
			),
			'between.tsrx': `import { Child } from './child.tsrx';

export function Between({ ask }: { readonly ask: (n: number) => number }) @{
	<p><Child ask={(n) => ask(n) * 2} /></p>
}
`,
		},
		page: `import { state } from '@markless/core';
import { Between } from './between.tsrx';

export default function Page() @{
	let calls = state(0);
	<main><Between ask={(n) => { calls++; return n + calls; }} /><b>{calls}</b></main>
}
`,
		shows: '0 0',
		presses: [
			['go', '4 1'],
			['go', '14 2'],
		],
	},
];
