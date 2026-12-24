import type { OrdinaryPage } from './page.ts';

const page = (shown: string) => `import { box } from './box.tsrx';

export default function Page() @{
	const a = box();
	<main>
		<button type="button" data-t="add" onClick={() => a.add()}>add</button>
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
			'box.tsrx': `import { shared, state } from '@markless/core';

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
		id: 'shared-getters',
		says: 'a getter and an expression in what a shared() returns follow its state',
		files: {
			'box.tsrx': `import { shared, state } from '@markless/core';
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
