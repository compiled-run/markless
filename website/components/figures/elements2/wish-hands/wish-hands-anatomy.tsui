// Your two hands hold a willow wish stick: bend it far enough and it snaps once; after that the stick is gone and bending again closes on nothing.
import { element, state } from '@markless/core';
import { bendFrom, poseOf, RESET, said } from './model.ts';
import { jolt, joltMs } from './motion.ts';
import { art } from './wish-hands.art.ts';

export default function WishHandsAnatomy() @{
	const stick = element<SVGGElement | undefined>();
	let whole = state(true);
	let bend = state(0);
	let spoken = state('');

	function snap() {
		spoken = said(stick !== undefined);
		stick?.animate(jolt(), joltMs())?.finished.then(() => {
			whole = false;
		});
	}

	function bendTo(next: number) {
		const was = bend;
		bend = next;
		if (was < 1 && next >= 1) snap();
	}

	function grab(event: PointerEvent) {
		const grip = event.currentTarget as HTMLElement;
		grip.setPointerCapture(event.pointerId);
		grip.dataset.from = String(event.clientY);
		bendTo(0.1);
	}

	function pull(event: PointerEvent) {
		const grip = event.currentTarget as HTMLElement;
		if (grip.dataset.from === undefined || bend >= 1) return;
		bendTo(bendFrom(event.clientY - Number(grip.dataset.from), grip.offsetHeight));
	}

	function letGo(event: PointerEvent) {
		delete (event.currentTarget as HTMLElement).dataset.from;
		bend = 0;
	}

	function press(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			whole = true;
			bend = 0;
			spoken = RESET;
			return;
		}
		if (event.key !== 'ArrowDown' && event.key !== ' ' && event.key !== 'Enter') return;
		event.preventDefault();
		if (bend < 1) bendTo(event.key === 'Enter' ? 1 : Math.min(1, bend + 0.34));
	}

	function release(event: KeyboardEvent) {
		if (event.key !== 'ArrowDown' && event.key !== ' ' && event.key !== 'Enter') return;
		bend = 0;
	}

	<figure class="anatomy wish-hands" data-wished={whole ? 'no' : 'yes'} data-pose={poseOf(bend)}>
		<svg class="scene" viewBox={'0 ' + art.top + ' ' + art.width + ' ' + art.height} role="group" aria-label="Your two hands holding a willow wish stick over a table, a mug of tea and the open packet beyond">
			<g aria-hidden="true">
				<path class="table" d={art.room.table} />
				<path class="grain" d={art.room.grain} />
				<path class="grain seam" d={art.room.seams} />
				<path class="hatch" d={art.room.seamShade} />
				<path class="ink" d={art.room.knots} />
				<path class="hatch faint" d={art.room.wall} />
				<path class="ink" d={art.room.ink} />
				<path class="shade" d={art.mug.shadow} />
				<path class="sheet" d={art.mug.sheet} />
				<path class="tea" d={art.mug.tea} />
				<path class="hatch on" d={art.mug.teaTone} />
				<path class="hatch" d={art.mug.tone} />
				<path class="ink" d={art.mug.ink} />
				<path class="shade" d={art.packet.shadow} />
				<path class="red" d={art.packet.red} />
				<path class="cream" d={art.packet.cream} />
				<path class="red" d={art.packet.dots} />
				<path class="cream" d={art.packet.wear + art.packet.creaseLight} />
				<path class="print-shadow" d={art.packet.letters} transform={'translate(' + art.packet.shadowAt[0] + ' ' + art.packet.shadowAt[1] + ')'} />
				<path class="cream" d={art.packet.letters} />
				<path class="cream" d={art.packet.faces} />
				<path class="red" d={art.packet.cheeks} />
				<path class="ink on" d={art.packet.faceInk} />
				<path class="cream" d={art.packet.marks + art.packet.eyeWhite} />
				<path class="red" d={art.packet.iris} />
				<path class="ink on" d={art.packet.markInk + art.packet.eyeInk} />
				<path class="inside" d={art.packet.inside} />
				<path class="hatch on" d={art.packet.flapInk + art.packet.windowTone + art.packet.groove} />
				<path class="cream" d={art.packet.cello} />
				<path class="ink on" d={art.packet.ink} />
			</g>
			<g class="frog" transform={art.frog.shift} aria-hidden="true">
				<g class="frog-pop" style={'transform-origin: ' + art.frog.pivot[0] + 'px ' + art.frog.pivot[1] + 'px'}>
					<path class="tea" d={art.frog.drops} />
					<path class="ink" d={art.frog.dropInk} />
					<path class="frog-skin" d={art.frog.skin} />
					<path class="wash" d={art.frog.wash} />
					<path class="hatch on" d={art.frog.tone} />
					<path class="spot" d={art.frog.spots} />
					<path class="eye-white" d={art.frog.whites} />
					<path class="pupil" d={art.frog.pupils} />
					<path class="crown" d={art.frog.crown} />
					<path class="ink on" d={art.frog.ink} />
				</g>
			</g>
			@if (whole) {
				<g el={stick} class="stick" aria-hidden="true">
					<g class="pose p0">
						<path class="bark" d={art.poses[0].fill} />
						<path class="hatch on" d={art.poses[0].tone} />
						<path class="sheen" d={art.poses[0].sheen} />
						<path class="pale" d={art.poses[0].pale} />
						<path class="ink on" d={art.poses[0].ink} />
					</g>
					<g class="pose p1">
						<path class="bark" d={art.poses[1].fill} />
						<path class="hatch on" d={art.poses[1].tone} />
						<path class="sheen" d={art.poses[1].sheen} />
						<path class="pale" d={art.poses[1].pale} />
						<path class="ink on" d={art.poses[1].ink} />
					</g>
					<g class="pose p2">
						<path class="bark" d={art.poses[2].fill} />
						<path class="hatch on" d={art.poses[2].tone} />
						<path class="sheen" d={art.poses[2].sheen} />
						<path class="pale" d={art.poses[2].pale} />
						<path class="ink on" d={art.poses[2].ink} />
					</g>
					<g class="pose p3">
						<path class="bark" d={art.poses[3].fill} />
						<path class="hatch on" d={art.poses[3].tone} />
						<path class="sheen" d={art.poses[3].sheen} />
						<path class="pale" d={art.poses[3].pale} />
						<path class="ink on" d={art.poses[3].ink} />
					</g>
				</g>
			} @else {
				<g class="halves" aria-hidden="true">
					<g class="half left" style={'transform-origin: ' + art.pieces[0].pivot[0] + 'px ' + art.pieces[0].pivot[1] + 'px'}>
						<path class="bark" d={art.pieces[0].fill} />
						<path class="pale" d={art.pieces[0].inner} />
						<path class="hatch on" d={art.pieces[0].tone} />
						<path class="sheen" d={art.pieces[0].sheen} />
						<path class="pale" d={art.pieces[0].pale} />
						<path class="ink on" d={art.pieces[0].ink} />
					</g>
					<g class="half right" style={'transform-origin: ' + art.pieces[1].pivot[0] + 'px ' + art.pieces[1].pivot[1] + 'px'}>
						<path class="bark" d={art.pieces[1].fill} />
						<path class="pale" d={art.pieces[1].inner} />
						<path class="hatch on" d={art.pieces[1].tone} />
						<path class="sheen" d={art.pieces[1].sheen} />
						<path class="pale" d={art.pieces[1].pale} />
						<path class="ink on" d={art.pieces[1].ink} />
					</g>
				</g>
			}
			<g aria-hidden="true">
				<path class="sheet" d={art.mug.lip} />
				<path class="ink" d={art.mug.lipInk} />
				<g class="frog" transform={art.frog.shift}>
					<path class="frog-skin" d={art.frog.hands} />
					<path class="ink on" d={art.frog.handInk} />
				</g>
				<g class="hand left" style={'transform-origin: ' + art.grips[0].pivot[0] + 'px ' + art.grips[0].pivot[1] + 'px'}>
					<path class="skin" d={art.grips[0].skin} />
					<path class="skin-wash" d={art.grips[0].wash} />
					<path class="hatch on" d={art.grips[0].tone} />
					<path class="nail" d={art.grips[0].nail} />
					<path class="ink on" d={art.grips[0].ink} />
					<path class="cuff" d={art.grips[0].sleeve} />
					<path class="hatch on" d={art.grips[0].sleeveTone} />
					<path class="ink on" d={art.grips[0].sleeveInk} />
				</g>
				<g class="hand right" style={'transform-origin: ' + art.grips[1].pivot[0] + 'px ' + art.grips[1].pivot[1] + 'px'}>
					<path class="skin" d={art.grips[1].skin} />
					<path class="skin-wash" d={art.grips[1].wash} />
					<path class="hatch on" d={art.grips[1].tone} />
					<path class="nail" d={art.grips[1].nail} />
					<path class="ink on" d={art.grips[1].ink} />
					<path class="cuff" d={art.grips[1].sleeve} />
					<path class="hatch on" d={art.grips[1].sleeveTone} />
					<path class="ink on" d={art.grips[1].sleeveInk} />
				</g>
			</g>
		</svg>
		<button
			class="grip"
			type="button"
			style={art.grip}
			aria-label="Snap the stick: drag down, hold the down arrow, or press Enter"
			onPointerdown={(event) => grab(event)}
			onPointermove={(event) => pull(event)}
			onPointerup={(event) => letGo(event)}
			onPointercancel={(event) => letGo(event)}
			onKeyDown={(event) => press(event)}
			onKeyUp={(event) => release(event)}
		/>
		<figcaption class="sr">
			An ink drawing seen through your own eyes: your two fists hold a knobbly willow stick over a wooden table, thumbs pressed together in the middle. Beyond them lie the open red and cream
			packet that says One wish, and a mug of tea. Drag down on the stick, or hold the down arrow, to bend it until it snaps: your wish comes true and a frog in a tiny crown sits up in your tea.
			Your hands are left holding two splintered halves; bend again and they close on nothing. Escape puts a fresh stick in your hands.
		</figcaption>
		<p class="sr" aria-live="polite">{spoken}</p>
		<style>
			.wish-hands {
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

			.table {
				fill: var(--figure-kraft);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.red {
				fill: var(--packet-red);
				mix-blend-mode: multiply;
			}

			.cream,
			.eye-white,
			.cuff {
				fill: var(--cream);
			}

			.cuff {
				fill: color-mix(in oklch, var(--on-accent) 8%, var(--cream));
			}

			.print-shadow,
			.pupil {
				fill: var(--on-accent);
			}

			.inside {
				fill: color-mix(in oklch, var(--on-accent) 12%, var(--figure-kraft));
			}

			.skin {
				fill: color-mix(in oklch, var(--cream) 45%, color-mix(in oklch, var(--pink) 50%, var(--yellow)));
			}

			.skin-wash {
				fill: color-mix(in oklch, var(--pink) 70%, var(--yellow));
				opacity: 0.22;
				mix-blend-mode: multiply;
			}

			.nail {
				fill: color-mix(in oklch, var(--pink) 30%, var(--cream));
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

			.tea {
				fill: color-mix(in oklch, var(--on-accent) 55%, color-mix(in oklch, var(--pink) 35%, var(--yellow)));
			}

			.frog-skin {
				fill: color-mix(in oklch, var(--green-soft) 80%, var(--cream));
			}

			.wash {
				fill: var(--green-soft);
				opacity: 0.7;
				mix-blend-mode: multiply;
			}

			.spot {
				fill: color-mix(in oklch, var(--on-accent) 35%, var(--green-soft));
			}

			.crown {
				fill: var(--yellow);
			}

			.grain,
			.hatch,
			.shade {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.25;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.grain {
				opacity: 0.5;
			}

			.seam {
				stroke-width: 0.45;
				opacity: 0.8;
			}

			.faint {
				opacity: 0.25;
			}

			.shade {
				stroke: var(--figure-hatch);
				opacity: 0.7;
			}

			.pose,
			.frog {
				display: none;
			}

			.wish-hands[data-pose='0'] .p0,
			.wish-hands[data-pose='1'] .p1,
			.wish-hands[data-pose='2'] .p2,
			.wish-hands[data-pose='3'] .p3,
			.wish-hands[data-wished='yes'] .frog {
				display: inline;
			}

			.hand,
			.half {
				transition: rotate 70ms ease-out;
			}

			.wish-hands[data-pose='1'] .hand.left {
				rotate: 3.5deg;
			}

			.wish-hands[data-pose='2'] .hand.left {
				rotate: 7deg;
			}

			.wish-hands[data-pose='3'] .hand.left {
				rotate: 10.5deg;
			}

			.wish-hands[data-pose='1'] .hand.right {
				rotate: -3.5deg;
			}

			.wish-hands[data-pose='2'] .hand.right {
				rotate: -7deg;
			}

			.wish-hands[data-pose='3'] .hand.right {
				rotate: -10.5deg;
			}

			.wish-hands[data-wished='yes'] .hand.left {
				rotate: 14deg;
			}

			.wish-hands[data-wished='yes'] .hand.right {
				rotate: -14deg;
			}

			.wish-hands[data-wished='yes'][data-pose='1'] .hand.left {
				rotate: 17deg;
			}

			.wish-hands[data-wished='yes'][data-pose='1'] .half.left {
				rotate: 3deg;
			}

			.wish-hands[data-wished='yes'][data-pose='2'] .hand.left {
				rotate: 19deg;
			}

			.wish-hands[data-wished='yes'][data-pose='2'] .half.left {
				rotate: 5deg;
			}

			.wish-hands[data-wished='yes'][data-pose='3'] .hand.left {
				rotate: 21deg;
			}

			.wish-hands[data-wished='yes'][data-pose='3'] .half.left {
				rotate: 7deg;
			}

			.wish-hands[data-wished='yes'][data-pose='1'] .hand.right {
				rotate: -17deg;
			}

			.wish-hands[data-wished='yes'][data-pose='1'] .half.right {
				rotate: -3deg;
			}

			.wish-hands[data-wished='yes'][data-pose='2'] .hand.right {
				rotate: -19deg;
			}

			.wish-hands[data-wished='yes'][data-pose='2'] .half.right {
				rotate: -5deg;
			}

			.wish-hands[data-wished='yes'][data-pose='3'] .hand.right {
				rotate: -21deg;
			}

			.wish-hands[data-wished='yes'][data-pose='3'] .half.right {
				rotate: -7deg;
			}

			.grip {
				position: absolute;
				padding: 0;
				border: 0;
				border-radius: 24px;
				background: none;
				cursor: grab;
				touch-action: none;
			}

			.grip:active {
				cursor: grabbing;
			}

			.grip:focus-visible {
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

			html.dark .red,
			html.dark .wash,
			html.dark .skin-wash {
				mix-blend-mode: normal;
			}

			html.dark .wish-hands {
				--packet-red: color-mix(in oklch, var(--on-accent) 28%, var(--figure-error));
			}

			html.dark .wash {
				opacity: 0.5;
			}

			html.dark .skin-wash {
				display: none;
			}

			@media (prefers-reduced-motion: no-preference) {
				.wish-hands[data-wished='yes'] .frog-pop {
					animation: wish-hands-frog 220ms cubic-bezier(0.3, 1.5, 0.5, 1);
				}
			}

			@keyframes wish-hands-frog {
				from {
					transform: translateY(14px) scale(0.6, 0.4);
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
