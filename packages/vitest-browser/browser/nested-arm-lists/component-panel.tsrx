import { state } from '@markless/core';
import { desk } from './desk.tsrx';
import TagList from './tag-list.tsrx';

export default function ComponentPanel() @{
	const box = desk();
	let shown = state(true);
	<section>
		@if (shown) {
			<div><p data-text>{box.note?.text}</p><TagList /></div>
		}
	</section>
}
