import { state } from '@markless/core';
import { Middle } from '../../components/middle.tsrx';
import { BasketPanel, ClassRowsPanel, CounterPanel, IconPanel, NestedPanel, TagRowsPanel } from '../../components/panels.tsrx';

const OWNER = { name: 'ada' };
const BASKET = [{ id: 'f', name: 'fig', tone: 'blue' }];

export default function Home() @{
	let shown = state(false);
	let deep = state(false);
	let fruits = state([
		{ id: 'a', name: 'apple', tone: 'red' },
		{ id: 'p', name: 'pear', tone: 'green' },
	]);
	<main>
		<button type="button" data-toggle onClick={() => (shown = !shown)}>Toggle</button>
		<button type="button" data-deep onClick={() => (deep = !deep)}>Deep</button>
		<button type="button" data-add onClick={() => (fruits = [...fruits, { id: 'k', name: 'kiwi', tone: 'brown' }])}>Add</button>
		<IconPanel open={shown} label="home" />
		<CounterPanel open={shown} label="home" />
		<ClassRowsPanel open={shown} fruits={fruits} />
		<TagRowsPanel open={shown} fruits={fruits} />
		<NestedPanel open={shown} deep={deep} label="home" />
		<BasketPanel open={shown} owner={OWNER} fruits={BASKET} />
		<Middle open={shown} label="middle" />
	</main>
}
