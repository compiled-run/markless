// The bakery baked the first cake before the box reached your table; press your oven and the recipe card comes to your kitchen, and every cake after that is baked there while you wait.
import { state } from '@markless/core';
import { describeDone, describeStart, FIRST_CAKE, RESET, STILL_BAKING, type Phase } from './model.ts';
import { art } from './bakery.art.ts';

export default function BakeryAnatomy() @{
	let cake = state(FIRST_CAKE);
	let phase = state<Phase>('rest');
	let moved = state(false);
	let said = state('');

	function bake() {
		if (phase === 'baking') {
			said = STILL_BAKING;
			return;
		}
		said = describeStart(!moved);
		moved = true;
		phase = 'baking';
	}
	function done(event: AnimationEvent) {
		if (event.target !== event.currentTarget || phase !== 'baking') return;
		phase = 'rest';
		cake = cake + 1;
		said = describeDone(cake);
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		phase = 'rest';
		cake = FIRST_CAKE;
		moved = false;
		said = RESET;
	}

	<figure class="anatomy bakery" data-phase={phase} data-card={moved ? 'here' : 'home'} onKeyDown={reset}>
		<div class="scene">
			<svg viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
				<path class="hatch faint" d={art.ground.hatch} />
				<path class="rule" d={art.ground.tiles + art.ground.joints} />
				<path class="ink" d={art.ground.ink} />
				<path class="trip" d={art.ground.trip} />
				<path class="pencil-ink" d={art.ground.tripHead} />
				<path class="paper" d={art.bakery.paper} />
				<path class="glass" d={art.bakery.glass} />
				<path class="paper" d={art.bakery.board} />
				<path class="kraft" d={art.bakery.kraft + art.bakery.iconWash} />
				<path class="hatch" d={art.bakery.dark} />
				<path class="hatch" d={art.bakery.hatch} />
				<path class="ink" d={art.bakery.ink} />
				<path class="ink" d={art.bakery.pin} />
				<path class="paper" d={art.oven.paper} />
				<path class="slab" d={art.oven.slab} />
				<path class="glass" d={art.oven.glass} />
				<path class="glow" d={art.glowWash} onAnimationEnd={done} />
				<g class="baking">
					<path class="paper" d={art.baking.paper} />
					<path class="wash" d={art.baking.wash} />
					<path class="hatch" d={art.baking.hatch} />
					<path class="ink on-wash" d={art.baking.ink} />
					<path class="ink" d={art.baking.cherry} />
				</g>
				<path class="hatch" d={art.oven.hatch} />
				<path class="ink" d={art.oven.ink} />
				<path class="ink heat" d={art.oven.heat} />
				<g class="knob" style={'transform-origin:' + art.oven.knobCentre[0] + 'px ' + art.oven.knobCentre[1] + 'px'}>
					<path class="press" d={art.oven.knob} />
					<path class="ink on-press" d={art.oven.knobInk} />
				</g>
				<path class="ink hand" style={'transform-origin:' + art.oven.dialCentre[0] + 'px ' + art.oven.dialCentre[1] + 'px'} d={art.oven.hand} />
				<path class="pencil-ink hint" d={art.oven.hint} />
				<path class="wood" d={art.table.wood} />
				<path class="kraft" d={art.table.kraft} />
				<path class="hatch" d={art.table.hatch} />
				<path class="ink" d={art.table.ink} />
				<g class="cake">
					<path class="paper" d={art.cake.paper} />
					<path class="wash" d={art.cake.wash} />
					<path class="hatch" d={art.cake.hatch} />
					<path class="ink on-wash" d={art.cake.ink} />
					<path class="ink" d={art.cake.cherry} />
					<path class="ink" d={art.cake.pick} />
					<path class="paper" d={art.cake.flag} />
					<path class="ink" d={art.cake.flagInk} />
					<text class="number" x={art.cake.number[0]} y={art.cake.number[1]} style={'font-size:' + art.cake.size + 'px'}>{cake}</text>
				</g>
				<g class="card" style={'--dx:' + art.card.travel[0] + 'px;--dy:' + art.card.travel[1] + 'px'}>
					<path class="hatch" d={art.card.shadow} />
					<path class="paper" d={art.card.paper} />
					<path class="kraft" d={art.card.iconWash} />
					<path class="ink" d={art.card.ink} />
				</g>
			</svg>
			<button
				class="oven"
				type="button"
				style={'left:' + art.hit.x * 100 + '%;top:' + art.hit.y * 100 + '%;width:' + art.hit.w * 100 + '%;height:' + art.hit.h * 100 + '%'}
				aria-label="Your oven. Press it to bake another cake from the recipe card"
				onClick={bake}
			></button>
		</div>
		<figcaption class="sr">
			An ink drawing of a bakery across the street and your kitchen. In the bakery window, beside its brick oven, a recipe card with a cake on it is pinned up. On your table stands the bakery's open cake box
			with cake 1 inside, already baked. Press your oven: the first time, the recipe card goes from the bakery window to a clip above your oven. Your oven glows and its timer turns while the next cake bakes,
			and after a short wait the cake, made from the same card, is in the box with the next number. Every press after that bakes in your oven again. Escape puts everything back as it started.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.bakery {
				margin: var(--space-m) 0;
			}

			.scene {
				position: relative;
				user-select: none;
				-webkit-user-select: none;
			}

			.scene svg {
				display: block;
				width: 100%;
				height: auto;
			}

			.ink {
				fill: var(--ink);
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.kraft {
				fill: var(--figure-kraft);
			}

			.wood {
				fill: var(--wood);
			}

			.slab {
				fill: var(--raised);
			}

			.glass {
				fill: color-mix(in oklch, var(--ink) 16%, var(--figure-sheet));
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.hatch.faint {
				opacity: 0.3;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				opacity: 0.35;
			}

			.trip {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.6;
				stroke-dasharray: 2 2.4;
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.75;
				mix-blend-mode: multiply;
			}

			.press {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			html.dark .wash {
				fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
				mix-blend-mode: normal;
				opacity: 1;
			}

			html.dark :is(.on-wash, .on-press) {
				fill: var(--on-accent);
			}

			html.dark .cake .hatch,
			html.dark .baking .hatch {
				stroke: var(--on-accent);
			}

			.number {
				fill: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				text-anchor: middle;
				dominant-baseline: middle;
			}

			.glow {
				fill: var(--yellow);
				opacity: 0;
			}

			.baking,
			.heat {
				opacity: 0;
			}

			.bakery[data-phase='baking'] .glow {
				animation: bakery-glow 1500ms linear forwards;
			}

			.bakery[data-phase='baking'] :is(.baking, .heat) {
				opacity: 1;
			}

			.bakery[data-phase='baking'] .knob {
				rotate: 90deg;
			}

			.bakery[data-card='here'] .card {
				translate: var(--dx) var(--dy);
				rotate: -4deg;
			}

			.card {
				transform-box: fill-box;
				transform-origin: center;
			}

			.bakery[data-card='here'] .hint {
				opacity: 0;
			}

			.oven {
				position: absolute;
				margin: 0;
				padding: 0;
				border: 0;
				border-radius: 8px;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.oven:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			@keyframes bakery-glow {
				0% {
					opacity: 0.15;
				}
				30% {
					opacity: 0.55;
				}
				100% {
					opacity: 0.85;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.bakery[data-phase='baking'] .glow {
					animation-timing-function: steps(3, end);
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.card {
					transition: translate 220ms ease-out, rotate 220ms ease-out;
				}

				.knob {
					transition: rotate 160ms ease-out;
				}

				.bakery[data-phase='baking'] .hand {
					animation: bakery-dial 1500ms linear;
				}

				.bakery[data-phase='baking'] .baking {
					transform-box: fill-box;
					transform-origin: 50% 100%;
					animation: bakery-rise 1500ms ease-out both;
				}

				.bakery[data-phase='baking'] .heat {
					animation: bakery-heat 500ms ease-in-out infinite alternate;
				}

				.bakery[data-card='here'][data-phase='rest'] .cake {
					animation: bakery-land 220ms ease-out;
				}
			}

			@keyframes bakery-dial {
				to {
					rotate: 360deg;
				}
			}

			@keyframes bakery-rise {
				from {
					scale: 1 0.35;
				}
			}

			@keyframes bakery-heat {
				to {
					translate: 0 -3px;
				}
			}

			@keyframes bakery-land {
				from {
					translate: -24px -10px;
					opacity: 0;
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
