import { state } from '@markless/core';

function Tile({ name }: { name: string }) @{
	let taps = state(0);

	<button data-tile onClick={() => taps++}>{name}:{taps}</button>
}

function Frame({ children }: { children?: unknown }) @{
	<div>{children}</div>
}

const first = [
	{ id: 'a', name: 'ann' },
	{ id: 'b', name: 'bo' },
];

export default function ListArm() @{
	let open = state(true);
	let rows = state(first);
	const none = state<string[]>([]);

	<section>
		<button data-toggle onClick={() => (open = !open)}>Toggle</button>
		<button data-rename onClick={() => (rows = rows.map((row) => ({ ...row, name: `${row.name}!` })))}>Rename</button>
		@if (open) {
			<>
				<ul>
					@for (const row of rows; key row.id) {
						<li><Tile name={row.name} /></li>
					}
				</ul>
				<Frame>
					@for (const row of rows; key row.id) {
						<p><Tile name={row.name} /></p>
					}
				</Frame>
				<div>
					@for (const one of none; key one) {
						<p>{one}</p>
					} @empty {
						<Tile name="none" />
					}
				</div>
			</>
		}
	</section>
}
