import { state } from '@markless/core';
import { Group, Item } from './family.tsrx';

type Choice = { readonly value: string };

export default function Picker({ name, choices }: { readonly name: string; readonly choices: readonly Choice[] }) @{
	let picked = state('none');

	<div data-picker={name}>
		<Group onChange={(next: string) => (picked = String(next))}>
			@for (const choice of choices; key choice.value) {
				<Item value={choice.value}>{choice.value}</Item>
			}
		</Group>
		<output>{picked}</output>
	</div>
}
