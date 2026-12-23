import Beside from './beside.tsrx';
import { desk } from './desk.tsrx';
import OwnListPanel from './own-list-panel.tsrx';

export default function Page() @{
	const box = desk();
	<main>
		<Beside />
		<button data-open onClick={() => box.open()}>open</button>
		<button data-edit onClick={() => box.edit()}>edit</button>
		@if (box.note) {
			<OwnListPanel />
		}
	</main>
}
