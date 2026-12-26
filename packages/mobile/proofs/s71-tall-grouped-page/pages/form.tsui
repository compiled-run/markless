import { state } from '@markless/core';

export default function Form() @{
	let a = state(false);
	let b = state(false);
	let c = state(false);
	let d = state(false);
	let e = state(false);
	<main>
		<style>
			main { padding: 16px; }
			.toggles { display: flex; flex-wrap: wrap; gap: 8px; }
			.t { padding: 8px 12px; border: 2px solid #44403c; border-radius: 8px; background: #f5f5f4; color: #1c1917; font-family: inherit; font-size: 16px; }
			.t.on { border-color: #166534; background: #dcfce7; color: #14532d; }
			.status { margin: 8px 0 0; color: #44403c; }
			.sheet { height: 1200px; margin-top: 16px; background: #e7e5e4; }
			.end { margin: 16px 0 0; color: #1c1917; }
		</style>
		<title>Form</title>
		<h1>Form</h1>
		<div class="toggles">
			<button class={a ? 't on' : 't'} onClick={() => (a = !a)}>{a ? 'A on' : 'A off'}</button>
			<button class={b ? 't on' : 't'} onClick={() => (b = !b)}>{b ? 'B on' : 'B off'}</button>
			<button class={c ? 't on' : 't'} onClick={() => (c = !c)}>{c ? 'C on' : 'C off'}</button>
			<button class={d ? 't on' : 't'} onClick={() => (d = !d)}>{d ? 'D on' : 'D off'}</button>
			<button class={e ? 't on' : 't'} onClick={() => (e = !e)}>{e ? 'E on' : 'E off'}</button>
		</div>
		@if (a) {
			<p class="status">A is on</p>
		}
		@if (b) {
			<p class="status">B is on</p>
		}
		<div class="sheet"></div>
		<p class="end">End of form</p>
	</main>
}
