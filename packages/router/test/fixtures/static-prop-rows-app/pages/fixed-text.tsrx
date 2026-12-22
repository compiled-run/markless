import { state } from '@markless/core';
import { Names, Relay } from '../components/names.tsrx';

const word = 'constant';
const shout = (text: string) => text.toUpperCase();

export default function FixedText() @{
	let items = state([{ id: 'a', name: 'Ann' }]);
	let live = state('live');
	<main data-page="fixed-text">
		<Names tag="literal" tone="cool" marks={false} items={items} />
		<Names tag={word} tone="cool" marks={true} note="noted" items={items} />
		<Names tag={shout('called')} tone="cool" marks={true} items={items} />
		<Relay tag="relayed" items={items} />
		<Names tag={live} tone="cool" marks={true} items={items} />
		<button type="button" data-more onClick={() => { items = [...items, { id: 'b', name: 'Bob' }]; }}>more</button>
		<button type="button" data-rename onClick={() => { items = items.map((item) => ({ ...item, name: item.name + '!' })); }}>rename</button>
		<button type="button" data-word onClick={() => { live = 'moved'; }}>word</button>
	</main>
}
