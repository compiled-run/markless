import { state } from '@markless/core';
import { desk } from './desk.tsrx';

export default function OwnListPanel() @{
	const box = desk();
	let shown = state(true);
	<section>
		@if (shown) {
			<ul data-tags>
				@for (const tag of box.note?.tags ?? []; key tag) {
					<li>{tag}</li>
				}
			</ul>
		}
	</section>
}
