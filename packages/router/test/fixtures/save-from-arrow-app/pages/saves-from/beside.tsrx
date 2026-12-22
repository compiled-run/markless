import { state } from '@markless/core';
import { CalledSave, HandedSave, OwnSave } from '../../src/saves-from/buttons.tsrx';
import { Total } from '../../src/saves-from/total.tsrx';
import { addVisit } from '../../src/saves-from/visits.ts';

export default function Beside() @{
	let picked = state('none');
	const fixed = ['a', 'b'];

	<main>
		<Total room="beside" />
		<button type="button" data-press="arrow" onClick={() => addVisit()}>Arrow</button>
		<button type="button" data-press="direct" onClick={addVisit}>Direct</button>
		<OwnSave />
		<HandedSave onSave={() => addVisit()} />
		<CalledSave onSave={() => addVisit()} />
		<button type="button" data-pick onClick={() => (picked = 'one')}>{picked}</button>
		<ul>
			@for (const row of fixed; key row) {
				<li><button type="button" data-press={`row-${row}`} onClick={() => addVisit()}>Row</button></li>
			}
		</ul>
	</main>
}
