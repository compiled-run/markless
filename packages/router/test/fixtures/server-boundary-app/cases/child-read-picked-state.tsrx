import { state } from '@markless/core';
import { PickedReader } from '../components/picked-reader.tsrx';

export default function PickedState() @{
	let chosen = state('a');

	<main>
		<PickedReader name={chosen} />
		<button type="button" onClick={() => chosen = 'b'}>{'Pick'}</button>
	</main>
}
