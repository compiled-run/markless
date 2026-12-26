// A board and the spirit level on it: lift the board and the bubble slides to the high end; push the bubble and it slides back to where the tilt puts it.
import { computed, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { bubbleAt, clampTilt, degrees, describeTilt, lifted, pulled, shownAt, SLIPPED, START, STEPS } from './model.ts';
import { art } from './level.art.ts';

// A step of 0 puts the board back to its start.
const BOARD_KEYS = new Map([
	['ArrowUp', 1],
	['ArrowRight', 1],
	['ArrowDown', -1],
	['ArrowLeft', -1],
	['Escape', 0],
]);
const BUBBLE_KEYS = new Map([
	['ArrowLeft', -60],
	['ArrowRight', 60],
]);

export default function LevelAnatomy() @{
	let tilt = state<number>(START);
	let mode = state('rest');
	let pull = state(0);
	let fromY = state(0);
	let fromX = state(0);
	let fromTilt = state(0);
	let scale = state(1);
	let said = state('');
	const bubble = computed(() => bubbleAt(tilt));
	const gap = computed(() => art.gaps[tilt]?.gap ?? '');
	const cross = computed(() => art.gaps[tilt]?.gapCross ?? '');
	const deg = computed(() => degrees(tilt));
	const turned = computed(() => '--tilt:' + -deg + 'deg');
	function lift(next: number) {
		if (next === tilt) return;
		tilt = next;
		said = describeTilt(next);
	}
	function letGo() {
		if (mode === 'bubble') said = SLIPPED;
		mode = 'idle';
		pull = 0;
	}

	<figure class="anatomy spirit">
		<svg class="scene" data-mode={mode} viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A board with a spirit level on it">
			<g aria-hidden="true">
				<path class="ground-hatch" d={art.ground.hatch} />
				<path class="ink" d={art.ground.ink} />
				<path class="gap" d={gap} />
				<path class="gap" d={cross} />
				<text class="tilt" x={art.label.x} y={art.label.y}>tilt <tspan class="num">{deg}°</tspan></text>
			</g>
			<g class="turn" style={turned}>
				<g
					class="board"
					tabindex="0"
					role="slider"
					aria-label="Lift the board"
					aria-valuenow={tilt}
					aria-valuemin={0}
					aria-valuemax={STEPS}
					aria-valuetext={deg + ' degrees'}
					onPointerDown={(event) => {
						capture(event);
						mode = 'board';
						fromY = event.clientY;
						fromTilt = tilt;
					}}
					onPointerMove={(event) => {
						if (mode === 'board') lift(lifted(fromTilt, fromY, event.clientY));
					}}
					onPointerUp={letGo}
					onPointerCancel={letGo}
					onTouchMove={(event) => event.preventDefault()}
					onKeyDown={(event) => {
						if (event.key !== 'ArrowUp' && event.key !== 'ArrowRight' && event.key !== 'ArrowDown' && event.key !== 'ArrowLeft' && event.key !== 'Escape') return;
						event.preventDefault();
						const step = BOARD_KEYS.get(event.key) ?? 0;
						lift(step === 0 ? START : clampTilt(tilt + step));
						mode = 'idle';
					}}
				>
					<path class="wood" d={art.board.paper} />
					<path class="hatch" d={art.board.shade} />
					<path class="grip" d={art.board.grip} />
					<path class="ink" d={art.board.ink} />
					<path class="ink grip-ink" d={art.board.ridges} />
					<path class="pencil-ink hint" d={art.hint} />
				</g>
				<g class="level" aria-hidden="true">
					<path class="metal" d={art.level.paper} />
					<path class="caps" d={art.level.caps} />
					<path class="hatch" d={art.level.capHatch} />
					<path class="hatch" d={art.level.shade} />
					<path class="window" d={art.level.window} />
					<path class="vial" d={art.level.vial} />
					<path class="ink" d={art.level.ink} />
				</g>
				<g
					class="bubble"
					data-held={mode === 'bubble' ? 'yes' : 'no'}
					style={'--at:' + shownAt(bubble, pull) + 'px'}
					tabindex="0"
					role="button"
					aria-label="The bubble. Push it with the arrow keys and let go"
					onPointerDown={(event) => {
						capture(event);
						const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
						scale = box && box.width > 0 ? art.width / box.width : 1;
						mode = 'bubble';
						fromX = event.clientX;
					}}
					onPointerMove={(event) => {
						if (mode === 'bubble') pull = pulled((event.clientX - fromX) * scale);
					}}
					onPointerUp={letGo}
					onPointerCancel={letGo}
					onTouchMove={(event) => event.preventDefault()}
					onKeyDown={(event) => {
						if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
						event.preventDefault();
						pull = pulled(BUBBLE_KEYS.get(event.key) ?? 0);
						mode = 'bubble';
					}}
					onKeyUp={(event) => {
						if (mode === 'bubble' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) letGo();
					}}
				>
					<path class="bubble-paper" d={art.bubble.paper} />
					<path class="wash" d={art.bubble.wash} />
					<path class="ink" d={art.bubble.ink} />
				</g>
				<path class="ink marks" d={art.level.marks} />
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a wooden board lying on the ground with a spirit level standing on it. The right end of the board is lifted, and the bubble in the level's
			window sits toward that high end. Drag the board's pink end up or down, or focus it and use the arrow keys: the board tilts and the bubble slides to
			match. Grab the bubble and push it to the middle: when you let go it slides back, because where it sits is worked out from the tilt.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.spirit {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
				touch-action: pan-y;
			}

			.turn {
				transform-box: view-box;
				transform-origin: 0 0;
				transform: translate(40px, 160px) rotate(var(--tilt));
			}

			.board {
				cursor: ns-resize;
				outline: none;
				touch-action: none;
			}

			.board:focus-visible .wood {
				stroke: var(--ink);
				stroke-dasharray: 4 4;
				stroke-width: 1.5;
			}

			.bubble {
				cursor: grab;
				outline: none;
				touch-action: none;
				transform: translateX(var(--at));
				transition: transform 620ms cubic-bezier(0.25, 1.35, 0.45, 1);
			}

			.bubble[data-held='yes'] {
				cursor: grabbing;
				transition: transform 60ms linear;
			}

			.bubble:focus-visible .bubble-paper {
				stroke: var(--ink);
				stroke-dasharray: 3 3;
				stroke-width: 1.2;
			}

			.ink {
				fill: var(--ink);
			}

			.hatch,
			.ground-hatch,
			.gap {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.5;
			}

			.ground-hatch {
				opacity: 0.3;
			}

			.gap {
				stroke: var(--figure-hatch);
				opacity: 0.55;

				html.dark & {
					opacity: 1;
				}
			}

			.wood {
				fill: var(--wood);
			}

			.metal {
				fill: var(--figure-sheet);
			}

			.caps {
				fill: color-mix(in oklch, var(--ink) 30%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.window {
				fill: color-mix(in oklch, var(--ink) 18%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.vial {
				fill: color-mix(in oklch, var(--green-soft) 80%, var(--cream));
			}

			.bubble-paper {
				fill: color-mix(in oklch, var(--cream) 40%, white);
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

			html.dark :is(.bubble .ink, .marks) {
				fill: var(--on-accent);
			}

			.grip {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			html.dark .grip-ink {
				fill: var(--on-accent);
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.hint {
				transition: opacity 240ms ease-out;
			}

			.scene:not([data-mode='rest']) .hint {
				opacity: 0;
			}

			.tilt {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 22px;
				fill: var(--ink);
			}

			.num {
				font-weight: 800;
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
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
