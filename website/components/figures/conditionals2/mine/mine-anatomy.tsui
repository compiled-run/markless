// A mine-cart track with two sets of points: the cart takes the first branch whose lever is thrown, and only the track it runs on is laid in ink; the rest stays a pencil plan.
import { computed, state } from '@markless/core';
import { describeRoute, routeOf } from './model.ts';
import { art } from './mine.art.ts';

export default function MineAnatomy() @{
	let first = state(false);
	let second = state(false);
	let touched = state('rest');
	let said = state('');
	const route = computed(() => routeOf(first, second));
	function pull(lever: number) {
		const before = routeOf(first, second);
		if (lever === 0) first = !first;
		else second = !second;
		const after = routeOf(first, second);
		touched = 'yes';
		said = describeRoute(after, after !== before);
	}

	<figure class="anatomy mine">
		<svg class="scene" data-touched={touched} viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A mine-cart track seen from above, with two sets of points and a lever at each">
			<g aria-hidden="true">
				<path class="pencil" d={art.track.pencil} />
				<path class="pencil-fill" d={art.piles.gold.pencil + art.piles.gems.pencil + art.piles.rocks.pencil} />
				<text class="label plan" x={art.piles.gold.label[0]} y={art.piles.gold.label[1]}>gold</text>
				<text class="label plan" x={art.piles.gems.label[0]} y={art.piles.gems.label[1]}>gems</text>
				<text class="label plan" x={art.piles.rocks.label[0]} y={art.piles.rocks.label[1]}>rocks</text>
			</g>
			@if (route === 'gold') {
				<g class="laid" aria-hidden="true">
					<path class="sleepers" d={art.track.ink.start!.sleepers + art.track.ink.toGold!.sleepers} />
					<path class="ink" d={art.track.ink.start!.rails + art.track.ink.toGold!.rails} />
					<path class="ore" d={art.piles.gold.paper} />
					<path class="wash" d={art.piles.gold.wash} />
					<path class="ink" d={art.piles.gold.ink} />
					<text class="label" x={art.piles.gold.label[0]} y={art.piles.gold.label[1]}>gold</text>
					<g class="cart" style={'offset-path: path("' + art.rides.gold + '")'}>
						<path class="tub" d={art.cart.paper} />
						<path class="hatch" d={art.cart.hatch} />
						<path class="ink" d={art.cart.ink} />
					</g>
				</g>
			} @else if (route === 'gems') {
				<g class="laid" aria-hidden="true">
					<path class="sleepers" d={art.track.ink.start!.sleepers + art.track.ink.middle!.sleepers + art.track.ink.toGems!.sleepers} />
					<path class="ink" d={art.track.ink.start!.rails + art.track.ink.middle!.rails + art.track.ink.toGems!.rails} />
					<path class="ore" d={art.piles.gems.paper} />
					<path class="wash" d={art.piles.gems.wash} />
					<path class="ink" d={art.piles.gems.ink} />
					<text class="label" x={art.piles.gems.label[0]} y={art.piles.gems.label[1]}>gems</text>
					<g class="cart" style={'offset-path: path("' + art.rides.gems + '")'}>
						<path class="tub" d={art.cart.paper} />
						<path class="hatch" d={art.cart.hatch} />
						<path class="ink" d={art.cart.ink} />
					</g>
				</g>
			} @else {
				<g class="laid" aria-hidden="true">
					<path class="sleepers" d={art.track.ink.start!.sleepers + art.track.ink.middle!.sleepers + art.track.ink.end!.sleepers} />
					<path class="ink" d={art.track.ink.start!.rails + art.track.ink.middle!.rails + art.track.ink.end!.rails + art.track.stop} />
					<path class="ore" d={art.piles.rocks.paper} />
					<path class="wash" d={art.piles.rocks.wash} />
					<path class="ink" d={art.piles.rocks.ink} />
					<text class="label" x={art.piles.rocks.label[0]} y={art.piles.rocks.label[1]}>rocks</text>
					<g class="cart" style={'offset-path: path("' + art.rides.rocks + '")'}>
						<path class="tub" d={art.cart.paper} />
						<path class="hatch" d={art.cart.hatch} />
						<path class="ink" d={art.cart.ink} />
					</g>
				</g>
			}
			@for (const lever of art.levers; key lever.key) {
				<g
					class="lever"
					tabindex="0"
					role="switch"
					aria-checked={(lever.index === 0 ? first : second) ? 'true' : 'false'}
					aria-label={lever.index === 0 ? 'Lever one, at the first points' : 'Lever two, at the second points'}
					onClick={() => pull(lever.index)}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						pull(lever.index);
					}}
				>
					<path class="hit" d={lever.hit} />
					<path class="pencil-ink hint" d={lever.hint} />
					<path class="frame" d={lever.base} />
					<path class="ink" d={lever.baseInk} />
					<path class="ink" d={(lever.index === 0 ? first : second) ? lever.thrown.rod + lever.thrown.blade : lever.normal.rod + lever.normal.blade} />
					<g class="knob" style={'transform: translate(' + ((lever.index === 0 ? first : second) ? lever.thrown.at : lever.normal.at).join('px, ') + 'px)'}>
						<path class="knob-paper" d={lever.knob.paper} />
						<path class="knob-wash" d={lever.knob.wash} />
						<path class="ink on-knob" d={lever.knob.ink} />
					</g>
				</g>
			}
		</svg>
		<figcaption class="sr">
			An ink drawing, seen from above, of a mine-cart track. The main line runs left to right to a pile of rocks. It has two sets of points, each with a pink lever: the first can send the cart
			down a branch to a pile of gold, the second down a branch to a pile of gems. Only the track the cart runs on is inked; every other stretch is a faint pencil plan. Press a lever, or focus it
			and press Enter: the cart takes the first branch whose lever is thrown. With lever one thrown, lever two changes nothing.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.mine {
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

			.pencil,
			.sleepers {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.45;
				stroke-linecap: round;
			}

			.sleepers {
				stroke: var(--ink);
				stroke-width: 1.4;
				opacity: 0.8;
			}

			.pencil-fill {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.5;
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.scene:not([data-touched='rest']) .hint {
				opacity: 0;
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.4;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.label {
				font: 700 12px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				fill: var(--ink);
			}

			.label.plan {
				fill: var(--pencil);
				font-weight: 400;
			}

			.ore {
				fill: var(--figure-sheet);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.75;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			html.dark .laid .wash ~ .ink {
				fill: var(--on-accent);
			}

			.tub {
				fill: var(--figure-kraft);
			}

			.frame {
				fill: var(--figure-sheet);
			}

			.knob-paper {
				fill: var(--figure-sheet);
			}

			.knob-wash {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			html.dark .on-knob {
				fill: var(--on-accent);
			}

			.hit {
				fill: transparent;
			}

			.lever {
				cursor: pointer;
				outline: none;
			}

			.lever:focus-visible .frame {
				stroke: var(--ink);
				stroke-dasharray: 2 2;
				stroke-width: 0.6;
			}

			.knob {
				transition: transform 180ms cubic-bezier(0.3, 1.4, 0.5, 1);
			}

			.cart {
				offset-distance: 100%;
				offset-rotate: auto;
			}

			.scene:not([data-touched='rest']) .cart {
				animation: ride 900ms cubic-bezier(0.45, 0, 0.3, 1) both;
			}

			.scene:not([data-touched='rest']) .laid > :not(.cart) {
				animation: lay 420ms ease-out both;
			}

			@keyframes ride {
				from {
					offset-distance: 0%;
				}
			}

			@keyframes lay {
				from {
					opacity: 0;
				}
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
