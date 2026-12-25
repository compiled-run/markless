import { state } from '@markless/core';

const first = [{ id: 'a', kind: 'title', words: [{ id: 'w1', loud: true, text: 'Plan' }] }, { id: 'b', kind: 'line', words: [{ id: 'w1', loud: false, text: 'walk' }, { id: 'w2', loud: true, text: 'home' }] }];

// An @if inside an arm of the row's own @switch: such a row is drawn whole, and its inner lists fill in right after.
export default function Notes() @{
	let notes = state([{ id: 'n1', kind: 'note', open: true, label: 'draft', parts: first }]);
	let flashed = state(0);

	<main>
		<button data-close onClick={() => notes = notes.map((note) => ({ ...note, open: false, label: 'final' }))}>Close</button>
		<button data-flash onClick={() => { const was = notes; notes = notes.map((note) => ({ ...note, open: false, label: 'final' })); notes = was; flashed++; }}>Flash</button>
		<output data-flashed>{flashed}</output>
		<button data-grow onClick={() => notes = notes.map((note) => ({ ...note, open: true, parts: [...note.parts, { id: 'c', kind: 'line', words: [{ id: 'w1', loud: false, text: 'again' }] }] }))}>Grow</button>
		<ol>
			@for (const note of notes; key note.id) {
				<li data-note={note.id} data-open={note.open ? 'yes' : 'no'}>
					<b data-label>{note.label}</b>
					@switch (note.kind) {
						@case 'note': {
							<div data-parts>
								@for (const part of note.parts; key part.id) {
									@switch (part.kind) {
										@case 'title': {
											<h2>
											@for (const word of part.words; key word.id) {
												@if (word.loud) {
													<strong>{word.text}</strong>
												} @else {
													<span>{word.text}</span>
												}
											}
											</h2>
										}
										@default: {
											<p>
											@for (const word of part.words; key word.id) {
												@if (word.loud) {
													<strong>{word.text}</strong>
												} @else {
													<span>{word.text}</span>
												}
											}
											</p>
										}
									}
								}
							</div>
						}
						@default: {
							@if (note.label) {
								<p>{note.kind}</p>
							}
						}
					}
				</li>
			}
		</ol>
	</main>
}
