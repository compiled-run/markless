import { state } from '@markless/core';

type Choice = { readonly name: string; readonly at: { readonly shelf: number } };

function Chooser({ onChoose }: { readonly onChoose: (choice: Choice) => void }) @{
	<button data-press="callback" onClick={() => onChoose({ name: 'atlas', at: { shelf: 4 } })}>choose</button>;
}

export default function Pressed() @{
	let said = state('nothing');
	let attached = state('nothing');
	const named = ({ currentTarget }: { readonly currentTarget: HTMLElement }) =>
		(said = `named ${currentTarget.dataset.press}`);

	<main data-page="pressed">
		<output data-said>{said}</output>
		<output data-attached>{attached}</output>
		<button data-press="field" onClick={({ currentTarget }) => (said = `field ${currentTarget.dataset.press}`)}>field</button>
		<button data-press="nested" onClick={({ currentTarget: { dataset: { press } }, type: kind }) => (said = `${kind} ${press}`)}>nested</button>
		<button data-press="default" onClick={({ missing = said }: { readonly missing?: string }) => (said = `was ${missing}`)}>default</button>
		<button data-press="rest" onClick={(...all) => (said = `${all.length} ${all[0]!.type}`)}>rest</button>
		<button data-press="named" onClick={named}>named</button>
		<Chooser onChoose={({ name, at: { shelf } }) => (said = `${name} ${shelf}`)} />
		<p id="spot" attach={({ id }) => { attached = id; }}>spot</p>
	</main>;
}
