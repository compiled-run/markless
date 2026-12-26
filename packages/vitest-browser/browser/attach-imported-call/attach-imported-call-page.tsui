import { state } from '@markless/core';
import { labelled, watch } from './watch.ts';

export default function AttachImportedCallPage() @{
	let pressed = state(0);
	const named = { label: `start ${pressed}` };

	<main>
		<div data-plain attach={(el) => watch(el)}>
			<button type="button" data-plain-press onClick={() => pressed++}>{pressed}</button>
		</div>
		<div data-labelled attach={(node) => watch(node, `label-${node.tagName.toLowerCase()}`)}>
			<button type="button" data-labelled-press onClick={() => pressed++}>press</button>
		</div>
		<div data-body-const attach={labelled(named)}>
			<button type="button" data-body-const-press onClick={() => pressed++}>press</button>
		</div>
		<div data-asserted attach={labelled({ label: `start ${pressed}` } as const)}>
			<button type="button" data-asserted-press onClick={() => pressed++}>press</button>
		</div>
	</main>
}
