import { state } from '@markless/core';

export type Note = { readonly id: string; readonly kind: string; readonly heading: string; readonly body: string };

export function Notice({ note }: { readonly note: Note | null }) @{
	let dismissed = state('');

	<section data-notice>
		@if (note && dismissed !== note.id) {
			<ol>
				<li data-note>
					<button type="button" data-dismiss onClick={() => (dismissed = note.id)}>x</button>
					@if (note.kind === 'good') {
						<b>good</b>
					} @else if (note.kind === 'bad') {
						<i>bad</i>
					}
					<div>
						@if (note.heading) {
							<p>{note.heading}</p>
						}
						<p>{note.body}</p>
					</div>
				</li>
			</ol>
		}
	</section>
}

export default function NotePage() @{
	let note = state<Note | null>(null);

	<main>
		<button type="button" data-post onClick={() => (note = { id: 'n1', kind: 'good', heading: 'Saved', body: 'All done' })}>Post</button>
		<Notice note={note} />
	</main>
}
