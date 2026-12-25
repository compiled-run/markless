import { state } from '@markless/core';
import { Feed } from './feed.tsrx';
import { log } from './log.tsrx';

const item = (id: string) => ({ id, open: true, words: ['yes', 'no'] });

export default function NestedIfPage() @{
	const said = log();
	let items = state([item('a')]);
	<main>
		<button data-add onClick={() => (items = [...items, item('b')])}>add</button>
		<output>{said.said}</output>
		<Feed items={items} />
	</main>
}
