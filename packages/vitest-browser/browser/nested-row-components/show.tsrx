import { state } from '@markless/core';

export function Press({ name }: { readonly name: string }) @{
	const seen = state({ text: '' });
	<div>
		<button data-press={name} onClick={() => (seen.text = 'press:' + name)}>p</button>
		<span data-seen={name}>{seen.text}</span>
	</div>
}

export function Show({ label }: { readonly label: string }) @{
	<section><Press name={label} /></section>
}
