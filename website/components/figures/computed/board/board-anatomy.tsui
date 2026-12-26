// A split-flap departures board with two trains: press a train's +5 and only that train's due time is calculated again and flips; the other row sits still.
import { computed, state } from '@markless/core';
import { describeDelay, dueOf, flip, later } from './model.ts';
import type { Train } from './model.ts';
import { art } from './board.art.ts';

export default function BoardAnatomy() @{
	let yorkLate = state(0);
	let hullLate = state(0);
	let yorkBeat = state('rest');
	let hullBeat = state('rest');
	let last = state('');
	let said = state('');
	const yorkDue = computed(() => dueOf('york', yorkLate));
	const hullDue = computed(() => dueOf('hull', hullLate));
	function delay(train: Train) {
		if (train === 'york') {
			yorkLate = later(yorkLate);
			yorkBeat = flip(yorkBeat);
			said = describeDelay('york', yorkLate);
		} else {
			hullLate = later(hullLate);
			hullBeat = flip(hullBeat);
			said = describeDelay('hull', hullLate);
		}
		last = train;
	}

	<figure
		class="anatomy departures"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			yorkLate = 0;
			hullLate = 0;
			last = '';
			said = 'Both trains are back on time.';
		}}
	>
		<svg class="scene" data-last={last} viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A departures board for York and Hull">
			<g aria-hidden="true">
				<path class="frame" d={art.board.frame} />
				<path class="face" d={art.board.face} />
				<path class="hatch" d={art.board.lip} />
				<path class="ink" d={art.board.ink} />
			</g>
				<g class="row" aria-hidden="true">
					<g class="still">
						<path class="card" d={art.york.dest[0].paper} />
						<path class="hatch" d={art.york.dest[0].shade} />
						<text class="glyph" x={art.york.dest[0].x} y={art.york.dest[0].y}>Y</text>
						<path class="ink" d={art.york.dest[0].ink} />
					</g>
					<g class="still">
						<path class="card" d={art.york.dest[1].paper} />
						<path class="hatch" d={art.york.dest[1].shade} />
						<text class="glyph" x={art.york.dest[1].x} y={art.york.dest[1].y}>O</text>
						<path class="ink" d={art.york.dest[1].ink} />
					</g>
					<g class="still">
						<path class="card" d={art.york.dest[2].paper} />
						<path class="hatch" d={art.york.dest[2].shade} />
						<text class="glyph" x={art.york.dest[2].x} y={art.york.dest[2].y}>R</text>
						<path class="ink" d={art.york.dest[2].ink} />
					</g>
					<g class="still">
						<path class="card" d={art.york.dest[3].paper} />
						<path class="hatch" d={art.york.dest[3].shade} />
						<text class="glyph" x={art.york.dest[3].x} y={art.york.dest[3].y}>K</text>
						<path class="ink" d={art.york.dest[3].ink} />
					</g>
				</g>
				@if (last === 'york') {
					<path class="wash" d={art.york.wash} />
				}
				<g class="due" data-beat={yorkBeat} aria-hidden="true">
					<g class="flap" style={'--i:0;transform-origin:' + art.york.due[0].x + 'px ' + art.york.due[0].hinge + 'px'}>
						<path class="card" d={art.york.due[0].paper} />
						<path class="hatch" d={art.york.due[0].shade} />
						<text class="glyph" x={art.york.due[0].x} y={art.york.due[0].y}>{yorkDue[0]}</text>
						<path class="ink" d={art.york.due[0].ink} />
					</g>
					<g class="flap" style={'--i:1;transform-origin:' + art.york.due[1].x + 'px ' + art.york.due[1].hinge + 'px'}>
						<path class="card" d={art.york.due[1].paper} />
						<path class="hatch" d={art.york.due[1].shade} />
						<text class="glyph" x={art.york.due[1].x} y={art.york.due[1].y}>{yorkDue[1]}</text>
						<path class="ink" d={art.york.due[1].ink} />
					</g>
					<g class="flap" style={'--i:2;transform-origin:' + art.york.due[2].x + 'px ' + art.york.due[2].hinge + 'px'}>
						<path class="card" d={art.york.due[2].paper} />
						<path class="hatch" d={art.york.due[2].shade} />
						<text class="glyph" x={art.york.due[2].x} y={art.york.due[2].y}>{yorkDue[2]}</text>
						<path class="ink" d={art.york.due[2].ink} />
					</g>
					<g class="flap" style={'--i:3;transform-origin:' + art.york.due[3].x + 'px ' + art.york.due[3].hinge + 'px'}>
						<path class="card" d={art.york.due[3].paper} />
						<path class="hatch" d={art.york.due[3].shade} />
						<text class="glyph" x={art.york.due[3].x} y={art.york.due[3].y}>{yorkDue[3]}</text>
						<path class="ink" d={art.york.due[3].ink} />
					</g>
				</g>
				<text class="colon" x={art.board.colon[0]?.[0]} y={(art.board.colon[0]?.[1] ?? 0) + 9} aria-hidden="true">:</text>
				<g
					class="button"
					tabindex="0"
					role="button"
					aria-label={'Make York five minutes later'}
					onClick={() => delay('york')}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						delay('york');
					}}
				>
					<path class="button-side" d={art.york.button.side} />
					<path class="hatch" d={art.york.button.sideHatch} />
					<path class="button-top" d={art.york.button.paper} />
					<path class="ink" d={art.york.button.ink} />
					<text class="press" x={art.york.button.x} y={art.york.button.y}>+5</text>
				</g>
				<g class="row" aria-hidden="true">
					<g class="still">
						<path class="card" d={art.hull.dest[0].paper} />
						<path class="hatch" d={art.hull.dest[0].shade} />
						<text class="glyph" x={art.hull.dest[0].x} y={art.hull.dest[0].y}>H</text>
						<path class="ink" d={art.hull.dest[0].ink} />
					</g>
					<g class="still">
						<path class="card" d={art.hull.dest[1].paper} />
						<path class="hatch" d={art.hull.dest[1].shade} />
						<text class="glyph" x={art.hull.dest[1].x} y={art.hull.dest[1].y}>U</text>
						<path class="ink" d={art.hull.dest[1].ink} />
					</g>
					<g class="still">
						<path class="card" d={art.hull.dest[2].paper} />
						<path class="hatch" d={art.hull.dest[2].shade} />
						<text class="glyph" x={art.hull.dest[2].x} y={art.hull.dest[2].y}>L</text>
						<path class="ink" d={art.hull.dest[2].ink} />
					</g>
					<g class="still">
						<path class="card" d={art.hull.dest[3].paper} />
						<path class="hatch" d={art.hull.dest[3].shade} />
						<text class="glyph" x={art.hull.dest[3].x} y={art.hull.dest[3].y}>L</text>
						<path class="ink" d={art.hull.dest[3].ink} />
					</g>
				</g>
				@if (last === 'hull') {
					<path class="wash" d={art.hull.wash} />
				}
				<g class="due" data-beat={hullBeat} aria-hidden="true">
					<g class="flap" style={'--i:0;transform-origin:' + art.hull.due[0].x + 'px ' + art.hull.due[0].hinge + 'px'}>
						<path class="card" d={art.hull.due[0].paper} />
						<path class="hatch" d={art.hull.due[0].shade} />
						<text class="glyph" x={art.hull.due[0].x} y={art.hull.due[0].y}>{hullDue[0]}</text>
						<path class="ink" d={art.hull.due[0].ink} />
					</g>
					<g class="flap" style={'--i:1;transform-origin:' + art.hull.due[1].x + 'px ' + art.hull.due[1].hinge + 'px'}>
						<path class="card" d={art.hull.due[1].paper} />
						<path class="hatch" d={art.hull.due[1].shade} />
						<text class="glyph" x={art.hull.due[1].x} y={art.hull.due[1].y}>{hullDue[1]}</text>
						<path class="ink" d={art.hull.due[1].ink} />
					</g>
					<g class="flap" style={'--i:2;transform-origin:' + art.hull.due[2].x + 'px ' + art.hull.due[2].hinge + 'px'}>
						<path class="card" d={art.hull.due[2].paper} />
						<path class="hatch" d={art.hull.due[2].shade} />
						<text class="glyph" x={art.hull.due[2].x} y={art.hull.due[2].y}>{hullDue[2]}</text>
						<path class="ink" d={art.hull.due[2].ink} />
					</g>
					<g class="flap" style={'--i:3;transform-origin:' + art.hull.due[3].x + 'px ' + art.hull.due[3].hinge + 'px'}>
						<path class="card" d={art.hull.due[3].paper} />
						<path class="hatch" d={art.hull.due[3].shade} />
						<text class="glyph" x={art.hull.due[3].x} y={art.hull.due[3].y}>{hullDue[3]}</text>
						<path class="ink" d={art.hull.due[3].ink} />
					</g>
				</g>
				<text class="colon" x={art.board.colon[1]?.[0]} y={(art.board.colon[1]?.[1] ?? 0) + 9} aria-hidden="true">:</text>
				<g
					class="button"
					tabindex="0"
					role="button"
					aria-label={'Make Hull five minutes later'}
					onClick={() => delay('hull')}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						delay('hull');
					}}
				>
					<path class="button-side" d={art.hull.button.side} />
					<path class="hatch" d={art.hull.button.sideHatch} />
					<path class="button-top" d={art.hull.button.paper} />
					<path class="ink" d={art.hull.button.ink} />
					<text class="press" x={art.hull.button.x} y={art.hull.button.y}>+5</text>
				</g>
			<path class="pencil-ink hint" d={art.hint} />
		</svg>
		<figcaption class="sr">
			An ink drawing of a hanging split-flap departures board with two rows: York due at 10:15 and Hull due at 10:40, each with a pink plus five button beside it.
			Press a train's button: that train becomes five minutes later, its due time is calculated again, and only its four time flaps turn over to the new time,
			washed in yellow. The other train's row does not move. Escape puts both trains back on time.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.departures {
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

			.frame {
				fill: var(--wood);
			}

			.face {
				fill: color-mix(in oklch, var(--ink) 78%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.card {
				fill: var(--figure-sheet);
			}

			.glyph {
				font-family: ui-monospace, 'SFMono-Regular', monospace;
				font-size: 33px;
				font-weight: 800;
				text-anchor: middle;
				fill: var(--ink);
			}

			.colon {
				font-family: ui-monospace, 'SFMono-Regular', monospace;
				font-size: 34px;
				font-weight: 800;
				text-anchor: middle;
				fill: var(--paper);

				html.dark & {
					fill: var(--ink);
				}
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.85;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					opacity: 1;
				}
			}

			.wash + .due .card {
				fill: color-mix(in srgb, var(--yellow) 45%, var(--cream));
			}

			html.dark .wash + .due :is(.glyph, .ink) {
				fill: var(--on-accent);
			}

			html.dark .wash + .due .hatch {
				stroke: var(--on-accent);
			}

			.flap {
				transform-box: view-box;
			}

			.due[data-beat='odd'] .flap {
				animation: turn-a 460ms calc(var(--i) * 60ms) cubic-bezier(0.4, 0, 0.6, 1) both;
			}

			.due[data-beat='even'] .flap {
				animation: turn-b 460ms calc(var(--i) * 60ms) cubic-bezier(0.4, 0, 0.6, 1) both;
			}

			@keyframes turn-a {
				0% {
					transform: scaleY(1);
				}

				45% {
					transform: scaleY(0.04);
				}

				100% {
					transform: scaleY(1);
				}
			}

			@keyframes turn-b {
				0% {
					transform: scaleY(1);
				}

				45% {
					transform: scaleY(0.04);
				}

				100% {
					transform: scaleY(1);
				}
			}

			.button {
				cursor: pointer;
				outline: none;
				transform-box: fill-box;
				transition: transform 90ms ease-out;
			}

			.button:active {
				transform: translateY(4px);
			}

			.button:focus-visible .button-top {
				stroke: var(--ink);
				stroke-dasharray: 4 4;
				stroke-width: 1.5;
			}

			.button-top {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			.button-side {
				fill: color-mix(in srgb, var(--pink) 45%, var(--ink));
			}

			.press {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 24px;
				font-weight: 800;
				text-anchor: middle;
				fill: var(--on-accent);
			}

			html.dark .button .ink {
				fill: var(--on-accent);
			}

			.pencil-ink {
				fill: var(--pencil);
				transition: opacity 240ms ease-out;
			}

			.scene[data-last]:not([data-last='']) .hint {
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
