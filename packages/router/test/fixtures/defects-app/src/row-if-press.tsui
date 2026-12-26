import { state } from '@markless/core';

/** The list comes in as a prop, so nothing here can change it; the button is inside a row's `@if`. */
export function RowIfPress({ rows }: { readonly rows: readonly number[] }) @{
	let pressed = state('');
	<div>
		<ul>
			@for (const row of rows; key row) {
				<li>
					@if (row < 9) {
						<button type="button" data-row-press={String(row)} onClick={() => (pressed = `${pressed}${row}`)}>Press</button>
					}
				</li>
			}
		</ul>
		<p data-row-pressed="">{pressed}</p>
	</div>
}
