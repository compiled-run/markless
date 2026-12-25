import { state } from '@markless/core';

export function Badge({ tone }: { readonly tone: string }) @{
	let presses = state(0);
	<i data-badge onClick={() => presses++}>{tone} {presses}</i>
}

export function Panel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	let count = state(0);
	<section>
		<button type="button" data-count onClick={() => count++}>{count}</button>
		<input data-typed />
		<span data-label>{label}</span>
		@if (open) { <p data-open>open {label}</p> } @else { <b data-shut>shut</b> }
	</section>
}

export function BadgePanel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	let count = state(0);
	<section>
		<button type="button" data-count onClick={() => count++}>{count}</button>
		<input data-typed />
		<span data-label>{label}</span>
		@if (open) { <Badge tone={label} /> } @else { <b data-shut>shut</b> }
	</section>
}

export function HandingPanel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	<BadgePanel open={open} label={label} />
}

export function BarePanel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	let count = state(0);
	<>
	<button type="button" data-count onClick={() => count++}>{count}</button>
	<input data-typed />
	<span data-label>{label}</span>
	@if (open) { <p data-open>open {label}</p> } @else { <b data-shut>shut</b> }
	</>
}
