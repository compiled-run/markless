import { computed, state } from '@markless/core';

// Keeps nothing of its own, and its press reads a prop that also moves an attribute.
function Gate({ label, armed, onPress }) @{
	<li data-gate={label} data-armed={armed ? 'yes' : 'no'}>
		<button data-press={label} onClick={() => onPress(`${label} ${armed ? 'armed' : 'safe'}`)}>{armed ? 'Fire' : 'Test'}</button>
	</li>
}

export default function Gates() @{
	const gates = state([{ id: 'north' }, { id: 'south' }]);
	let armed = state('none');
	let last = state('-');
	const shown = computed(() => gates.map((gate) => ({ ...gate, armed: gate.id === armed })));

	<main>
		<button data-arm onClick={() => armed = 'south'}>Arm</button>
		<output data-last>{last}</output>
		<ul>
			@for (const gate of shown; key gate.id) {
				<Gate label={gate.id} armed={gate.armed} onPress={(word) => last = word} />
			}
		</ul>
	</main>
}
