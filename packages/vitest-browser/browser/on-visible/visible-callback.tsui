import { state } from '@markless/core';

function Watch({ onSeen }: { readonly onSeen: () => void }) @{
	<p onVisible={onSeen}>watched</p>
}

export default function VisibleCallback() @{
	let view = state<{ seen?: boolean[] }>({ seen: [] });
	<main>
		<Watch onSeen={() => { view.seen = [true]; }} />
		<output data-seen>@if (view.seen![0]) { <b>1</b> } @else { <b>0</b> }</output>
	</main>
}
