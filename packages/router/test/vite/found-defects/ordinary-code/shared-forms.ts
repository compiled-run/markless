import type { OrdinaryPage } from './page.ts';

const page = (shown: string) => `import { box } from './box.tsui';

export default function Page() @{
	const a = box();
	<main>
		<button type="button" data-t="add" onClick={() => { const step = 100; a.add(); console.debug(step); }}>add</button>
		<button type="button" data-t="reset" onClick={() => { a.reset(); }}>reset</button>
		<b>${shown}</b>
	</main>
}
`;

export const sharedForms: readonly OrdinaryPage[] = [
	{
		id: 'shared-local-functions',
		says: 'a shared() may keep its functions and fixed values as locals and return them by name',
		files: {
			'box.tsui': `import { shared, state } from '@markless/core';

export const box = shared(() => {
	const step = 2;
	const start = 1;
	let count = state(1);
	function move(by: number) { count = count + by; }
	function put(to: number) { count = to; }
	const add = () => move(step);
	const api = { count, step, add, reset() { const count = start; put(count); } };
	return api;
});
`,
		},
		page: page('{a.count}/{a.step}'),
		shows: 'add reset 1/2',
		presses: [
			['add', 'add reset 3/2'],
			['add', 'add reset 5/2'],
			['reset', 'add reset 1/2'],
		],
	},
	{
		id: 'shared-local-data',
		says: 'the lists and objects a shared() declares beside its state are there in its methods and computed values',
		files: {
			'box.tsui': `import { computed, shared, state } from '@markless/core';
import { LIMIT } from './limits.ts';

export const box = shared(() => {
	const pages = ['a', 'b', 'c'];
	const last = pages.length - 1;
	const names: Record<string, string> = { a: 'first', b: 'second', c: 'third' };
	const wide = { by: LIMIT };
	let at = state(0);
	const name = computed(() => names[pages[at]]);
	return {
		at,
		name,
		add() { at = at === last ? 0 : at + 1; },
		reset() { at = pages.indexOf('b') + wide.by; },
	};
});
`,
			'limits.ts': 'export const LIMIT = 1;\n',
		},
		page: page('{a.at}/{a.name}'),
		shows: 'add reset 0/first',
		presses: [
			['add', 'add reset 1/second'],
			['reset', 'add reset 2/third'],
			['add', 'add reset 0/first'],
		],
	},
	{
		id: 'shared-local-helper-async',
		says: 'an async computed of a shared() uses a function and a list declared beside it',
		files: {
			'box.tsui': `import { computed, shared, state } from '@markless/core';
import { load } from './load.ts';

export const box = shared(() => {
	const names = ['ada', 'bob'];
	const shout = (text: string) => text.toUpperCase();
	let at = state(0);
	const name = computed(async () => shout(await load(names[at])));
	return { name, add() { at = at + 1; }, reset() { at = 0; } };
});
`,
			'load.ts': 'export const load = async (name: string) => `${name}!`;\n',
		},
		page: page('@try { <i>{a.name}</i> } @pending { <i>wait</i> } @catch (error) { <i>{String(error)}</i> }'),
		shows: 'add reset ADA!',
		presses: [
			['add', 'add reset BOB!'],
			['reset', 'add reset ADA!'],
		],
	},
	{
		id: 'shared-getters',
		says: 'a getter and an expression in what a shared() returns follow its state',
		files: {
			'box.tsui': `import { shared, state } from '@markless/core';
import { LIMIT } from './limits.ts';

export const box = shared(() => {
	let count = state(1);
	const twice = (n: number) => n * 2;
	return {
		get count() { return count; },
		get double() { return twice(count); },
		next: count + 1,
		get most() { return LIMIT; },
		add() { count++; },
		reset() { count = 1; },
	};
});
`,
			'limits.ts': 'export const LIMIT = 9;\n',
		},
		page: page('{a.count}/{a.double}/{a.next}/{a.most}'),
		shows: 'add reset 1/2/2/9',
		presses: [
			['add', 'add reset 2/4/3/9'],
			['add', 'add reset 3/6/4/9'],
			['reset', 'add reset 1/2/2/9'],
		],
	},
];
