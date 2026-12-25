// A two-deck car park and its "free" sign: park or move a car on one deck and only that deck's count is calculated again and re-inked; the other count sits still.
import { computed, state } from '@markless/core';
import { describeBay, flip, freeOf, START, toggled } from './model.ts';
import type { Deck } from './model.ts';
import { art } from './carpark.art.ts';

export default function CarparkAnatomy() @{
	let upper = state(START.upper);
	let lower = state(START.lower);
	let upperBeat = state('rest');
	let lowerBeat = state('rest');
	let upperWas = state(0);
	let lowerWas = state(0);
	let last = state('');
	let said = state('');
	const upperFree = computed(() => freeOf(upper));
	const lowerFree = computed(() => freeOf(lower));
	function press(deck: Deck, bay: number) {
		if (deck === 'upper') {
			upperWas = upperFree;
			const before = upper;
			upper = toggled(upper, bay);
			upperBeat = flip(upperBeat);
			said = describeBay('upper', before, upper);
		} else {
			lowerWas = lowerFree;
			const before = lower;
			lower = toggled(lower, bay);
			lowerBeat = flip(lowerBeat);
			said = describeBay('lower', before, lower);
		}
		last = deck;
	}

	<figure
		class="anatomy carpark"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			upper = START.upper;
			lower = START.lower;
			last = '';
			said = 'Both decks are back as they were.';
		}}
	>
		<svg class="scene" data-last={last} viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A two-deck car park and its free spaces sign">
			<g aria-hidden="true">
				<path class="post" d={art.sign.post} />
				<path class="hatch" d={art.sign.postHatch} />
				<path class="board" d={art.sign.board} />
				<path class="ink" d={art.sign.ink} />
				<text class="head" x={art.sign.head.x} y={art.sign.head.y + 24}>FREE</text>
				<g class="count" data-beat={upperBeat}>
					@if (last === 'upper') {
						<path class="wash" d={art.sign.upper.wash} />
					}
					<text class="free" x={art.sign.upper.x} y={art.sign.upper.y}>{upperFree}</text>
					@if (last === 'upper') {
						<g class="was">
							<text x={art.sign.upper.wasX} y={art.sign.upper.wasY}>{upperWas}</text>
							<path class="ink" d={art.sign.upper.strike} />
						</g>
					}
				</g>
				<g class="count" data-beat={lowerBeat}>
					@if (last === 'lower') {
						<path class="wash" d={art.sign.lower.wash} />
					}
					<text class="free" x={art.sign.lower.x} y={art.sign.lower.y}>{lowerFree}</text>
					@if (last === 'lower') {
						<g class="was">
							<text x={art.sign.lower.wasX} y={art.sign.lower.wasY}>{lowerWas}</text>
							<path class="ink" d={art.sign.lower.strike} />
						</g>
					}
				</g>
			</g>
			<g aria-hidden="true">
				<path class="concrete" d={art.building.slabs} />
				<path class="hatch" d={art.building.hatch} />
				<path class="ink" d={art.building.ink} />
			</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Upstairs bay 1"
					aria-pressed={upper[0] === 'x'}
					onClick={() => press('upper', 0)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('upper', 0);
					}}
				>
					<rect class="hit" x={art.upper[0].hit.x} y={art.upper[0].hit.y} width={art.upper[0].hit.w} height={art.upper[0].hit.h} rx="6" />
					<path class="paint" d={art.upper[0].paint} />
					<g class="car" data-in={upper[0]}>
						<path class="body" d={art.upper[0].car.paper} />
						<path class="glass" d={art.upper[0].car.windows} />
						<path class="hatch" d={art.upper[0].car.hatch} />
						<path class="tyre" d={art.upper[0].car.wheels} />
						<path class="ink" d={art.upper[0].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Upstairs bay 2"
					aria-pressed={upper[1] === 'x'}
					onClick={() => press('upper', 1)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('upper', 1);
					}}
				>
					<rect class="hit" x={art.upper[1].hit.x} y={art.upper[1].hit.y} width={art.upper[1].hit.w} height={art.upper[1].hit.h} rx="6" />
					<path class="paint" d={art.upper[1].paint} />
					<g class="car" data-in={upper[1]}>
						<path class="body" d={art.upper[1].car.paper} />
						<path class="glass" d={art.upper[1].car.windows} />
						<path class="hatch" d={art.upper[1].car.hatch} />
						<path class="tyre" d={art.upper[1].car.wheels} />
						<path class="ink" d={art.upper[1].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Upstairs bay 3"
					aria-pressed={upper[2] === 'x'}
					onClick={() => press('upper', 2)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('upper', 2);
					}}
				>
					<rect class="hit" x={art.upper[2].hit.x} y={art.upper[2].hit.y} width={art.upper[2].hit.w} height={art.upper[2].hit.h} rx="6" />
					<path class="paint" d={art.upper[2].paint} />
					<g class="car" data-in={upper[2]}>
						<path class="body" d={art.upper[2].car.paper} />
						<path class="glass" d={art.upper[2].car.windows} />
						<path class="hatch" d={art.upper[2].car.hatch} />
						<path class="tyre" d={art.upper[2].car.wheels} />
						<path class="ink" d={art.upper[2].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Upstairs bay 4"
					aria-pressed={upper[3] === 'x'}
					onClick={() => press('upper', 3)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('upper', 3);
					}}
				>
					<rect class="hit" x={art.upper[3].hit.x} y={art.upper[3].hit.y} width={art.upper[3].hit.w} height={art.upper[3].hit.h} rx="6" />
					<path class="paint" d={art.upper[3].paint} />
					<g class="car" data-in={upper[3]}>
						<path class="body" d={art.upper[3].car.paper} />
						<path class="glass" d={art.upper[3].car.windows} />
						<path class="hatch" d={art.upper[3].car.hatch} />
						<path class="tyre" d={art.upper[3].car.wheels} />
						<path class="ink" d={art.upper[3].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Downstairs bay 1"
					aria-pressed={lower[0] === 'x'}
					onClick={() => press('lower', 0)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('lower', 0);
					}}
				>
					<rect class="hit" x={art.lower[0].hit.x} y={art.lower[0].hit.y} width={art.lower[0].hit.w} height={art.lower[0].hit.h} rx="6" />
					<path class="paint" d={art.lower[0].paint} />
					<g class="car" data-in={lower[0]}>
						<path class="body" d={art.lower[0].car.paper} />
						<path class="glass" d={art.lower[0].car.windows} />
						<path class="hatch" d={art.lower[0].car.hatch} />
						<path class="tyre" d={art.lower[0].car.wheels} />
						<path class="ink" d={art.lower[0].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Downstairs bay 2"
					aria-pressed={lower[1] === 'x'}
					onClick={() => press('lower', 1)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('lower', 1);
					}}
				>
					<rect class="hit" x={art.lower[1].hit.x} y={art.lower[1].hit.y} width={art.lower[1].hit.w} height={art.lower[1].hit.h} rx="6" />
					<path class="paint" d={art.lower[1].paint} />
					<g class="car" data-in={lower[1]}>
						<path class="body" d={art.lower[1].car.paper} />
						<path class="glass" d={art.lower[1].car.windows} />
						<path class="hatch" d={art.lower[1].car.hatch} />
						<path class="tyre" d={art.lower[1].car.wheels} />
						<path class="ink" d={art.lower[1].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Downstairs bay 3"
					aria-pressed={lower[2] === 'x'}
					onClick={() => press('lower', 2)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('lower', 2);
					}}
				>
					<rect class="hit" x={art.lower[2].hit.x} y={art.lower[2].hit.y} width={art.lower[2].hit.w} height={art.lower[2].hit.h} rx="6" />
					<path class="paint" d={art.lower[2].paint} />
					<g class="car" data-in={lower[2]}>
						<path class="body" d={art.lower[2].car.paper} />
						<path class="glass" d={art.lower[2].car.windows} />
						<path class="hatch" d={art.lower[2].car.hatch} />
						<path class="tyre" d={art.lower[2].car.wheels} />
						<path class="ink" d={art.lower[2].car.ink} />
					</g>
				</g>
				<g
					class="bay"
					tabindex="0"
					role="button"
					aria-label="Downstairs bay 4"
					aria-pressed={lower[3] === 'x'}
					onClick={() => press('lower', 3)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						press('lower', 3);
					}}
				>
					<rect class="hit" x={art.lower[3].hit.x} y={art.lower[3].hit.y} width={art.lower[3].hit.w} height={art.lower[3].hit.h} rx="6" />
					<path class="paint" d={art.lower[3].paint} />
					<g class="car" data-in={lower[3]}>
						<path class="body" d={art.lower[3].car.paper} />
						<path class="glass" d={art.lower[3].car.windows} />
						<path class="hatch" d={art.lower[3].car.hatch} />
						<path class="tyre" d={art.lower[3].car.wheels} />
						<path class="ink" d={art.lower[3].car.ink} />
					</g>
				</g>
			<path class="pencil hint" d={art.hint} />
		</svg>
		<figcaption class="sr">
			An ink drawing of a two-deck car park seen side on, with a sign on a post beside it headed FREE. The sign shows one count level with each deck: 2 free
			upstairs and 1 free downstairs. Press an empty bay to park a car there, or press a parked car to drive it away: only that deck's count on the sign
			is calculated again and re-inked, with the old count crossed out. The other deck's count does not move. Escape puts both decks back as they were.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.carpark {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.45;
			}

			.concrete,
			.post {
				fill: color-mix(in oklch, var(--ink) 12%, var(--paper));

				html.dark & {
					fill: var(--raised);
				}
			}

			.board {
				fill: var(--figure-sheet);
			}

			.head {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 19px;
				font-weight: 800;
				letter-spacing: 0.12em;
				text-anchor: middle;
				fill: var(--ink);
			}

			.free {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 46px;
				font-weight: 800;
				text-anchor: middle;
				fill: var(--ink);
				transform-box: fill-box;
				transform-origin: 50% 60%;
			}

			.was text {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 27px;
				font-weight: 700;
				text-anchor: middle;
				fill: var(--ink);
				opacity: 0.7;
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.8;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			html.dark .count:has(.wash) .free {
				fill: var(--on-accent);
			}

			.count[data-beat='odd'] .free {
				animation: ink-a 420ms ease-out;
			}

			.count[data-beat='even'] .free {
				animation: ink-b 420ms ease-out;
			}

			@keyframes ink-a {
				0% {
					opacity: 0;
					transform: scale(0.7);
				}
			}

			@keyframes ink-b {
				0% {
					opacity: 0;
					transform: scale(0.7);
				}
			}

			.bay {
				cursor: pointer;
				outline: none;
			}

			.hit {
				fill: transparent;
			}

			.bay:focus-visible .hit {
				stroke: var(--ink);
				stroke-dasharray: 4 4;
				stroke-width: 1.5;
			}

			.paint {
				fill: var(--pink);
			}

			.car {
				transition:
					transform 380ms cubic-bezier(0.3, 0.7, 0.3, 1),
					opacity 260ms ease-out;
			}

			.car[data-in='.'] {
				opacity: 0;
				transform: translateX(-36px);
			}

			.body {
				fill: var(--figure-sheet);
			}

			.glass {
				fill: color-mix(in oklch, var(--ink) 16%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.tyre {
				fill: color-mix(in oklch, var(--ink) 70%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.8;
				stroke-linecap: round;
				pointer-events: none;
				transition: opacity 240ms ease-out;
			}

			.scene:not([data-last='']) .hint {
				opacity: 0;
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
					animation: none !important;
					transition: none !important;
				}
			}

			.sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</figure>
}
