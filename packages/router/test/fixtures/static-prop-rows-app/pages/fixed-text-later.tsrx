import { state } from '@markless/core';
import { Names, Relay } from '../components/names.tsrx';

const word = 'constant';
const shout = (text: string) => text.toUpperCase();

export default function FixedTextLater() @{
	let items = state([{ id: 'a', name: 'Ann' }]);
	let open = state(false);
	<main data-page="fixed-text-later">
		<div>
			@if (open) {
				<div>
					<Names tag="literal" tone="cool" marks={false} items={items} />
					<Names tag={word} tone="cool" marks={true} note="noted" items={items} />
					<Names tag={shout('called')} tone="cool" marks={true} items={items} />
					<Relay tag="relayed" items={items} />
				</div>
			}
		</div>
		<button type="button" data-open onClick={() => { open = true; }}>open</button>
		<button type="button" data-more onClick={() => { items = [...items, { id: 'b', name: 'Bob' }]; }}>more</button>
		<button type="button" data-rename onClick={() => { items = items.map((item) => ({ ...item, name: item.name + '!' })); }}>rename</button>
	</main>
}
