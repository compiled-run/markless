import { OwnSave } from '../../src/saves-from/buttons.tsrx';
import { addVisit } from '../../src/saves-from/visits.ts';

export default function NothingLoaded() @{
	<main>
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		<OwnSave />
	</main>
}
