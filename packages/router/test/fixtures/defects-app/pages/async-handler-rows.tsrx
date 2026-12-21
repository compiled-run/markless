import { state } from '@markless/core';

const held = (): Promise<void> =>
	new Promise((resolve) => {
		(globalThis as { __finishSlow?: () => void }).__finishSlow = resolve;
	});

export default function AsyncHandlerRowsPage() @{
	let rows = state([{ id: 'a' }, { id: 'b' }]);
	let quick = state(0);
	let picked = state('');
	<main>
		<ul>
			@for (const row of rows; key row.id) {
				<li>
					<button type="button" data-row-return={row.id} onClick={() => held()}>
						{row.id}
					</button>
					<button
						type="button"
						data-row-pick={row.id}
						onClick={() => {
							picked = row.id;
							return held();
						}}
					>
						pick {row.id}
					</button>
				</li>
			}
		</ul>
		<output data-picked>{picked}</output>
		<button type="button" data-quick onClick={() => (quick = quick + 1)}>
			quick
		</button>
		<output data-quick-count>{quick}</output>
	</main>;
}
