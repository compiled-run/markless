import { state } from '@markless/core';
import { native, platform } from '@markless/device';

export default function App() @{
	let picking = state(false);
	let note = state('Not typing');
	let taps = state(0);
	<main>
		<h1>Delivery</h1>
		@if (!platform.web) {
			<>
				<button onClick={() => (picking = true)}>Add a note</button>
				<native.sheet open={picking} onChange={(open) => (picking = open)} snapPoints={[0.5, 1]}>
					<h2>Note for the driver</h2>
					<input aria-label="Note" onFocus={() => (note = 'Typing a note')} onBlur={() => (note = 'Left the note')} />
					<button onClick={() => (taps = taps + 1)}>Ring twice</button>
					<p>{note}</p>
					<p>Rings {taps}</p>
				</native.sheet>
			</>
		} @else {
			<>
				<input aria-label="Note" onFocus={() => (note = 'Typing a note')} onBlur={() => (note = 'Left the note')} />
				<button onClick={() => (taps = taps + 1)}>Ring twice</button>
				<p>{note}</p>
				<p>Rings {taps}</p>
			</>
		}
	</main>
}
