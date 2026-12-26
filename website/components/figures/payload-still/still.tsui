// The page's calendar on a wall with its value crate tied on. Take the Next day sticker off and nothing on the page can change, so the crate drops away.
import { state } from '@markless/core';
import { THINGS } from '../../docs/sound.ts';

export default function PayloadStill() @{
	let stuck = state(true);

	<figure class="payload-still" data-stuck={stuck ? 'yes' : 'no'}>
		<div class="wall">
			<p class="month" aria-hidden="true">March</p>
			<p class="booked" aria-hidden="true">Booked: March 13</p>
			<button
				type="button"
				class="sticker"
				data-sound={THINGS.paperTap}
				aria-pressed={stuck ? 'false' : 'true'}
				aria-label="Take the Next day button off the calendar"
				onClick={() => {
					stuck = !stuck;
				}}
			>
				Next day
			</button>
			<div class="crate" aria-hidden="true">
				<span class="name">day</span>
				<b class="value">13</b>
			</div>
		</div>
		<figcaption class="readout" aria-live="polite">
			{stuck ? 'The button can change day, so day: 13 comes with the page.' : 'Nothing on this page can change, so no payload comes with it.'}
		</figcaption>

		<style>
			.payload-still {
				margin: var(--space-m) auto;
				max-width: 36rem;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
			}

			.payload-still .wall {
				--u: calc(100cqw / 240);
				position: relative;
				aspect-ratio: 240 / 160;
				overflow: hidden;
				border-radius: calc(4 * var(--u));
				background: url(/examples/ink/payload-still-wall.light.svg) 0 0 / 100% 100% no-repeat;
				color: #2d2a24;
				font-family: 'Shantell Sans', system-ui, sans-serif;
			}

			.payload-still :is(.month, .booked) {
				position: absolute;
				left: calc(44 * var(--u));
				width: calc(112 * var(--u));
				margin: 0;
				text-align: center;
			}

			.payload-still .month {
				top: calc(22 * var(--u));
				font-size: calc(11 * var(--u));
				font-weight: 800;
				line-height: calc(16 * var(--u));
			}

			.payload-still .booked {
				top: calc(48 * var(--u));
				font-size: calc(9 * var(--u));
				line-height: calc(14 * var(--u));
			}

			.payload-still .sticker {
				position: absolute;
				left: calc(60 * var(--u));
				top: calc(112 * var(--u));
				width: calc(80 * var(--u));
				height: calc(24 * var(--u));
				margin: 0;
				padding: 0 calc(4 * var(--u)) 0 0;
				border: 0;
				border-radius: 0;
				box-shadow: none;
				background: url(/examples/ink/payload-still-sticker.light.svg) 0 0 / 100% 100% no-repeat;
				color: #2d2a24;
				font: inherit;
				font-size: calc(9 * var(--u));
				font-weight: 700;
				cursor: pointer;
				transform-origin: 8% 50%;
				-webkit-tap-highlight-color: transparent;
			}

			.payload-still .sticker:focus-visible {
				outline: calc(1.2 * var(--u)) solid #2d2a24;
				outline-offset: calc(1.5 * var(--u));
			}

			.payload-still[data-stuck='no'] .sticker {
				rotate: 16deg;
			}

			.payload-still .crate {
				position: absolute;
				left: calc(154 * var(--u));
				top: calc(56 * var(--u));
				width: calc(72 * var(--u));
				height: calc(76 * var(--u));
				background: url(/examples/ink/payload-still-crate.light.svg) 0 0 / 100% 100% no-repeat;
				transform-origin: 3% 5%;
			}

			.payload-still .crate :is(.name, .value) {
				position: absolute;
				left: calc(22 * var(--u));
				width: calc(32 * var(--u));
				text-align: center;
			}

			.payload-still .name {
				top: calc(37 * var(--u));
				font-size: calc(7 * var(--u));
				line-height: calc(10 * var(--u));
			}

			.payload-still .value {
				top: calc(46 * var(--u));
				font-size: calc(14 * var(--u));
				line-height: calc(18 * var(--u));
			}

			.payload-still[data-stuck='no'] .crate {
				translate: 0 calc(40 * var(--u));
				rotate: 10deg;
				opacity: 0;
			}

			.payload-still .readout {
				min-height: 2.6em;
				margin: 0.6rem 0 0;
				color: var(--ink);
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: 0.95rem;
				text-align: center;
			}

			@media (prefers-reduced-motion: no-preference) {
				.payload-still .sticker {
					transition: rotate 0.3s ease-out;
				}

				.payload-still .sticker:is(:hover, :focus-visible) {
					translate: 0 calc(-1 * var(--u));
					transition:
						rotate 0.3s ease-out,
						translate 0.15s ease-out;
				}

				.payload-still .crate {
					transition:
						translate 0.3s 0.3s ease-out,
						rotate 0.3s 0.3s ease-out,
						opacity 0.2s 0.3s;
				}

				.payload-still[data-stuck='no'] .crate {
					transition:
						translate 0.5s 0.3s ease-in,
						rotate 0.5s 0.3s ease-in,
						opacity 0.2s 0.6s;
				}
			}
		</style>
	</figure>
}
