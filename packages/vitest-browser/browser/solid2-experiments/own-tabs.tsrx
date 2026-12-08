import { state } from '@markless/core';
import { Panel, SplitPanel } from './own-panel.tsrx';

export function OwnTabs() @{
	let tab = state('photos');
	let ticks = state(0);
	let sent = state('nothing');

	<main>
		<nav>
			<button type="button" data-photos class={tab === 'photos' ? 'selected' : ''} onClick={() => (tab = 'photos')}>Photos</button>
			<button type="button" data-videos class={tab === 'videos' ? 'selected' : ''} onClick={() => (tab = 'videos')}>Videos</button>
			<button type="button" data-files class={tab === 'files' ? 'selected' : ''} onClick={() => (tab = 'files')}>Files</button>
		</nav>
		<button type="button" data-tick onClick={() => (ticks = ticks + 1)}>Tick</button>
		<output data-sent>{sent}</output>
		<section data-content>
			@if (tab === 'photos') {
				<Panel tab="photos" ticks={ticks} onUpload={(to) => (sent = to)} />
			} @else if (tab === 'videos') {
				<Panel tab="videos" ticks={ticks} onUpload={(to) => (sent = to)} />
			} @else {
				<SplitPanel tab="files" ticks={ticks} onUpload={(to) => (sent = to)} />
			}
		</section>
	</main>
}
