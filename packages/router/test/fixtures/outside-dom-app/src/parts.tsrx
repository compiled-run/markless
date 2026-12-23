import { state } from '@markless/core';

export function Counter({ name }: { readonly name: string }) @{
	let count = state(0);

	<section data-part={name}>
		<h2>{name}</h2>
		<p class={count > 0 ? 'on' : 'off'}>count is {count} so far</p>
		<button type="button" data-press onClick={() => count++}>add</button>
	</section>
}

export function Toggle({ name }: { readonly name: string }) @{
	let open = state(false);

	<section data-part={name}>
		<button type="button" data-press onClick={() => { open = !open; }}>more</button>
		@if (open) {
			<p data-fixed>opened {name}</p>
		}
	</section>
}

export function Rows({ name }: { readonly name: string }) @{
	let rows = state([{ id: 1, label: 'one' }, { id: 2, label: 'two' }]);
	let picked = state('none');

	<section data-part={name}>
		<ul>
			@for (const row of rows; key row.id) {
				<li>
					<span>{row.label}</span>
					<button type="button" data-pick onClick={() => { picked = row.label; }}>pick</button>
				</li>
			}
		</ul>
		<button type="button" data-press onClick={() => { rows.push({ id: rows.length + 1, label: `row ${rows.length + 1}` }); }}>add row</button>
		<output>{picked}</output>
	</section>
}

export function Field({ name }: { readonly name: string }) @{
	let text = state('');

	<section data-part={name}>
		<label>
			name
			<input type="text" data-type value={text} onInput={(event) => { text = (event.currentTarget as HTMLInputElement).value; }} />
		</label>
		<output>{text}</output>
	</section>
}

export function OpenArm({ name }: { readonly name: string }) @{
	let open = state(true);
	let count = state(0);

	<section data-part={name}>
		@if (open) {
			<div>
				<p>arm <b>of</b> {count} presses</p>
				<button type="button" data-press onClick={() => count++}>count in arm</button>
			</div>
		}
		<button type="button" data-shut onClick={() => { open = !open; }}>shut</button>
	</section>
}

export function RowState({ name }: { readonly name: string }) @{
	let rows = state([{ id: 1, n: 0, open: true }, { id: 2, n: 0, open: false }]);

	<section data-part={name}>
		<h2>rows</h2>
		@for (const row of rows; key row.id) {
			<div>
				<em>row</em> has {row.n} hits
				<button type="button" data-press onClick={() => { row.n++; row.open = !row.open; }}>hit</button>
				@if (row.open) { <i>open {row.n}</i> }
			</div>
		}
		<p data-static>after the rows</p>
	</section>
}

export function Beside({ name }: { readonly name: string }) @{
	let count = state(0);

	<section data-part={name}>
		<p>{count} left <b>middle</b> right {count}</p>
		<button type="button" data-press onClick={() => count++}>both</button>
	</section>
}
