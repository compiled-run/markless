import { state } from '@markless/core';
import { select } from '../../index.ts';

// A list short enough to scroll, with one option nobody may choose, handed over open
// so a resting pointer can sit over it while the keyboard walks.
export function PointerList() @{
	let chosen = state('');
	let calls = state(0);

	<section>
		<select.root
			open
			data-testid="root"
			onChange={(value: string) => {
				chosen = value;
				calls = calls + 1;
			}}
		>
			<select.label data-testid="label">Crew</select.label>
			<select.trigger data-testid="trigger">Pick a crew</select.trigger>
			<select.content data-testid="content" style="max-height: 120px; overflow-y: auto">
				<select.item value="north" data-testid="north" style="height: 30px">North</select.item>
				<select.item value="south" data-testid="south" style="height: 30px">South</select.item>
				<select.item value="east" disabled data-testid="east" style="height: 30px">East</select.item>
				<select.item value="west" data-testid="west" style="height: 30px">West</select.item>
				<select.item value="harbour" data-testid="harbour" style="height: 30px">Harbour</select.item>
				<select.item value="ridge" data-testid="ridge" style="height: 30px">Ridge</select.item>
				<select.item value="valley" data-testid="valley" style="height: 30px">Valley</select.item>
				<select.item value="summit" data-testid="summit" style="height: 30px">Summit</select.item>
				<select.item value="delta" data-testid="delta" style="height: 30px">Delta</select.item>
				<select.item value="canyon" data-testid="canyon" style="height: 30px">Canyon</select.item>
			</select.content>
		</select.root>
		<output data-testid="value">{chosen}</output>
		<output data-testid="calls">{calls}</output>
		<button type="button" data-testid="after" style="margin-top: 200px">After</button>
	</section>
}
