import { state } from '@markless/core';

export function App() @{
	let mood = state('calm');
	function hue() { return 'teal'; }
	function stampMood(host: HTMLElement) { host.setAttribute('data-mood', mood); }
	const tint = (color: string) => (host: HTMLElement) => { host.setAttribute('data-tint', color + '-' + hue()); };

	<section>
		<p data-named attach={stampMood} onClick={() => {}}>named</p>
		<p data-factory attach={tint('deep')} onClick={() => {}}>factory</p>
	</section>
}
