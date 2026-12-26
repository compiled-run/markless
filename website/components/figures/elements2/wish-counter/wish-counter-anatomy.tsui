// A wish packet on a shop counter: press the stick through its window and it snaps once; after that the stick is gone and a press does nothing.
import { element, state } from '@markless/core';
import { RESET, said } from './model.ts';
import { flex, flexMs } from './motion.ts';
import { art } from './wish-counter.art.ts';

export default function WishCounterAnatomy() @{
	const stick = element<SVGGElement | undefined>();
	let whole = state(true);
	let spoken = state('');

	function press() {
		spoken = said(stick !== undefined);
		stick?.animate(flex(), flexMs())?.finished.then(() => {
			whole = false;
		});
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		whole = true;
		spoken = RESET;
	}

	<figure class="anatomy wish-counter" data-wished={whole ? 'no' : 'yes'} onKeyDown={reset}>
		<svg class="scene" viewBox={art.left + ' 0 ' + art.width + ' ' + art.height} role="group" aria-label="A wish packet standing in a cardboard display on a shop counter, beside an empty slot, with the shop cat nearby">
			<g aria-hidden="true">
				<path class="grain" d={art.shop.boards} />
				<path class="hatch faint" d={art.shop.wallTone} />
				<path class="counter" d={art.shop.top} />
				<path class="grain" d={art.shop.topGrain} />
				<path class="counter front" d={art.shop.front} />
				<path class="grain" d={art.shop.frontGrain} />
				<path class="hatch" d={art.shop.frontTone} />
				<path class="ink" d={art.shop.ink} />
				<path class="shade" d={art.shop.shadow} />
			</g>
			<g class="asleep" aria-hidden="true">
				<path class="shade" d={art.cat.sleepShadow} />
				<path class="fur" d={art.cat.sleepFill} />
				<path class="hatch" d={art.cat.sleepTone} />
				<path class="ink" d={art.cat.sleepInk + art.cat.zs} />
			</g>
			<g aria-hidden="true">
				<path class="ink hairs" d={art.cat.hairs} />
				<path class="red" d={art.card.red} />
				<path class="cream" d={art.card.cream} />
				<path class="red" d={art.card.dots} />
				<path class="cream" d={art.card.wear} />
				<path class="print-shadow" d={art.card.letters} transform={'translate(' + art.card.shadowAt[0] + ' ' + art.card.shadowAt[1] + ')'} />
				<path class="cream" d={art.card.letters} />
				<path class="cream" d={art.card.faces} />
				<path class="red" d={art.card.cheeks} />
				<path class="ink on" d={art.card.faceInk} />
				<path class="cream" d={art.card.marks} />
				<path class="red" d={art.card.iris} />
				<path class="ink on" d={art.card.markInk} />
				<path class="inside" d={art.card.torn} />
				<path class="ink on" d={art.card.tornInk} />
				<path class="tape" d={art.card.tape} />
				<path class="hatch on" d={art.card.tapeInk} />
				<path class="ink on" d={art.card.ink} />
				<path class="inside" d={art.tray.inside} />
				<path class="hatch on" d={art.tray.insideTone} />
				<path class="ink on" d={art.tray.insideInk} />
				<path class="shade" d={art.packet.shadow} />
				<path class="cream dim" d={art.packet.side} />
				<path class="hatch on" d={art.packet.sideTone} />
				<path class="cream" d={art.packet.flap + art.packet.ground} />
				<path class="red" d={art.packet.red} />
				<path class="red" d={art.packet.dots} />
				<path class="cream" d={art.packet.wear} />
				<path class="hatch on" d={art.packet.scuff} />
				<path class="print-shadow" d={art.packet.letters} transform={'translate(' + art.packet.shadowAt[0] + ' ' + art.packet.shadowAt[1] + ')'} />
				<path class="red" d={art.packet.letters} />
				<path class="cream" d={art.packet.faces} />
				<path class="red" d={art.packet.cheeks + art.packet.marks} />
				<path class="ink on" d={art.packet.faceInk + art.packet.markInk} />
				<path class="inside" d={art.packet.inside} />
				<path class="hatch on" d={art.packet.insideTone} />
			</g>
			@if (whole) {
				<g el={stick} class="stick" aria-hidden="true">
					<path class="bark" d={art.stick.fill} />
					<path class="hatch on" d={art.stick.tone} />
					<path class="sheen" d={art.stick.sheen} />
					<path class="pale" d={art.stick.pale} />
					<path class="ink on" d={art.stick.ink} />
				</g>
			} @else {
				<g class="halves" aria-hidden="true">
					<path class="bark" d={art.halves.fill + art.halves.crumbs} />
					<path class="pale" d={art.halves.inner} />
					<path class="hatch on" d={art.halves.tone} />
					<path class="sheen" d={art.halves.sheen} />
					<path class="pale" d={art.halves.pale} />
					<path class="ink on" d={art.halves.ink} />
				</g>
			}
			<g aria-hidden="true">
				<path class="cream" d={art.packet.cello} />
				<path class="ink on" d={art.packet.ink} />
				<path class="red" d={art.tray.red} />
				<path class="cream" d={art.tray.wear + art.tray.print} />
				<path class="ink on" d={art.tray.flute} />
				<path class="sticker" d={art.tray.sticker} />
				<path class="inside" d={art.tray.peel} />
				<path class="biro" d={art.tray.price} />
				<path class="ink on" d={art.tray.ink} />
			</g>
			<g class="wedged" aria-hidden="true">
				<g class="pop" style={'transform-origin: ' + art.cat.pivot[0] + 'px ' + art.cat.pivot[1] + 'px'}>
					<path class="fur" d={art.cat.upFill} />
					<path class="wash" d={art.cat.upWash} />
					<path class="hatch on" d={art.cat.upTone} />
					<path class="eye-white" d={art.cat.eyes} />
					<path class="pupil" d={art.cat.pupils} />
					<path class="ink on" d={art.cat.upInk} />
				</g>
			</g>
		</svg>
		<button class="press" type="button" style={art.press} aria-label="Press the stick through the window" onClick={press} />
		<figcaption class="sr">
			An ink drawing of a shop counter, seen straight on. A worn red cardboard display says One wish on its header card and Amaze your friends on its front, with a biro price sticker
			that says 25 cents. One cream and red wish packet stands in it, a willow stick behind its cellophane window, and the slot beside it is empty. The shop cat sleeps on the counter. Press
			the stick, or focus it and press Enter, to snap it: your wish comes true and the cat is suddenly wedged in the empty slot, staring at you, while the window shows two halves. Press again
			and nothing happens. Escape puts a fresh packet back.
		</figcaption>
		<p class="sr" aria-live="polite">{spoken}</p>
		<style>
			.wish-counter {
				--packet-red: color-mix(in oklch, var(--figure-error) 94%, var(--pink));
				--bark: color-mix(in oklch, var(--on-accent) 34%, color-mix(in oklch, var(--pink) 26%, color-mix(in oklch, var(--yellow) 55%, var(--cream))));
				position: relative;
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: hidden;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink,
			.on {
				fill: var(--ink);
			}

			.counter {
				fill: var(--figure-kraft);
			}

			.front {
				fill: color-mix(in oklch, var(--figure-kraft) 82%, var(--ink));
			}

			.red {
				fill: var(--packet-red);
			}

			.cream,
			.eye-white {
				fill: var(--cream);
			}

			.dim {
				fill: color-mix(in oklch, var(--cream) 80%, var(--on-accent));
			}

			.print-shadow,
			.pupil {
				fill: var(--on-accent);
			}

			.inside {
				fill: color-mix(in oklch, var(--on-accent) 12%, var(--figure-kraft));
			}

			.tape {
				fill: color-mix(in oklch, var(--yellow) 35%, transparent);
			}

			.sticker {
				fill: color-mix(in oklch, var(--cream) 40%, white);
			}

			.biro {
				fill: color-mix(in oklch, var(--on-accent) 62%, var(--purple));
			}

			.fur {
				fill: var(--figure-sheet);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.8;
				mix-blend-mode: multiply;
			}

			.bark {
				fill: var(--bark);
			}

			.pale {
				fill: color-mix(in oklch, var(--yellow) 30%, var(--cream));
			}

			.sheen {
				fill: color-mix(in oklch, var(--cream) 75%, transparent);
			}

			.grain,
			.hatch,
			.shade {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.25;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.faint {
				opacity: 0.25;
			}

			.shade {
				stroke: var(--figure-hatch);
				opacity: 0.7;
			}

			.stick {
				transform-box: fill-box;
				transform-origin: center;
			}

			.hairs,
			.wedged,
			.wish-counter[data-wished='yes'] .asleep {
				display: none;
			}

			.wish-counter[data-wished='yes'] .hairs,
			.wish-counter[data-wished='yes'] .wedged {
				display: inline;
			}

			.press {
				position: absolute;
				padding: 0;
				border: 0;
				border-radius: 20px;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.press:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			html.dark .on {
				fill: var(--on-accent);
			}

			html.dark .hatch.on {
				fill: none;
				stroke: var(--on-accent);
			}

			html.dark .wish-counter {
				--packet-red: color-mix(in oklch, var(--on-accent) 28%, var(--figure-error));
			}

			html.dark .wash {
				mix-blend-mode: normal;
				fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
				opacity: 1;
			}

			html.dark .tape {
				fill: color-mix(in oklch, var(--yellow) 30%, var(--cream));
			}

			html.dark .wedged .fur {
				fill: var(--cream);
			}

			@media (prefers-reduced-motion: no-preference) {
				.wish-counter[data-wished='yes'] .pop {
					animation: wish-counter-pop 220ms cubic-bezier(0.3, 1.6, 0.5, 1);
				}
			}

			@keyframes wish-counter-pop {
				from {
					transform: scale(0.7, 0.2);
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
