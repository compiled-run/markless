import { desk } from './desk.tsrx';

export default function TagList() @{
	const box = desk();
	<ul data-tags>
		@for (const tag of box.note?.tags ?? []; key tag) {
			<li>{tag}</li>
		}
	</ul>
}
