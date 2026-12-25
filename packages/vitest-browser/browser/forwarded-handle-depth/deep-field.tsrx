import { element, state } from '@markless/core';

function Field({ input }: { input: HTMLInputElement | undefined }) @{
	<label>Name <input data-fhd-input el={input} /></label>
}

function Fieldset({ input }: { input: HTMLInputElement | undefined }) @{
	<fieldset><Field input={input} /></fieldset>
}

function Form({ input }: { input: HTMLInputElement | undefined }) @{
	<form><Fieldset input={input} /></form>
}

export default function DeepFieldPage() @{
	const nameInput = element<HTMLInputElement | undefined>();
	let seen = state('');

	<section data-fhd-page data-seen={seen}>
		<button
			type="button"
			data-fhd-focus
			onClick={() => {
				nameInput?.focus();
				seen = nameInput?.tagName ?? 'none';
			}}
		>Focus</button>
		<Form input={nameInput} />
	</section>
}
