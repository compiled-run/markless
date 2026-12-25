import { state } from '@markless/core';
import Label from './oac-label.tsrx';

export default function OacPage() @{
	let running = state('');
	let done = state('Saved');

	<main>
		<div data-row>
			@if (running) {
				<p><Label text={running} /></p>
			} @else {
				<div>
					@if (done) {
						<p><Label text={done} /></p>
					} @else {
						<p><Label text="Idle" /></p>
					}
				</div>
			}
		</div>
		<button type="button" data-same onClick={() => { done = ''; running = 'Working'; }}>Same turn</button>
		<button type="button" data-next onClick={() => { done = ''; Promise.resolve().then(() => { running = 'Working'; }); }}>Next turn</button>
		<button type="button" data-later onClick={() => { done = ''; setTimeout(() => { running = 'Working'; }, 1); }}>Later</button>
		<button type="button" data-back onClick={() => { running = ''; done = 'Saved'; }}>Back</button>
		<button type="button" data-clear onClick={() => { done = ''; }}>Clear</button>
	</main>
}
