import { Choice } from './choice.tsrx';

export function ChoiceLead({ name }: { readonly name: string }) @{
	<b><Choice id={name} onPick={() => {}} /></b>
}

export function ChoiceRows({ items, onPick }: { readonly items: ReadonlyArray<{ readonly id: string }>; readonly onPick: (id: string) => void }) @{
	<ul>
		@for (const item of items; key item.id) {
			<li><Choice id={item.id} onPick={onPick} /></li>
		}
	</ul>
}
