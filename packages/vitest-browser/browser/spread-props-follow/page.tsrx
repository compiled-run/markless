import { state } from '@markless/core';
import { ToText, RestToText, ToWhole, ToArm, ToDecided, ToListed, ToReopenedArm, Twice, Overridden } from './parts.tsrx';

export default function Page() @{
	let name = state('Ann');
	let rows = state([{ id: 1, name: 'Ann' }]);
	<main>
		<button type="button" data-rename onClick={() => {
				name += '!';
				rows[0].name += '!';
			}}>rename</button>
		<div data-place="ToText"><ToText label={name} /></div>
		<div data-place="RestToText"><RestToText label={name} /></div>
		<div data-place="ToWhole"><ToWhole label={name} /></div>
		<div data-place="ToArm"><ToArm label={name} /></div>
		<div data-place="ToDecided"><ToDecided label={name} /></div>
		<div data-place="ToListed"><ToListed label={name} /></div>
		<div data-place="Twice"><Twice label={name} /></div>
		<div data-place="Overridden"><Overridden label={name} /></div>
		<div data-place="ToReopenedArm"><ToReopenedArm label={name} /></div>
		<div data-place="in a row">
			@for (const row of rows; key row.id) {
				<ToText label={row.name} />
			}
		</div>
	</main>
}
