import { state } from '@markless/core';

type Label = { readonly label: string };

export function Badge({ tone }: { readonly tone: string }) @{
	let presses = state(0);
	<i data-badge onClick={() => presses++}>{tone} {presses}</i>
}

export function Opener({ label }: Label) @{
	let open = state(false);
	<section>
		<u data-flip onClick={() => (open = !open)}>flip</u>
		@if (open) {
			<Badge tone={label} />
		} @else {
			<b>shut</b>
		}
	</section>
}

export function Handing({ label }: Label) @{
	<Opener label={label} />
}

function Middle({ name }: { readonly name: string }) @{
	<Opener label={name} />
}

export function Renaming({ title }: { readonly title: string }) @{
	<Middle name={title} />
}

export function Picking({ person }: { readonly person: { readonly name: string } }) @{
	<Opener label={person.name} />
}

export function Shouting({ label }: Label) @{
	<Opener label={label.toUpperCase()} />
}
