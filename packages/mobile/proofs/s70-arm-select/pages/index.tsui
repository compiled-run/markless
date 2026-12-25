import { state } from '@markless/core';

const TAGS = ['Work', 'Home', 'Ideas'];

export default function Retag() @{
	let note = state<{ tag: string } | null>(null);
	let tag = state('');
	<main class="page">
		<style>
			.page {
				padding: 24px;
			}
			.card {
				padding: 16px;
				border: 1px solid #c9c2ad;
				border-radius: 10px;
				background: #ffffff;
			}
			.field {
				display: block;
				width: 100%;
				padding: 12px 14px;
				border: 1px solid #c9c2ad;
				border-radius: 10px;
				background: #fffdf7;
			}
			.button {
				display: block;
				margin-top: 12px;
				padding: 10px 16px;
				border: 1px solid #c9c2ad;
				border-radius: 10px;
				background: #ffffff;
				color: #1d2a24;
				font-family: inherit;
				font-size: 17px;
			}
		</style>
		<title>Retag</title>
		@if (note) {
			<form class="card">
				<select
					class="field"
					aria-label="Tag"
					onChange={(event) => (tag = (event.target as HTMLSelectElement).value)}
				>
					@for (const option of TAGS; key option) {
						<option value={option} selected={option === note.tag}>
							{option}
						</option>
					}
				</select>
			</form>
		} @else {
			<p class="card">No note open</p>
		}
		<button class="button" onClick={() => (note = { tag: 'Ideas' })}>Edit note</button>
		<p>{tag === '' ? 'Not retagged' : `Retagged ${tag}`}</p>
	</main>
}
