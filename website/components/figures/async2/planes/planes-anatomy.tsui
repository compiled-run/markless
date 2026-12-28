// Two paper planes thrown across a street: the window opposite shows a real async value, so it keeps the newest plane; the looping plane's late arrival is drawn from the same flight times.
import { computed, element, state } from '@markless/core';
import { describeBounced, describeLanded, describeThrow, fly, GAP_MS, planesOf, RESET } from './model.ts';
import { ground, launch } from './motion.ts';
import { art } from './planes.art.ts';

export default function PlanesAnatomy() @{
	let thrown = state(0);
	let pair = state(0);
	let flying = state(false);
	let said = state('');
	const pinned = computed(async () => fly(thrown));
	const loopPlane = element<SVGGElement>();
	const tumble = element<SVGGElement>();
	const straightPlane = element<SVGGElement>();
	const bonk = element<SVGGElement>();

	function throwBoth() {
		if (flying) return;
		pair++;
		const now = pair;
		flying = true;
		thrown = planesOf(now).loop;
		said = describeThrow(now);
		setTimeout(() => (thrown = planesOf(now).straight), GAP_MS);
		const flight = launch(loopPlane, tumble, straightPlane, bonk);
		flight.landed.then(() => (said = describeLanded(now)));
		flight.bounced.then(() => {
			flying = false;
			said = describeBounced(now);
		});
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		if (flying || pair === 0) return;
		ground(loopPlane, tumble, straightPlane);
		pair = 0;
		thrown = 0;
		said = RESET;
	}

	<figure class="anatomy planes" data-flying={flying ? 'yes' : 'no'} onKeyDown={reset}>
		<svg class="scene" viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="Two houses face to face across a street">
			<g aria-hidden="true">
				<path class="sheet" d={art.clouds[0].fill + art.clouds[1].fill} />
				<path class="ink" d={art.clouds[0].ink + art.clouds[1].ink} />
				<path class="sheet" d={art.mine.house.wall + art.theirs.house.wall + art.lamp.fill} />
				<path class="hatch" d={art.lamp.tone} />
				<path class="ink" d={art.lamp.ink} />
				<path class="hatch" d={art.mine.house.texture + art.theirs.house.texture} />
				<path class="ink" d={art.mine.house.ink + art.theirs.house.ink} />
				<path class="hatch" d={art.street.road} />
				<path class="ink" d={art.street.ink} />
				<path class="room" d={art.mine.window.dark} />
				<path class="shade" d={art.mine.window.gloom + art.mine.window.shade + art.theirs.window.shade} />
				<path class="sheet" d={art.mine.window.curtain + art.mine.window.sill + art.theirs.window.sill} />
				<path class="hatch" d={art.mine.window.curtainTone} />
				<path class="ink" d={art.mine.window.ink} />
			</g>
			@try {
				<g class="across" data-pinned={pinned} aria-hidden="true">
					<path class="room" d={art.theirs.window.room} />
					<path class="shade" d={art.theirs.window.gloom} />
					<path class="kraft" d={art.theirs.window.board} />
					<path class="hatch" d={art.theirs.window.boardTone} />
					<path class="ink" d={art.theirs.window.boardInk} />
					<g class="pinned" transform={art.pinned}>
						<path class="sheet" d={art.plane.wing + art.plane.keel} />
						<path class="wash" d={art.plane.wash} />
						<path class="hatch" d={art.plane.tone} />
						<path class="ink" d={art.plane.ink} />
						<text class="number" x={art.plane.number[0]} y={art.plane.number[1]}>{pinned}</text>
						<path class="pin" d={art.pin.head} />
						<path class="ink" d={art.pin.ink} />
					</g>
					<path class="glass" d={art.theirs.window.upper.glass} />
					<path class="ink" d={art.theirs.window.upper.ink} />
					<g class="lower" style={'--rise:' + art.theirs.window.rise + 'px'}>
						<path class="glass" d={art.theirs.window.lower.glass} />
						<path class="ink" d={art.theirs.window.lower.ink} />
					</g>
					<path class="ink" d={art.theirs.window.frame} />
				</g>
			} @pending {
				<g aria-hidden="true">
					<path class="room" d={art.theirs.window.room} />
					<path class="glass" d={art.theirs.window.upper.glass + art.theirs.window.lower.glass} />
					<path class="ink" d={art.theirs.window.upper.ink + art.theirs.window.lower.ink + art.theirs.window.frame} />
				</g>
			}
			<g class="sill" aria-hidden="true">
				<g transform={art.sill.loop}>
					<path class="sheet" d={art.plane.wing + art.plane.keel} />
					<path class="press" d={art.plane.wash} />
					<path class="hatch" d={art.plane.tone} />
					<path class="ink" d={art.plane.ink} />
					<text class="number" x={art.plane.number[0]} y={art.plane.number[1]}>{pair * 2 + 1}</text>
				</g>
				<g transform={art.sill.straight}>
					<path class="sheet" d={art.plane.wing + art.plane.keel} />
					<path class="press" d={art.plane.wash} />
					<path class="hatch" d={art.plane.tone} />
					<path class="ink" d={art.plane.ink} />
					<text class="number" x={art.plane.number[0]} y={art.plane.number[1]}>{pair * 2 + 2}</text>
				</g>
			</g>
			<g el={bonk} class="bonk" aria-hidden="true">
				<path class="ink" d={art.bonk} />
			</g>
			<g el={straightPlane} class="flyer" style={'offset-path: path("' + art.flights.straight + '")'} aria-hidden="true">
				<path class="sheet" d={art.plane.wing + art.plane.keel} />
				<path class="hatch" d={art.plane.tone} />
				<path class="ink" d={art.plane.ink} />
				<text class="number" x={art.plane.number[0]} y={art.plane.number[1]}>{pair * 2}</text>
			</g>
			<g el={loopPlane} class="flyer" style={'offset-path: path("' + art.flights.loop + '")'} aria-hidden="true">
				<g el={tumble} class="tumble">
					<path class="sheet" d={art.plane.wing + art.plane.keel} />
					<path class="hatch" d={art.plane.tone} />
					<path class="ink" d={art.plane.ink} />
					<text class="number" x={art.plane.number[0]} y={art.plane.number[1]}>{pair * 2 - 1}</text>
				</g>
			</g>
		</svg>
		<button
			class="hand"
			type="button"
			style={art.hand}
			aria-label="Throw both planes"
			aria-disabled={flying ? 'true' : 'false'}
			onClick={throwBoth}
		/>
		<figcaption class="sr">
			An ink drawing of two brick houses face to face across a street. In your window, two paper planes sit on the sill: an odd number, which loops the long way, and the next even number,
			which flies straight across. Opposite is a sash window with a pinboard behind it. Press the planes, or focus them and press Enter, to throw both: the window opposite opens, the straight
			plane gets there first and is pinned up, and the window shuts. The looping plane arrives later, bounces off the glass and falls to the street. Escape puts everything back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.planes {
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

			.sheet {
				fill: var(--figure-sheet);
			}

			.kraft {
				fill: var(--figure-kraft);
			}

			.room {
				fill: var(--figure-shade);
			}

			.glass {
				fill: color-mix(in oklch, var(--figure-sheet) 18%, transparent);
			}

			.hatch,
			.shade {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				stroke: var(--figure-hatch);
				opacity: 0.75;
			}

			.number {
				fill: var(--ink);
				font: 700 11px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				dominant-baseline: central;
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.8;
				mix-blend-mode: multiply;
			}

			.press {
				fill: var(--pink);
				opacity: 0.6;
				mix-blend-mode: multiply;
			}

			.pin {
				fill: var(--ink);
			}

			.across[data-pinned='0'] .pinned {
				display: none;
			}

			.across[aria-busy='true'] .lower {
				transform: translateY(calc(var(--rise) * -1));
			}

			.hand {
				position: absolute;
				padding: 0;
				border: 0;
				border-radius: 8px;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.hand:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			.planes[data-flying='yes'] .hand {
				cursor: default;
			}

			.planes[data-flying='yes'] .sill {
				visibility: hidden;
			}

			.flyer,
			.bonk {
				opacity: 0;
				pointer-events: none;
			}

			.tumble {
				transform-box: fill-box;
				transform-origin: center;
			}

			.flyer {
				offset-rotate: auto;
				offset-distance: 0%;
			}

			html.dark .wash,
			html.dark .press {
				mix-blend-mode: normal;
				opacity: 1;
			}

			html.dark .wash {
				fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
			}

			html.dark .press {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			html.dark .sill .number,
			html.dark .pinned .number {
				fill: var(--on-accent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.lower {
					transition: transform 200ms ease-out;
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
