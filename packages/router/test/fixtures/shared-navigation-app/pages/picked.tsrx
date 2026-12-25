import { Picker, picker } from '../lib/pickers.tsrx';

export default function Picked() @{
	const p = picker();
	<main>
		<Picker />
		<p data-page>{p.v}</p>
	</main>
}
