import { state } from '@markless/core';

export default function NewNote() @{
	let editing = state('Not editing');
	let note = state('');
	<main class="page">
		<style>
			.page {
				padding: 24px;
				background: #fbf8f1;
				color: #1f1d1a;
			}
			.heading {
				margin: 0 0 12px;
				font-size: 26px;
				font-weight: 700;
			}
			.field {
				display: grid;
				gap: 6px;
				font-weight: 600;
			}
			.field textarea {
				display: block;
				width: 100%;
				height: 340px;
				padding: 12px 14px;
				border: 2px solid #e4ddcf;
				border-radius: 10px;
				background: #ffffff;
				font: inherit;
				font-weight: 400;
			}
		</style>
		<h1 class="heading">New note</h1>
		<p>{editing}</p>
		<label class="field">
			Note
			<textarea
				value={note}
				onInput={(event) => (note = event.currentTarget.value)}
				onFocus={() => (editing = 'Editing note')}
				onBlur={() => (editing = 'Note left')}
			></textarea>
		</label>
	</main>
}
