import { state } from '@markless/core';
import { modal } from '../../index.ts';

export default function GlobalEvent() @{
	let presses = state(0);
	let keys = state(0);
	let plain = state(0);

	<section>
		<button type="button" data-testid="background">Background</button>
		<output data-testid="presses">{presses}</output>
		<output data-testid="keys">{keys}</output>
		<output data-testid="plain">{plain}</output>
		<div onDocumentKeyDown={() => plain++}></div>
		<modal.root data-testid="root" open={false} onDocumentPointerDown={() => presses++}>
			<modal.backdrop data-testid="backdrop" onDocumentKeyDown={() => keys++}>
				<modal.content data-testid="content" aria-label="Empty"></modal.content>
			</modal.backdrop>
		</modal.root>
	</section>
}
