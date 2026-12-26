import { state } from '@markless/core';

function armed() {
	return (host: HTMLElement) => { host.setAttribute('data-armed', 'yes'); };
}

export function App() @{
	let mood = state('calm');
	function hue() { return 'teal'; }
	function shout(word: string) { return word + '!'; }
	function stampMood(host: HTMLElement) { host.setAttribute('data-mood', 'calm-' + hue()); }
	const tint = (color: string) => (host: HTMLElement) => { host.setAttribute('data-tint', color + '-' + hue()); };

	const ready = () => (host: HTMLElement) => { host.setAttribute('data-ready', hue()); };

	<section>
		<p data-bare-factory attach={ready()} onClick={() => {}}>bare factory</p>
		<p data-module-factory attach={armed()} onClick={() => {}}>module factory</p>
		<p data-named attach={stampMood} onClick={() => {}}>named</p>
		<p data-inline attach={(host) => host.setAttribute('data-said', shout(mood))} onClick={() => {}}>inline</p>
		<p data-factory attach={tint('deep')} onClick={() => {}}>factory</p>
	</section>
}
