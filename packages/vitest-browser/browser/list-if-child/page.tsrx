import { state } from '@markless/core';
import { TURNS, type Turn } from './file.ts';
import Files from './files.tsrx';

export default function Page() @{
	let turns = state<readonly Turn[]>([]);

	<div>
		<button type="button" data-load onClick={() => (turns = TURNS)}>Load</button>
		<ol>
			@for (const turn of turns; key turn.id) {
				<li>
					@for (const note of turn.notes; key note) {
						<i>{note}</i>
					}
					<Files files={turn.files} />
				</li>
			}
		</ol>
	</div>
}
