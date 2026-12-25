// Your garden and the one next door: the sprinkler's .lawn rule wets only this file's lawn, and --sky set here reaches the neighbour's file through the fence.
import { state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { clampSky, describeSky, describeSprinkler, dragged, shownSky, SKY_STEP } from './model.ts';
import NextDoor from './next-door.tsrx';
import { art } from './fence.art.ts';

const VIEW = '0 0 ' + art.width + ' ' + art.height;
const SUN_PATH = '--x0:' + art.sun.from[0] + 'px;--y0:' + art.sun.from[1] + 'px;--dx:' + art.sun.travel[0] + 'px;--dy:' + art.sun.travel[1] + 'px';

export default function FenceAnatomy() @{
	let sky = state(0);
	let isOn = state(false);
	let isHeld = state(false);
	let fromSky = state(0);
	let fromX = state(0);
	let fromY = state(0);
	let scale = state(1);
	let said = state('');

	function lower(next: number) {
		const before = sky;
		sky = clampSky(next);
		if (sky !== before) said = describeSky(sky);
	}
	function turn() {
		isOn = !isOn;
		said = describeSprinkler(isOn);
	}
	function letGo() {
		isHeld = false;
	}

	<figure
		class="anatomy fence"
		data-sprinkler={isOn ? 'on' : 'off'}
		data-held={isHeld ? 'yes' : 'no'}
		style={'--sky:' + sky}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			sky = 0;
			isOn = false;
			said = 'Back to noon, with the sprinkler off.';
		}}
	>
		<div class="scene" role="group" aria-label="Your garden and the garden next door, split by a fence">
			<svg class="sky" viewBox={VIEW} aria-hidden="true">
				<path class="air" d={art.sky.paper} />
				<path class="pencil" d={art.sky.guides} />
				<path class="pencil" d={art.sky.path} />
			</svg>
			<svg class="sky-sun" viewBox={VIEW}>
				<g
					class="sun"
					style={SUN_PATH}
					tabindex="0"
					role="slider"
					aria-label="The sun. Drag it down the sky"
					aria-valuemin={0}
					aria-valuemax={1}
					aria-valuenow={sky}
					aria-valuetext={'--sky ' + shownSky(sky)}
					onPointerDown={(event) => {
						capture(event);
						const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
						scale = box && box.width > 0 ? art.designWidth / box.width : 1;
						fromX = event.clientX;
						fromY = event.clientY;
						fromSky = sky;
						isHeld = true;
					}}
					onPointerMove={(event) => {
						if (isHeld) lower(dragged(fromSky, (event.clientX - fromX) * scale, (event.clientY - fromY) * scale));
					}}
					onPointerUp={letGo}
					onPointerCancel={letGo}
					onKeyDown={(event) => {
						if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
						event.preventDefault();
						lower(sky + (event.key === 'ArrowDown' || event.key === 'ArrowRight' ? SKY_STEP : -SKY_STEP));
					}}
				>
					<path class="hit" d={art.sun.hit} />
					<path class="sun-disc" d={art.sun.disc} />
					<path class="ink on-sun" d={art.sun.ink} />
					<path class="ink" d={art.sun.rays} />
					<text class="label" x={art.sun.label[0]} y={art.sun.label[1]}>
						--sky <tspan class="value">{shownSky(sky)}</tspan>
					</text>
				</g>
			</svg>
			<div class="plot">
				<NextDoor />
			</div>
			<svg class="yard" viewBox={VIEW}>
				<g aria-hidden="true">
					<path class="hedge" d={art.yard.hedge.fill} />
					<path class="tone" d={art.yard.hedge.tone} />
					<path class="ink on-lawn" d={art.yard.hedge.ink} />
					<path class="lawn" d={art.yard.lawn} />
					<path class="blades" d={art.yard.tufts} />
					<path class="puddles" d={art.yard.wet.puddles} />
					<path class="ink on-lawn glints" d={art.yard.wet.glints} />
					<path class="tone" d={art.fence.shade} />
					<path class="tone" d={art.yard.stake.shade} />
					<path class="tag" d={art.yard.stake.paper} />
					<path class="stick" d={art.yard.stake.wood} />
					<path class="ink on-lawn" d={art.yard.stake.ink} />
					<text class="name" x={art.yard.stake.x} y={art.yard.stake.y}>.lawn</text>
					<path class="boards" d={art.fence.paper} />
					<path class="tone" d={art.fence.grain} />
					<path class="soaked" d={art.fence.wet} />
					<path class="posts" d={art.fence.posts} />
					<path class="seams" d={art.fence.boards} />
					<path class="ink" d={art.fence.ink} />
					<path class="spray" d={art.spray.arcs} />
					<path class="ink splash" d={art.spray.splash} />
					<path class="tag" d={art.yard.tab.paper} />
					<path class="ink" d={art.yard.tab.ink} />
					<text class="name" x={art.yard.tab.x} y={art.yard.tab.y}>yard.tsrx</text>
					<path class="ink on-lawn" d={art.sprinkler.hose} />
					<path class="tone" d={art.sprinkler.shadow} />
				</g>
				<g
					class="sprinkler"
					tabindex="0"
					role="button"
					aria-label="The sprinkler"
					aria-pressed={isOn ? 'true' : 'false'}
					onClick={turn}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						turn();
					}}
				>
					<path class="hit" d={art.sprinkler.hit} />
					<path class="metal" d={art.sprinkler.fill} />
					<path class="press" d={art.sprinkler.wash} />
					<path class="ink on-press" d={art.sprinkler.ink} />
				</g>
			</svg>
		</div>
		<figcaption class="sr">
			An ink drawing of two back gardens seen from above, split by a wooden fence. On your side, in the file yard.tsrx, a sprinkler sits on a plain lawn with a plant label reading .lawn. Next door, in the
			file next-door.tsrx, a lawn mown in stripes has a deckchair and its own .lawn label. Press the sprinkler: your .lawn rule wets your lawn up to the fence and the lawn next door stays dry. Drag the sun
			down the sky, or focus it and use the arrow keys: it changes --sky, and both lawns turn orange together.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.fence {
				--water: color-mix(in oklch, var(--purple) 45%, var(--green-soft));
				--dusk: color-mix(in oklch, var(--highlight) 70%, var(--figure-ring));
				--warm: calc(var(--sky) * 55%);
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

			.sky-sun,
			.plot,
			.yard {
				position: absolute;
				inset: 0;
				height: 100%;
				pointer-events: none;
			}

			.sun,
			.sprinkler {
				pointer-events: all;
				outline: none;
			}

			.sun {
				cursor: grab;
				touch-action: none;
				transform: translate(calc(var(--x0) + var(--sky) * var(--dx)), calc(var(--y0) + var(--sky) * var(--dy)));
			}

			.fence[data-held='yes'] .sun {
				cursor: grabbing;
			}

			.sprinkler {
				cursor: pointer;
			}

			.hit {
				fill: transparent;
			}

			.sun:focus-visible .hit,
			.sprinkler:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 1;
				stroke-dasharray: 3 3;
			}

			.air {
				fill: color-mix(in srgb, color-mix(in srgb, var(--water) 45%, var(--cream)), color-mix(in srgb, var(--dusk) 55%, var(--cream)) calc(var(--sky) * 100%));
			}

			.sun-disc {
				fill: color-mix(in oklch, var(--yellow), var(--highlight) calc(var(--sky) * 100%));
			}

			.lawn {
				fill: color-mix(in oklch, color-mix(in oklch, var(--green-soft) 75%, var(--cream)), var(--dusk) var(--warm));
			}

			.fence[data-sprinkler='on'] .lawn {
				fill: color-mix(in oklch, color-mix(in oklch, var(--green-soft) 80%, var(--water)), var(--dusk) var(--warm));
			}

			.hedge {
				fill: color-mix(in oklch, color-mix(in oklch, var(--green-soft), var(--figure-ok) 25%), var(--dusk) calc(var(--sky) * 45%));
			}

			.puddles {
				fill: color-mix(in srgb, var(--water) 70%, var(--cream));
			}

			.puddles,
			.glints,
			.spray,
			.splash,
			.soaked {
				opacity: 0;
			}

			.fence[data-sprinkler='on'] :is(.puddles, .glints, .spray, .splash, .soaked) {
				opacity: 1;
			}

			.spray {
				fill: none;
				stroke: var(--water);
				stroke-width: 1.6;
				stroke-linecap: round;
				stroke-dasharray: 0.5 3.5;
			}

			.boards,
			.posts,
			.stick {
				fill: var(--wood);
			}

			.seams {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				opacity: 0.7;
			}

			.soaked {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
			}

			.tag {
				fill: var(--figure-sheet);
			}

			.metal {
				fill: var(--figure-sheet);
			}

			.press {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			.ink {
				fill: var(--ink);
			}

			.tone,
			.blades {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.name,
			.label {
				fill: var(--ink);
				font: 700 10px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.label {
				text-anchor: end;
				font-weight: 400;
			}

			.value {
				font-weight: 800;
			}

			html.dark .fence :is(.on-lawn, .on-press, .on-sun) {
				fill: var(--on-accent);
			}

			html.dark .fence .blades {
				stroke: var(--on-accent);
			}

			html.dark .fence .air {
				fill: var(--figure-sheet);
			}

			@media (prefers-reduced-motion: no-preference) {
				:is(.lawn, .air, .hedge, .sun-disc) {
					transition: fill 160ms ease-out;
				}

				:is(.puddles, .glints, .spray, .splash, .soaked) {
					transition: opacity 180ms ease-out;
				}

				.fence[data-held='no'] .sun {
					transition: transform 160ms ease-out;
				}

				.fence[data-sprinkler='on'] .spray {
					animation: fence-spray 420ms linear infinite;
				}

				.sprinkler:active .press {
					translate: 0 1px;
				}
			}

			@keyframes fence-spray {
				to {
					stroke-dashoffset: -4;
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
