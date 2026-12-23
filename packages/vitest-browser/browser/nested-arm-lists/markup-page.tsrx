import Beside from './beside.tsrx';
import { desk } from './desk.tsrx';

export default function Page() @{
	const box = desk();
	<main>
		<Beside />
		<button data-open onClick={() => box.open()}>open</button>
		<button data-edit onClick={() => box.edit()}>edit</button>
		@if (box.note) {
			<section>
				@if (box.note.text) {
					<ul data-tags>
						@for (const tag of box.note?.tags ?? []; key tag) {
							<li>{tag}</li>
						}
					</ul>
				}
			</section>
		}
	</main>
}
