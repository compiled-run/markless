import { state } from '@markless/core';
import { Choice } from './choice.tsrx';

export function ChoiceArm({ name, onPick }: { readonly name: string; readonly onPick: (id: string) => void }) @{
	let open = state(false);
	<section data-arm={name}>
		<button type="button" data-open onClick={() => (open = !open)}>{name}</button>
		@if (open) {
			<Choice id="arm" onPick={onPick} />
		}
	</section>
}
