import { OwnSave } from '../src/buttons.tsrx';
import { addVisit } from '../src/visits.ts';

export default function NothingLoaded() @{
	<main>
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		<OwnSave />
	</main>
}
