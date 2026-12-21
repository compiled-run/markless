import { state } from '@markless/core';
import { dismissOnPress } from './dismiss.ts';

export default function PanelPage() @{
	let shown = state(true);

	<main>
		<output data-shown>{String(shown)}</output>
		<div data-panel attach={(el) => dismissOnPress(() => (shown = false))(el)} onVisible={() => {}}>Close me</div>
	</main>
}
