// The back of a wish packet with a real stick taped across it: the stick is on the page only while it is whole, so a press on the broken one reaches no stick and nothing goes wrong.
import { element, state } from '@markless/core';
import { RESET, said } from './model.ts';
import { bow, bowMs } from './motion.ts';
import { art } from './wish-packet.art.ts';

export default function WishPacketAnatomy() @{
	const stick = element<SVGGElement | undefined>();
	let whole = state(true);
	let spoken = state('');

	function press() {
		spoken = said(whole);
		stick?.animate(bow(), bowMs())?.finished.then(() => {
			whole = false;
		});
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		whole = true;
		spoken = RESET;
	}

	<figure class="anatomy wish-packet" onKeyDown={reset}>
		<svg class="scene" viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="The back of a wish packet with a willow stick taped across it">
			<g transform="rotate(-0.6 250 148)">
				<g aria-hidden="true">
					<path class="shade" d={art.card.shadow} />
					<path class="red" d={art.card.side} />
					<path class="hatch" d={art.card.sideTone} />
					<path class="card" d={art.card.paper} />
					<path class="fibre" d={art.card.grain} />
					<g class="plate">
						<path class="red" d={art.card.header + art.card.footer + art.banner.ribbon + art.panels.badges + art.panels.hair + art.panels.cuffs + art.panels.burst + art.panels.wishStar + art.panels.rod1 + art.motifs.fills} />
						<path class="red" d={art.motifs.marks + art.eye.shared} />
						<path class="dot small" d={art.panels.corner.small + art.panels.cheeks.small + art.stick.trayDots.small} />
						<path class="dot mid" d={art.panels.corner.mid + art.panels.cheeks.mid + art.stick.trayDots.mid} />
						<path class="dot big" d={art.panels.corner.big + art.panels.cheeks.big + art.stick.trayDots.big} />
						<path class="card" d={art.panels.gloves + art.panels.halves + art.header.marks + art.header.lines + art.panels.numbers.body} />
					</g>
					<path class="ink" d={art.header.word.shadow + art.banner.word.shadow + art.panels.words.shadow} />
					<g class="plate">
						<path class="card" d={art.header.word.body + art.banner.word.body} />
						<path class="red" d={art.panels.words.body} />
					</g>
					<path class="hatch" d={art.banner.tone + art.panels.cuffTone + art.card.seamTone} />
					<path class="ink" d={art.panels.frames + art.panels.badgeInk + art.panels.rod1Ink + art.panels.gloveInk + art.panels.faceInk + art.panels.burstInk + art.panels.halvesInk} />
					<path class="ink" d={art.eye.sharedInk + art.eye.shut + art.banner.ink + art.motifs.ink + art.header.marksInk + art.card.ink} />
					<path class="speck" d={art.wear.specks + art.edgeWear.specks} />
					<path class="card" d={art.wear.scuffs + art.edgeWear.scuffs + art.card.crease} />
				</g>
				@if (whole) {
					<g el={stick} class="stick" aria-hidden="true">
						<path class="hatch" d={art.stick.shadow} />
						<path class="bark" d={art.stick.fill} />
						<path class="hatch" d={art.stick.tone} />
						<path class="pale" d={art.stick.cut} />
						<path class="ink" d={art.stick.grain + art.stick.knots + art.stick.flecks + art.stick.cutInk + art.stick.bud + art.stick.ink} />
					</g>
				} @else {
					<g class="wished" aria-hidden="true">
						<g class="halves">
							<path class="bark" d={art.halves.fill} />
							<path class="hatch" d={art.halves.tone} />
							<path class="pale" d={art.halves.ends + art.halves.cut} />
							<path class="ink" d={art.halves.grain + art.halves.knots + art.halves.flecks + art.halves.endInk + art.halves.ink} />
						</g>
						<path class="ink burst" d={art.halves.burst} />
						<g class="eye">
							<path class="card" d={art.eye.white} />
							<path class="red" d={art.eye.iris} />
							<path class="ink" d={art.eye.pupil} />
							<path class="card" d={art.eye.glint} />
							<path class="ink" d={art.eye.open} />
						</g>
						<g class="star" style={'transform-origin: ' + art.star.origin}>
							<path class="red" d={art.star.fill} />
							<path class="dot small" d={art.star.dots.small} />
							<path class="dot mid" d={art.star.dots.mid} />
							<path class="dot big" d={art.star.dots.big} />
							<path class="ink" d={art.star.shadow + art.star.ink} />
						</g>
						<path class="ink thud" d={art.star.thud} />
					</g>
				}
				<g aria-hidden="true">
					<path class="tape" d={art.tape.fill} />
					<path class="hatch" d={art.tape.tone} />
					<path class="ink" d={art.tape.ink} />
					<path class="card" d={art.tape.glint} />
				</g>
			</g>
		</svg>
		<button class="snap" type="button" style={art.stickSpot} aria-label="Snap the stick" onClick={press} />
		<figcaption class="sr">
			An ink drawing of the back of a red and cream novelty wish packet lying flat. Three printed panels show how to use it: hold it, wish, and snap. A banner says You only get one, and a printed
			eye beside it is shut. A real willow stick is taped across the lower third. Press the stick, or focus it and press Enter, to snap it where it lies: the printed eye opens and a printed star drops
			onto the card, and the two halves stay under the tape. Press it again and nothing happens. Escape puts a fresh stick back.
		</figcaption>
		<p class="sr" aria-live="polite">{spoken}</p>
		<style>
			.wish-packet {
				--packet-red: color-mix(in oklch, var(--figure-error) 86%, var(--yellow));
				--line: var(--ink);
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
				fill: var(--line);
			}

			.card {
				fill: var(--cream);
			}

			.red {
				fill: var(--packet-red);
			}

			.plate {
				transform: translate(1.3px, -0.9px);
			}

			.dot,
			.speck {
				fill: none;
				stroke: var(--packet-red);
				stroke-linecap: round;
			}

			.small {
				stroke-width: 0.7;
			}

			.mid {
				stroke-width: 1.15;
			}

			.big {
				stroke-width: 1.6;
			}

			.speck {
				stroke: var(--cream);
				stroke-width: 0.9;
			}

			.fibre {
				fill: none;
				stroke: var(--line);
				stroke-width: 0.25;
				stroke-linecap: round;
				opacity: 0.22;
			}

			.hatch,
			.shade {
				fill: none;
				stroke: var(--line);
				stroke-width: 0.32;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.shade {
				stroke: var(--figure-hatch);
				opacity: 0.8;
			}

			.bark {
				fill: color-mix(in oklch, var(--on-accent) 46%, color-mix(in oklch, var(--yellow) 62%, var(--pink)));
			}

			.pale {
				fill: color-mix(in oklch, var(--yellow) 40%, var(--cream));
			}

			.tape {
				fill: color-mix(in oklch, var(--yellow) 35%, var(--cream));
				opacity: 0.6;
			}

			.press {
				fill: var(--pink);
				opacity: 0.5;
				mix-blend-mode: multiply;
			}

			.stick {
				transform-box: fill-box;
				transform-origin: center;
			}

			.burst,
			.thud {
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

			html.dark .wish-packet {
				--packet-red: color-mix(in oklch, var(--figure-error) 72%, var(--on-accent));
				--line: var(--on-accent);
			}

			html.dark .press {
				mix-blend-mode: normal;
				fill: color-mix(in srgb, var(--pink) 45%, var(--cream));
				opacity: 1;
			}

			@media (prefers-reduced-motion: no-preference) {
				.halves {
					animation: wish-packet-drop 160ms ease-out;
				}

				.burst {
					transform-box: fill-box;
					transform-origin: center;
					animation: wish-packet-burst 300ms ease-out;
				}

				.eye {
					transform-box: fill-box;
					transform-origin: center;
					animation: wish-packet-eye 200ms 80ms ease-out backwards;
				}

				.star {
					animation: wish-packet-star 300ms 120ms cubic-bezier(0.5, 0, 0.9, 0.6) backwards;
				}

				.thud {
					animation: wish-packet-thud 260ms 420ms ease-out;
				}
			}

			@keyframes wish-packet-drop {
				from {
					transform: translateY(-2px);
				}
			}

			@keyframes wish-packet-burst {
				from {
					opacity: 1;
					transform: scale(0.6);
				}

				50% {
					opacity: 1;
				}
			}

			@keyframes wish-packet-eye {
				from {
					transform: scaleY(0.08);
				}
			}

			@keyframes wish-packet-star {
				from {
					transform: translateY(-190px) rotate(-50deg);
				}

				85% {
					transform: translateY(0) scale(1.1, 0.8);
				}
			}

			@keyframes wish-packet-thud {
				from {
					opacity: 1;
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
