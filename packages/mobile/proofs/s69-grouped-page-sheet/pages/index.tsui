import { state } from '@markless/core';
import { native, platform } from '@markless/device';

export default function App() @{
	let a = state(false);
	let b = state(false);
	let c = state(false);
	let d = state(false);
	let e = state(false);
	let picking = state(false);
	let city = state('nowhere yet');
	<main>
		<style>
			main { padding: 16px; }
			.toggles { display: flex; flex-wrap: wrap; gap: 8px; }
			.t { padding: 8px 12px; border: 2px solid #44403c; border-radius: 8px; background: #f5f5f4; color: #1c1917; font-family: inherit; font-size: 16px; }
			.t.on { border-color: #166534; background: #dcfce7; color: #14532d; }
			.open { display: block; margin-top: 16px; padding: 12px 20px; border: 2px solid #1d1b16; border-radius: 12px; background: #ffd166; color: #1d1b16; font-family: inherit; font-size: 18px; }
			.picker { padding: 24px; background: #e9f5f2; }
			.heading { font-size: 24px; font-weight: 700; color: #1b4332; }
			.city { display: block; width: 100%; margin-top: 12px; padding: 14px 16px; border: 2px solid #1b4332; border-radius: 10px; background: #ffffff; color: #1b4332; font-family: inherit; font-size: 18px; text-align: left; }
			.city:active { background: #b7e4c7; }
			.city:focus-visible { outline: 3px solid #2d6a4f; outline-offset: 2px; }
		</style>
		<title>Grouped sheet</title>
		<h1>Ship to {city}</h1>
		<div class="toggles">
			<button class={a ? 't on' : 't'} onClick={() => (a = !a)}>{a ? 'A on' : 'A off'}</button>
			<button class={b ? 't on' : 't'} onClick={() => (b = !b)}>{b ? 'B on' : 'B off'}</button>
			<button class={c ? 't on' : 't'} onClick={() => (c = !c)}>{c ? 'C on' : 'C off'}</button>
			<button class={d ? 't on' : 't'} onClick={() => (d = !d)}>{d ? 'D on' : 'D off'}</button>
			<button class={e ? 't on' : 't'} onClick={() => (e = !e)}>{e ? 'E on' : 'E off'}</button>
		</div>
		<button class="open" onClick={() => (picking = true)}>Choose city</button>
		@if (!platform.web) {
			<native.sheet open={picking} onChange={(open) => (picking = open)}>
				<div class="picker">
					<h2 class="heading">Choose a city</h2>
					<button
						class="city"
						onClick={() => {
							city = 'Osaka';
							picking = false;
						}}
					>
						Osaka
					</button>
					<button
						class="city"
						onClick={() => {
							city = 'Porto';
							picking = false;
						}}
					>
						Porto
					</button>
				</div>
			</native.sheet>
		} @else {
			<p class="heading">On the web, the cities open in a drawer</p>
		}
	</main>
}
