// A midnight desk: the stick between finger and thumb is on the page only while it is whole, so reaching for it again reaches no stick and nothing goes wrong.
import { element, state } from '@markless/core';
import { RESET, said } from './model.ts';
import { bend, bendMs } from './motion.ts';
import { art } from './wish-desk.art.ts';

export default function WishDeskAnatomy() @{
	const stick = element<SVGGElement | undefined>();
	let whole = state(true);
	let spoken = state('');

	function press() {
		spoken = said(whole);
		stick?.animate(bend(), bendMs())?.finished.then(() => {
			whole = false;
		});
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		whole = true;
		spoken = RESET;
	}

	<figure class="anatomy wish-desk" data-wished={whole ? 'no' : 'yes'} onKeyDown={reset}>
		<svg class="scene" viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A desk at night under a lamp, with a wish packet, a hand holding a willow stick, and a phone">
			<g aria-hidden="true">
				<path class="pool" d={art.room.pool} />
				<path class="pool" d={art.room.poolCore} />
				<path class="night" d={art.room.dark} />
				<path class="dusk" d={art.room.dusk + art.room.beam} />
				<path class="hatch" d={art.room.grain} />
				<path class="ink" d={art.room.ink} />
				<path class="metal" d={art.lamp.metal + art.lamp.baseSide} />
				<path class="lit" d={art.lamp.mouth} />
				<path class="glow" d={art.lamp.glow} />
				<path class="card" d={art.lamp.bulb} />
				<path class="hatch" d={art.lamp.tone} />
				<path class="ink" d={art.lamp.ink} />
				<g class="phone" style={'transform-origin: ' + art.phone.origin}>
					<path class="night" d={art.phone.shadow} />
					<path class="metal" d={art.phone.edge + art.phone.body} />
					<path class="hatch" d={art.phone.edgeTone} />
					<path class="glass" d={art.phone.glass} />
					<path class="night" d={art.phone.dark} />
					<path class="sheen" d={art.phone.glint} />
					<path class="ink" d={art.phone.ink} />
				</g>
				<path class="hatch on" d={art.packet.shadow} />
				<path class="red" d={art.packet.near} />
				<path class="hatch on" d={art.packet.nearTone} />
				<path class="card" d={art.packet.card} />
				<g class="plate">
					<path class="red" d={art.packet.red} />
					<path class="dot" d={art.packet.dots.small + art.packet.dots.mid} />
					<path class="card" d={art.packet.stars} />
				</g>
				<path class="ink on" d={art.packet.word.shadow} />
				<g class="plate">
					<path class="red" d={art.packet.word.body} />
				</g>
				<path class="hatch on" d={art.packet.inside + art.packet.flapTone} />
				<path class="fibre" d={art.packet.wear} />
				<path class="ink on" d={art.packet.ink} />
			</g>
			@if (whole) {
				<g el={stick} class="stick" aria-hidden="true" style={'transform-origin: ' + art.stick.pivot}>
					<path class="bark" d={art.stick.fill} />
					<path class="hatch on" d={art.stick.tone} />
					<path class="pale" d={art.stick.tip} />
					<path class="ink on" d={art.stick.grain + art.stick.knots + art.stick.flecks + art.stick.bud + art.stick.tipInk + art.stick.ink} />
				</g>
			} @else {
				<g class="wished" aria-hidden="true">
					<g class="halves" style={'transform-origin: ' + art.halves.origin}>
						<path class="hatch on" d={art.halves.shadow} />
						<path class="bark" d={art.halves.fill} />
						<path class="hatch on" d={art.halves.tone} />
						<path class="pale" d={art.halves.ends} />
						<path class="ink on" d={art.halves.grain + art.halves.ink} />
					</g>
					<path class="ink on burst" d={art.burst} />
					<g class="message" style={'transform-origin: ' + art.phone.origin}>
						<path class="pool" d={art.phone.light} />
						<path class="screen" d={art.phone.glass} />
						<path class="card" d={art.phone.bubble} />
						<path class="ink on" d={art.phone.bubbleInk + art.phone.word.body + art.phone.lines} />
						<path class="red" d={art.phone.love} />
						<path class="ink on" d={art.phone.loveInk} />
						<path class="ink" d={art.phone.rays + art.phone.ink} />
					</g>
				</g>
			}
			<g aria-hidden="true">
				<path class="skin" d={art.hand.fingers} />
				<path class="hatch on" d={art.hand.fingerTone} />
				<path class="ink on" d={art.hand.fingerInk} />
				<path class="skin" d={art.hand.thumb} />
				<path class="hatch on" d={art.hand.thumbTone} />
				<path class="ink on" d={art.hand.thumbInk} />
				<path class="skin" d={art.hand.skin} />
				<path class="hatch on" d={art.hand.tone} />
				<path class="ink on" d={art.hand.ink} />
				<path class="sleeve" d={art.hand.sleeve} />
				<path class="hatch on" d={art.hand.sleeveTone} />
				<path class="ink on" d={art.hand.sleeveInk} />
			</g>
		</svg>
		<button class="snap" type="button" style={art.stickSpot} aria-label="Snap the stick" onClick={press} />
		<figcaption class="sr">
			An ink drawing of a bedroom desk at midnight. A jointed lamp throws a pool of light on the desk, and everything else is dark cross-hatching. In the light lies a torn-open wish packet,
			and a hand holds a little willow stick upright between finger and thumb. A phone lies face up in the dark, its screen black. Press the stick, or focus it and press Enter, to snap it: it
			drops to the desk in two pieces, and the phone lights up and buzzes with a message that says yes. Reach for it again and nothing happens. Escape puts a fresh stick in the hand.
		</figcaption>
		<p class="sr" aria-live="polite">{spoken}</p>
		<style>
			.wish-desk {
				--packet-red: color-mix(in oklch, var(--figure-error) 86%, var(--yellow));
				--on-line: var(--ink);
				position: relative;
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

			.on {
				fill: var(--on-line);
			}

			.card {
				fill: var(--cream);
			}

			.red {
				fill: var(--packet-red);
			}

			.plate {
				transform: translate(1px, -0.7px);
			}

			.dot {
				fill: none;
				stroke: var(--packet-red);
				stroke-width: 0.9;
				stroke-linecap: round;
			}

			.night,
			.dusk,
			.hatch {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.42;
				stroke-linecap: round;
				opacity: 0.85;
			}

			.dusk {
				opacity: 0.5;
			}

			.hatch {
				stroke: var(--ink);
				stroke-width: 0.32;
				opacity: 0.6;
			}

			.hatch.on {
				stroke: var(--on-line);
			}

			.fibre {
				fill: none;
				stroke: var(--on-line);
				stroke-width: 0.25;
				opacity: 0.3;
			}

			.pool,
			.glow {
				fill: var(--yellow);
				opacity: 0.6;
				mix-blend-mode: multiply;
			}

			.lit,
			.screen {
				fill: color-mix(in oklch, var(--yellow) 55%, var(--cream));
			}

			.metal {
				fill: var(--figure-sheet);
			}

			.glass {
				fill: var(--raised);
			}

			.sheen {
				fill: var(--figure-sheet);
				opacity: 0.6;
			}

			.bark {
				fill: color-mix(in oklch, var(--on-accent) 46%, color-mix(in oklch, var(--yellow) 62%, var(--pink)));
			}

			.pale {
				fill: color-mix(in oklch, var(--yellow) 40%, var(--cream));
			}

			.skin {
				fill: color-mix(in oklch, var(--on-accent) 12%, color-mix(in oklch, var(--pink) 55%, var(--yellow)));
			}

			.sleeve {
				fill: color-mix(in oklch, var(--on-accent) 14%, var(--cream));
			}

			.burst {
				opacity: 0;
			}

			.snap {
				position: absolute;
				padding: 0;
				border: 0;
				border-radius: 12px;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.snap:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			html.dark .wish-desk {
				--packet-red: color-mix(in oklch, var(--figure-error) 72%, var(--on-accent));
				--on-line: var(--on-accent);
			}

			html.dark .pool,
			html.dark .glow {
				fill: color-mix(in oklch, var(--yellow) 45%, var(--cream));
				mix-blend-mode: normal;
				opacity: 0.9;
			}

			html.dark .night {
				stroke: var(--ink);
				opacity: 0.2;
			}

			html.dark .dusk {
				stroke: var(--ink);
				opacity: 0.1;
			}

			html.dark .metal,
			html.dark .sheen {
				fill: var(--raised);
			}

			html.dark .glass {
				fill: var(--slab);
			}

			@media (prefers-reduced-motion: no-preference) {
				.halves {
					animation: wish-desk-drop 200ms ease-in;
				}

				.burst {
					transform-box: fill-box;
					transform-origin: center;
					animation: wish-desk-burst 280ms ease-out;
				}

				.message {
					animation:
						wish-desk-wait 260ms steps(1, end),
						wish-desk-buzz 620ms 260ms linear;
				}

				.wish-desk[data-wished='yes'] .phone {
					animation: wish-desk-buzz 620ms 260ms linear;
				}
			}

			@keyframes wish-desk-drop {
				from {
					transform: translate(54px, -112px) rotate(-90deg);
				}
			}

			@keyframes wish-desk-burst {
				from {
					opacity: 1;
					transform: scale(0.6);
				}

				50% {
					opacity: 1;
				}
			}

			@keyframes wish-desk-wait {
				from {
					visibility: hidden;
				}
			}

			@keyframes wish-desk-buzz {
				0%,
				37%,
				63%,
				100% {
					translate: 0;
				}

				6%,
				18%,
				30%,
				69%,
				81%,
				93% {
					translate: -1.2px 0.4px;
				}

				12%,
				24%,
				75%,
				87% {
					translate: 1.2px -0.4px;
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
