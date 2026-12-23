import Beside from './beside.tsrx';
import { desk } from './desk.tsrx';
import ComponentHost from './component-host.tsrx';

export default function Page() @{
	const box = desk();
	<main>
		<Beside />
		<button data-open onClick={() => box.open()}>open</button>
		<button data-edit onClick={() => box.edit()}>edit</button>
		<ComponentHost />
	</main>
}
