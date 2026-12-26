// A table lamp, a mug and its shadow: slide the lamp and the shadow swings to the other side; press the shadow and there is nothing to hold, only the lamp answers.
import { computed, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { clampStop, describeLamp, moved, NOTHING_TO_HOLD, START, STOPS } from './model.ts';
import { art } from './lamp.art.ts';

export default function LampAnatomy() @{
	let stop = state<number>(START);
	let mode = state('rest');
	let beat = state('rest');
	let fromX = state(0);
	let fromStop = state(0);
	let scale = state(1);
	let said = state('');
	const cast = computed(() => art.cast[stop] ?? art.cast[START]);
	const place = computed(() => '--x:' + (cast?.at[0] ?? 0) + 'px;--y:' + (cast?.at[1] ?? 0) + 'px');
	function slide(next: number) {
		if (next === stop) return;
		stop = next;
		said = describeLamp(next);
	}
	function poke() {
		mode = 'idle';
		beat = beat === 'odd' ? 'even' : 'odd';
		said = NOTHING_TO_HOLD;
	}

	<figure class="anatomy lamp-figure">
		<svg class="scene" data-mode={mode} data-beat={beat} viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A table lamp, a mug and the mug's shadow">
			<g
				class="shadow"
				tabindex="0"
				role="button"
				aria-label="The mug's shadow"
				onPointerDown={poke}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					poke();
				}}
			>
				<path class="shade" d={cast?.shade ?? ''} />
				<path class="hatch" d={cast?.hatch ?? ''} />
				<path class="hatch cross" d={cast?.cross ?? ''} />
				<path class="ink" d={cast?.edge ?? ''} />
			</g>
			<g
				class="lamp"
				style={place}
				tabindex="0"
				role="slider"
				aria-label="Slide the lamp"
				aria-valuenow={stop}
				aria-valuemin={0}
				aria-valuemax={STOPS.length - 1}
				onPointerDown={(event) => {
					capture(event);
					const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
					scale = box && box.width > 0 ? art.width / box.width : 1;
					mode = 'lamp';
					fromX = event.clientX;
					fromStop = stop;
				}}
				onPointerMove={(event) => {
					if (mode === 'lamp') slide(moved(fromStop, fromX * scale, event.clientX * scale));
				}}
				onPointerUp={() => {
					mode = 'idle';
				}}
				onPointerCancel={() => {
					mode = 'idle';
				}}
				onTouchMove={(event) => event.preventDefault()}
				onKeyDown={(event) => {
					if (event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowLeft' && event.key !== 'ArrowDown' && event.key !== 'Escape') return;
					event.preventDefault();
					if (event.key === 'Escape') slide(START);
					else slide(clampStop(stop + (event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1)));
					mode = 'idle';
				}}
			>
				<path class="halo" d={art.lamp.halo} />
				<path class="metal" d={art.lamp.base} />
				<path class="metal" d={art.lamp.plinth} />
				<path class="grip" d={art.lamp.grip} />
				<path class="metal" d={art.lamp.pole} />
				<path class="glow" d={art.lamp.glow} />
				<path class="cloth" d={art.lamp.shade} />
				<path class="hatch" d={art.lamp.shadeHatch} />
				<path class="ink" d={art.lamp.ink} />
				<path class="pencil-ink hint" d={art.hint} />
			</g>
			<g class="mug" aria-hidden="true">
				<path class="china" d={art.mug.handle} />
				<path class="china" d={art.mug.body} />
				<path class="hatch" d={art.mug.shade} />
				<path class="china" d={art.mug.rim} />
				<path class="tea" d={art.mug.tea} />
				<path class="hatch" d={art.mug.teaHatch} />
				<path class="ink" d={art.mug.ink} />
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a table lamp standing behind a mug, a little to its left, and the mug's shadow falling to the right across the table. Drag the lamp
			left or right, or focus it and use the arrow keys: the shadow swings to the other side of the mug, long when the lamp is far and short when it is near.
			Press the shadow and nothing happens to it: it has nothing to hold, and only the lamp answers.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.lamp-figure {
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

			.lamp {
				cursor: ew-resize;
				outline: none;
				touch-action: none;
				transform: translate(var(--x), var(--y));
				transition: transform 160ms ease-out;
			}

			.lamp:focus-visible .grip {
				stroke: var(--ink);
				stroke-dasharray: 4 4;
				stroke-width: 1.5;
			}

			.shadow {
				outline: none;
			}

			.shadow:focus-visible .shade {
				stroke: var(--ink);
				stroke-dasharray: 4 4;
				stroke-width: 1.2;
			}

			.ink {
				fill: var(--ink);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.5;
			}

			.shadow .hatch {
				opacity: 0.75;

				html.dark & {
					opacity: 0.55;
				}
			}

			.shadow .cross {
				opacity: 0.9;
			}

			.shade {
				fill: var(--figure-shade);

				html.dark & {
					fill: color-mix(in oklch, var(--ink) 10%, transparent);
				}
			}

			.shadow .ink {
				opacity: 0.6;
			}

			.china,
			.metal {
				fill: var(--figure-sheet);
			}

			.tea {
				fill: var(--figure-kraft);
			}

			.cloth {
				fill: color-mix(in oklch, var(--cream) 55%, white);

				html.dark & {
					fill: var(--raised);
				}
			}

			.glow {
				fill: var(--yellow);
				opacity: 0.75;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.grip {
				fill: color-mix(in srgb, var(--pink) 60%, var(--cream));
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

			.halo {
				fill: var(--pink);
				opacity: 0;
				transform-box: fill-box;
				transform-origin: 50% 50%;
			}

			.scene[data-beat='odd'] .halo {
				animation: answer-a 700ms ease-out;
			}

			.scene[data-beat='even'] .halo {
				animation: answer-b 700ms ease-out;
			}

			@keyframes answer-a {
				0% {
					opacity: 0;
					transform: scale(0.7);
				}

				30% {
					opacity: 1;
				}

				100% {
					opacity: 0;
					transform: scale(1.15);
				}
			}

			@keyframes answer-b {
				0% {
					opacity: 0;
					transform: scale(0.7);
				}

				30% {
					opacity: 1;
				}

				100% {
					opacity: 0;
					transform: scale(1.15);
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
					animation: none !important;
					transition: none !important;
				}

				.scene:not([data-beat='rest']) .halo {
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
