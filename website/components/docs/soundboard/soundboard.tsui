import { state } from '@markless/core';
import { asset } from '../../../site-base.ts';
import fx from './fx-takes.json' with { type: 'json' };
import { play, playTake } from './player.ts';

const REFERENCE = [1, 2, 3].map((n) => ({ label: 'Press ' + n, at: n }));

/** Events the owner has already picked from, with his verdict; they sit below the ones still open. */
const PICKED: Record<string, string> = {
	bell: 'all takes make sense',
	'claw-grab': 'takes A, C and D make sense',
	coin: 'take A is probably best',
	flipper: 'all good',
	'gem-set': 'all good',
	'hover-tick': 'not sure yet, but worth trying',
	success: 'kinda good',
};

const EVENTS = [...fx.events.filter((event) => !PICKED[event.event]), ...fx.events.filter((event) => PICKED[event.event])];

const spread = (values: readonly number[], unit: string): string => {
	const low = Math.min(...values);
	const high = Math.max(...values);
	return (low === high ? String(low) : low + ' to ' + high) + ' ' + unit;
};

/** Every designed sound event with its four takes; a press plays one of the take's three variations. */
export default function Soundboard() @{
	let last = state('nothing yet');

	<div
		class="board"
		onClick={(press) => {
			const button = (press.target as Element).closest('button');
			if (button?.dataset.reference) {
				play(asset('sounds/uhk-soft.mp3'), [Number(button.dataset.reference), 0.19]);
				last = 'uhk-soft press ' + button.dataset.reference;
			} else if (button?.dataset.files) last = playTake(button.dataset.soundTake!, button.dataset.files.split(' '));
		}}
	>
		<section>
			<h2>{'Level reference: Button Sounds'}</h2>
			<p>{'Three presses of uhk-soft, the default site click, at the volume the site plays it.'}</p>
			<div class="row">
				@for (const press of REFERENCE; key press.at) {
					<button
						type="button"
						class="take"
						data-reference={press.at}
					>
						<strong>{press.label}</strong>
					</button>
				}
			</div>
		</section>
		<p class="last" role="status">{'Last played: ' + last}</p>
		@for (const event of EVENTS; key event.event) {
			<section class={PICKED[event.event] ? 'picked' : 'open'} data-event={event.event}>
				<h2>{PICKED[event.event] ? event.event + ' (picked)' : event.event}</h2>
				<p>{(PICKED[event.event] ? 'Picked: ' + PICKED[event.event] + '. ' : 'New takes to audition. ') + 'Allowed length ' + event.range[0] + ' to ' + event.range[1] + ' ms.'}</p>
				<div class="row">
					@for (const take of event.takes; key take.take) {
						<button
							type="button"
							class="take"
							data-sound-take={event.event + '-' + take.take}
							data-files={take.variations.map((variation) => variation.file).join(' ')}
						>
							<strong>{'Take ' + take.take.toUpperCase()}</strong>
							<span>{take.says}</span>
							<small>
								{spread(
									take.variations.map((variation) => variation.ms),
									'ms',
								) +
									', ' +
									spread(
										take.variations.map((variation) => variation.lufs),
										'LUFS',
									) +
									', peak ' +
									spread(
										take.variations.map((variation) => variation.dbtp),
										'dBTP',
									)}
							</small>
						</button>
					}
				</div>
			</section>
		}
		<style>
			.row {
				display: grid;
				grid-template-columns: repeat(auto-fill, minmax(11.5rem, 1fr));
				gap: 0.75rem;
			}

			.take {
				display: grid;
				align-content: start;
				gap: 0.35rem;
				padding: 0.75rem;
				border: 1.5px solid currentColor;
				border-radius: 0.5rem;
				background: transparent;
				color: inherit;
				font: inherit;
				text-align: start;
				cursor: pointer;
			}

			.picked {
				opacity: 0.5;
			}

			.take:hover {
				background: color-mix(in oklch, var(--ink) var(--hover-wash), transparent);
			}

			.take:focus-visible {
				outline: 2px dashed currentColor;
				outline-offset: 3px;
			}

			span {
				font-size: var(--step--1);
			}

			small {
				opacity: 0.75;
				font-variant-numeric: tabular-nums;
			}

			.last {
				position: sticky;
				top: 0;
				padding: 0.4rem 0;
				background: var(--paper, Canvas);
				font-variant-numeric: tabular-nums;
			}
		</style>
	</div>
}
