import { state } from '@markless/core';
import { misses, passes } from './clips.ts';
import Flight from './flight.tsrx';

export default function FlightSounds() @{
	let pass = state(1);
	let fail = state(1);

	<section data-pass={pass} data-fail={fail}>
		<figure class="choices">
			<div role="group" aria-label="Pass a stack">
				<strong>Pass a stack</strong>
				@for (const clip of passes; key clip.id) {
					<button type="button" data-pass={clip.id} aria-pressed={pass === clip.id} onClick={() => pass = clip.id}>
						<span>{clip.id}</span>{clip.name}
					</button>
				}
			</div>
			<div role="group" aria-label="Crash">
				<strong>Crash</strong>
				@for (const clip of misses; key clip.id) {
					<button type="button" data-fail={clip.id} aria-pressed={fail === clip.id} onClick={() => fail = clip.id}>
						<span>{clip.id}</span>{clip.name}
					</button>
				}
			</div>
		</figure>
		<Flight />
		<style>
			.choices {
				display: grid;
				grid-template-columns: 1fr 1fr;
				gap: clamp(.65rem, 3vw, 2rem);
				max-width: 48rem;
				margin: var(--space-s) auto;
				container-type: inline-size;
			}
			[role="group"] {
				display: grid;
				grid-template-columns: 1fr 1fr;
				gap: .53rem;
			}
			strong { grid-column: 1 / -1; font-size: var(--step-1); }
			button {
				display: flex;
				align-items: center;
				gap: .4rem;
				padding: .35rem .5rem;
				min-height: 44px;
				border: 1px solid var(--ink);
				border-radius: .48rem .35rem .52rem .39rem;
				color: var(--ink);
				background: color-mix(in oklch, var(--paper) 90%, white);
				box-shadow: 0 2px var(--ink);
				font: inherit;
				font-size: clamp(.86rem, 2.2cqi, 1rem);
				cursor: pointer;
			}
			span { font-weight: 750; }
			button:hover { background: color-mix(in oklch, var(--paper) 78%, #ffc6a2); }
			button[aria-pressed="true"] { background: #ffc6a2; color: #442517; font-weight: 700; }
			button:active { translate: 0 2px; box-shadow: none; }
			button:focus-visible { outline: 2px dashed var(--ink); outline-offset: 3px; }
			@container (max-width: 36rem) {
				[role="group"] { grid-template-columns: 1fr; }
			}
		</style>
	</section>
}
