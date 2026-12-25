import { OwnSave } from '../../src/saves-from/buttons.tsrx';
import { Frame } from '../../src/saves-from/frame.tsrx';
import { addVisit } from '../../src/saves-from/visits.ts';

export default function Framed() @{
	<Frame>
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		<OwnSave />
	</Frame>
}
