import type { OrdinaryPage } from './page.ts';

const press = (id: string, handler: string) =>
	`<button type="button" data-t="${id}" onClick={${handler}}>${id}</button>`;
const page = (top: string, body: string) => `import { state } from '@markless/core';
${top}
export default function Page() @{
	let n = state(0);
	<main>
		${body}
		<output>{n}</output>
	</main>
}
`;
const count = `let total = 0;
const add = () => { total += 1; };
const read = () => total;`;
const bus = `export const make = () => {
	const told: (() => void)[] = [];
	return {
		on(tell: () => void) { told.push(tell); },
		tell() { for (const one of told) one(); },
	};
};
`;

export const moduleVariables: readonly OrdinaryPage[] = [
	{
		id: 'module-variable-two-handlers',
		says: 'a variable of the file changed by one handler is read by the others',
		page: page(count, press('add', 'add') + press('show', '() => { n = read(); }')),
		shows: 'add show 0',
		presses: [
			['add', 'add show 0'],
			['add', 'add show 0'],
			['show', 'add show 2'],
		],
	},
	{
		id: 'module-variable-opened',
		says: 'a block that opens later reads the variable as it is then',
		page: page(count, `${press('add', 'add')}${press('open', '() => { n = 1; }')}@if (n > 0) { <b>{read()}</b> }`),
		shows: 'add open 0',
		presses: [
			['add', 'add open 0'],
			['open', 'add open 1 1'],
		],
	},
	{
		id: 'module-variable-top-level-change',
		says: 'a statement at the top of the file that changes one of its values runs',
		page: page(
			`const list = [1];\nlist.push(2);\nfunction tag() { return tag.text; }\ntag.text = 'x';`,
			`${press('show', '() => { n = list.length; }')}<b>{tag()}</b>`,
		),
		shows: 'show x 0',
		presses: [['show', 'show x 2']],
	},
	{
		id: 'module-variable-attach',
		says: 'what a function made at the top of the file keeps is the same for attach and handlers',
		files: { 'bus.ts': bus },
		page: page(
			`import { make } from './bus.ts';\nconst bus = make();`,
			`<b attach={(node) => { bus.on(() => { node.textContent = 'told'; }); }}>-</b>${press('tell', '() => { bus.tell(); }')}`,
		),
		shows: '- tell 0',
		presses: [['tell', 'told tell 0']],
	},
	{
		id: 'module-variable-exported',
		says: 'a file that imports a variable reads what the exporting file changed',
		files: {
			'counter.tsrx': `export let hits = 0;
const hit = () => { hits += 1; };
export function Counter() @{ ${press('hit', 'hit')} }
`,
		},
		page: page(
			`import { Counter, hits } from './counter.tsrx';`,
			`<Counter />${press('show', '() => { n = hits; }')}`,
		),
		shows: 'hit show 0',
		presses: [
			['hit', 'hit show 0'],
			['show', 'hit show 1'],
		],
	},
];
