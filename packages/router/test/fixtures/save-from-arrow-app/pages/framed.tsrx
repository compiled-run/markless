import { OwnSave } from '../src/buttons.tsrx';
import { Frame } from '../src/frame.tsrx';
import { addVisit } from '../src/visits.ts';

export default function Framed() @{
	<Frame>
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		<OwnSave />
	</Frame>
}
