import { computed, state } from '@markless/core';
import { answer } from '../matched-values/gates.ts';
import { FilesPanel, Panel } from './held-panel.tsrx';

export function HeldTabs() @{
	let tab = state('photos');
	let ticks = state(0);
	let sent = state('nothing');
	const notes = computed(async () => answer(`notes:${tab}`, `Notes for ${tab}`));

	<main>
		<nav>
			<button type="button" data-photos class={tab === 'photos' ? 'selected' : ''} onClick={() => (tab = 'photos')}>Photos</button>
			<button type="button" data-videos class={tab === 'videos' ? 'selected' : ''} onClick={() => (tab = 'videos')}>Videos</button>
			<button type="button" data-files class={tab === 'files' ? 'selected' : ''} onClick={() => (tab = 'files')}>Files</button>
		</nav>
		<button type="button" data-tick onClick={() => (ticks = ticks + 1)}>Tick</button>
		<button type="button" data-outside onClick={() => (sent = `outside ${tab}`)}>Send from outside</button>
		<output data-sent>{sent}</output>
		@try {
			<section data-content>
				<p data-heading>{tab}: {notes}</p>
				<button type="button" data-here onClick={() => (sent = `here ${tab}`)}>Upload here</button>
				<button type="button" data-here-pair onClick={() => (sent = `${notes} to ${tab}`)}>Upload these notes</button>
				@if (tab === 'files') {
					<FilesPanel tab={tab} notes={notes} />
				} @else {
					<Panel tab={tab} notes={notes} ticks={ticks} onUpload={(to) => (sent = `prop ${to}`)} onSend={() => (sent = `callback ${tab}`)} />
				}
			</section>
		} @pending {
			<p data-fallback>Loading</p>
		}
	</main>
}
