// A street with four corners: every drop of your pin is a run of the real computed value below, and only the taxi for the newest drop picks you up.
// The taxis on the road are timed by the same trip table the computed value waits on, so a taxi for an older drop reaches its corner exactly when its answer lands and is thrown away.
import { computed, element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { beside, CORNERS, describeCall, describeEmpty, describePickup, describeSame, dispatched, nameOf, nearest, next, overtaken, placeOf, sendTaxi, type Cab, type Corner, type Pickup } from './model.ts';
import { art } from './taxi.art.ts';

const PLACES = art.corners
	.map((corner, i) => `--${corner}:${art.spots[i] ?? 0}px`)
	.concat(`--lane-0:${art.lanes[0] ?? 0}px;--lane-1:${art.lanes[1] ?? 0}px;--start:${art.start}px;--away:${art.away}px`)
	.join(';');

export default function TaxiAnatomy() @{
	let pickup = state<Pickup>('');
	const taxi = computed(async () => sendTaxi(pickup));
	let call = state(0);
	let cabs = state<Cab[]>([]);
	let pinX = state(art.home);
	let held = state(false);
	let moved = state(false);
	let grab = state(0);
	let scale = state(1);
	let said = state('');
	const map = element<SVGSVGElement>();

	function spotOf(corner: Corner): number {
		return art.spots[CORNERS.findIndex((one) => one.id === corner)] ?? art.home;
	}
	function wait(corner: Corner) {
		pinX = spotOf(corner);
		if (corner === pickup) {
			said = describeSame(corner);
			return;
		}
		call++;
		pickup = corner;
		const cab = dispatched(call, corner, spotOf(corner));
		said = describeCall(cab, cabs);
		cabs = [...cabs.map(overtaken), cab];
	}
	function stopped(event: AnimationEvent, number: number) {
		if (event.target !== event.currentTarget) return;
		const cab = cabs.find((each) => each.call === number);
		if (!cab) return;
		const step = next(cab, call);
		if (!step) {
			cabs = cabs.filter((each) => each.call !== number);
			return;
		}
		cabs = cabs.map((each) => (each.call === number ? step : each));
		if (step.phase === 'leave') said = describeEmpty(step);
		if (step.phase === 'parked') said = describePickup(step);
	}

	function down(event: PointerEvent) {
		if (event.button !== 0) return;
		const box = map?.getBoundingClientRect();
		if (!box || box.width === 0) return;
		capture(event);
		scale = art.width / box.width;
		grab = pinX - (event.clientX - box.left) * scale;
		held = true;
		moved = false;
	}
	function drag(event: PointerEvent) {
		if (!held) return;
		const box = map?.getBoundingClientRect();
		if (!box) return;
		const x = (event.clientX - box.left) * scale + grab;
		if (Math.abs(x - pinX) > 2) moved = true;
		pinX = Math.max(8, Math.min(art.width - 8, x));
	}
	function drop() {
		if (!held) return;
		held = false;
		if (moved) wait(nearest(pinX, art.spots));
	}
	function keys(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		wait(beside(pickup, event.key === 'ArrowLeft' ? -1 : 1));
	}

	<figure
		class="anatomy taxis"
		style={PLACES}
		data-held={held ? 'yes' : 'no'}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			call++;
			pickup = '';
			pinX = art.home;
			cabs = cabs.map(overtaken);
			said = 'You stepped back off the corner. No taxi is coming for you.';
		}}
	>
		<div
			class="town"
			role="group"
			aria-label="A street with four corners, Elm, Oak, Ash and Fig"
			onPointerMove={drag}
			onPointerUp={drop}
			onPointerCancel={drop}
		>
			<svg el={map} class="scene" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
				<path class="paper" d={art.street.sky} />
				<path class="pencil" d={art.street.pencil} />
				<path class="paper" d={art.street.blocks} />
				<path class="glass" d={art.street.glass} />
				<path class="hatch" d={art.street.blockTone} />
				<path class="frame" d={art.street.frames} />
				<path class="ink" d={art.street.blockInk} />
				<path class="walk" d={art.street.walk} />
				<path class="hatch" d={art.street.tone} />
				<path class="ink" d={art.street.ink} />
				<path class="paper" d={art.signs[0]?.fill} />
				<path class="paper" d={art.signs[1]?.fill} />
				<path class="paper" d={art.signs[2]?.fill} />
				<path class="paper" d={art.signs[3]?.fill} />
				<path class="ink" d={art.signs[0]?.ink} />
				<path class="ink" d={art.signs[1]?.ink} />
				<path class="ink" d={art.signs[2]?.ink} />
				<path class="ink" d={art.signs[3]?.ink} />
				<text class="street" x={art.signs[0]?.text[0]} y={art.signs[0]?.text[1]}>Elm</text>
				<text class="street" x={art.signs[1]?.text[0]} y={art.signs[1]?.text[1]}>Oak</text>
				<text class="street" x={art.signs[2]?.text[0]} y={art.signs[2]?.text[1]}>Ash</text>
				<text class="street" x={art.signs[3]?.text[0]} y={art.signs[3]?.text[1]}>Fig</text>
				@try {
					<g class="ride" data-corner={taxi}>
						<path class="hatch" d={art.taxi.shadow} />
						<path class="cab-paint" d={art.taxi.fill} />
						<path class="glass" d={art.taxi.glass} />
						<path class="on-paint" d={art.taxi.checks} />
						<path class="hatch on-paint-line" d={art.taxi.tone} />
						<path class="on-paint" d={art.taxi.ink} />
						<path class="tyre" d={art.taxi.wheels} />
						<path class="ink" d={art.taxi.wheelInk} />
						<text class="roof" x={art.taxi.sign[0]} y={art.taxi.sign[1]}>{nameOf(taxi)}</text>
					</g>
				} @pending {
					<g class="ride" />
				}
			</svg>
			@for (const cab of cabs; key cab.call) {
				<svg class="layer" data-lane={cab.lane} viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
					<g
						class="cab"
						data-phase={cab.phase}
						data-lane={cab.lane}
						style={'--to:' + cab.to + 'px;--drive:' + cab.drive + 'ms'}
						onAnimationEnd={(event) => stopped(event, cab.call)}
					>
						<path class="hatch" d={art.taxi.shadow} />
						<path class="cab-paint" d={art.taxi.fill} />
						<path class="glass" d={art.taxi.glass} />
						<path class="on-paint" d={art.taxi.checks} />
						<path class="hatch on-paint-line" d={art.taxi.tone} />
						<path class="on-paint" d={art.taxi.ink} />
						<path class="tyre" d={art.taxi.wheels} />
						<path class="ink" d={art.taxi.wheelInk} />
						<text class="roof" x={art.taxi.sign[0]} y={art.taxi.sign[1]}>{cab.name}</text>
					</g>
				</svg>
			}
			<svg class="layer top" viewBox={'0 0 ' + art.width + ' ' + art.height}>
				<g
					class="pin"
					tabindex="0"
					role="slider"
					aria-label="Your pickup pin. Drag it, or use the arrow keys, to wait at another corner"
					aria-valuemin="0"
					aria-valuemax="4"
					aria-valuenow={placeOf(pickup)}
					aria-valuetext={pickup === '' ? 'Not on a corner yet' : 'Waiting at ' + nameOf(pickup)}
					style={'translate:' + pinX + 'px ' + art.walk + 'px'}
					onPointerDown={down}
					onKeyDown={keys}
				>
					<path class="reach" d={art.pin.reach} />
					<path class="hatch" d={art.pin.shadow} />
					<path class="pin-paint" d={art.pin.fill} />
					<path class="hatch on-paint-line" d={art.pin.tone} />
					<path class="paper" d={art.pin.hole} />
					<path class="on-paint" d={art.pin.ink} />
				</g>
			</svg>
		</div>
		<figcaption class="sr">
			An ink drawing of a street seen from across the road: shopfronts, four corners with street signs, Elm, Oak, Ash and Fig, and a road with two lanes. Taxis come in from the left and take 1, 1.5, 2 and
			2.5 seconds to reach those corners. Drag your pink pin onto a corner, or focus it and use the arrow keys, and a taxi sets off for it. Move the pin again before it arrives and a second taxi sets
			off for the new corner. Only the taxi for your newest corner picks you up; the other one gets to its corner late, finds nobody, and drives off empty.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.taxis {
				margin: var(--space-m) 0;
			}

			.town {
				position: relative;
				overflow: hidden;
				user-select: none;
				-webkit-user-select: none;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
			}

			.layer {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				z-index: 1;
				pointer-events: none;
			}

			.layer[data-lane='1'] {
				z-index: 2;
			}

			.layer.top {
				z-index: 3;
			}

			.ride,
			.cab {
				scale: 1.15;
			}

			.pin {
				pointer-events: auto;
			}

			.ink {
				fill: var(--ink);
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.walk {
				fill: var(--raised);
			}

			.glass {
				fill: var(--slab);
				opacity: 0.25;
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.frame {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				stroke-linejoin: round;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.cab-paint {
				fill: color-mix(in srgb, var(--yellow) 75%, var(--cream));
			}

			.pin-paint {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.on-paint {
				fill: var(--ink);

				html.dark & {
					fill: var(--on-accent);
				}
			}

			html.dark .on-paint-line {
				stroke: var(--on-accent);
			}

			.tyre {
				fill: var(--ink);
				opacity: 0.85;

				html.dark & {
					fill: var(--on-accent);
					opacity: 1;
				}
			}

			text {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				text-anchor: middle;
			}

			.street {
				fill: var(--ink);
				font-size: 11px;
			}

			.roof {
				fill: var(--ink);
				font-size: 9px;

				html.dark & {
					fill: var(--on-accent);
				}
			}

			.ride {
				display: none;
			}

			.ride[aria-busy='true'] {
				opacity: 0.55;
			}

			.ride[data-corner='elm'],
			.ride[data-corner='oak'],
			.ride[data-corner='ash'],
			.ride[data-corner='fig'] {
				display: inline;
			}

			.ride[data-corner='elm'] {
				translate: var(--elm) var(--lane-0);
			}

			.ride[data-corner='oak'] {
				translate: var(--oak) var(--lane-0);
			}

			.ride[data-corner='ash'] {
				translate: var(--ash) var(--lane-0);
			}

			.ride[data-corner='fig'] {
				translate: var(--fig) var(--lane-0);
			}

			.cab {
				--y: var(--lane-0);
				translate: var(--start) var(--y);
				animation-fill-mode: both;
				animation-timing-function: steps(1, end);
			}

			.cab[data-lane='1'] {
				--y: var(--lane-1);
			}

			.cab[data-phase='drive'] {
				animation-name: taxi-drive;
				animation-duration: var(--drive);
			}

			.cab[data-phase='pull'] {
				animation-name: taxi-pull;
				animation-duration: 200ms;
			}

			.cab[data-phase='parked'] {
				animation-name: taxi-parked;
				animation-duration: 250ms;
			}

			.cab[data-phase='leave'] {
				animation-name: taxi-leave;
				animation-duration: 1200ms;
			}

			@keyframes taxi-drive {
				from {
					translate: var(--start) var(--y);
				}
				to {
					translate: var(--to) var(--y);
				}
			}

			@keyframes taxi-pull {
				from {
					translate: var(--to) var(--y);
				}
				to {
					translate: var(--to) var(--lane-0);
				}
			}

			@keyframes taxi-parked {
				from,
				to {
					translate: var(--to) var(--lane-0);
				}
			}

			@keyframes taxi-leave {
				0% {
					translate: var(--to) var(--y);
				}
				20%,
				55% {
					translate: var(--to) var(--lane-0);
				}
				70% {
					translate: calc(var(--to) + 12px) var(--y);
				}
				100% {
					translate: var(--away) var(--y);
				}
			}

			.pin {
				cursor: grab;
				outline: none;
				touch-action: none;
			}

			.taxis[data-held='yes'] .pin {
				cursor: grabbing;
			}

			.reach {
				fill: transparent;
			}

			.pin:focus-visible .reach {
				stroke: var(--ink);
				stroke-width: 0.8;
				stroke-dasharray: 2 2;
			}

			@media (prefers-reduced-motion: no-preference) {
				.cab[data-phase='drive'] {
					animation-timing-function: linear;
				}

				.cab[data-phase='pull'] {
					animation-timing-function: ease-out;
				}

				.cab[data-phase='leave'] {
					animation-timing-function: ease-in;
				}

				.taxis[data-held='no'] .pin {
					transition: translate 180ms ease-out;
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
