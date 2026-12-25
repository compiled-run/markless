// A snow globe: shaking it raises --snow, which Santa's file reads too, while this file's .roof rule paints only the maker's own house.
import { element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { clampSnow, describeSnow, shaken, shownSnow, SHAKE } from './model.ts';
import { handFor } from './shake.ts';
import Santa from './santa.tsrx';
import { art } from './snow-globe.art.ts';

const VIEW = '0 0 ' + art.width + ' ' + art.height;

export default function SnowGlobeAnatomy() @{
	let snow = state(0);
	let isHeld = state(false);
	let said = state('');
	const body = element<HTMLDivElement>();
	const flakeEls = element<SVGCircleElement[]>();

	function hand() {
		return body ? handFor(body, art.bowl, art.flakes, () => flakeEls ?? []) : undefined;
	}
	function settle(next: number) {
		snow = clampSnow(next);
		said = describeSnow(snow);
	}

	<figure
		class="anatomy snow-globe"
		data-held={isHeld ? 'yes' : 'no'}
		style={'--snow:' + snow}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			settle(0);
		}}
	>
		<div
			class="scene"
			onPointerMove={(event) => hand()?.drag(event.clientX)}
			onPointerUp={() => {
				const moved = hand()?.release();
				if (moved === undefined || !isHeld) return;
				isHeld = false;
				if (moved < 6) hand()?.knock(snow * 10 % 2 ? -1 : 1);
				settle(moved < 6 ? snow + SHAKE : shaken(snow, moved));
			}}
			onPointerCancel={() => {
				hand()?.release();
				isHeld = false;
			}}
		>
			<svg class="shelf" viewBox={VIEW} aria-hidden="true">
				<path class="tone" d={art.base.shadow} />
				<path class="ink" d={art.base.shelf} />
			</svg>
			<div
				el={body}
				class="globe"
				tabindex="0"
				role="button"
				aria-label="The snow globe. Drag it side to side, or press Space or an arrow key, to shake it"
				onPointerDown={(event) => {
					capture(event);
					const box = event.currentTarget instanceof HTMLElement ? event.currentTarget.getBoundingClientRect() : undefined;
					hand()?.grab(event.clientX, box && box.width > 0 ? art.width / box.width : 1);
					isHeld = true;
				}}
				onKeyDown={(event) => {
					if (event.key !== ' ' && event.key !== 'Enter' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
					event.preventDefault();
					hand()?.knock(event.key === 'ArrowLeft' || snow * 10 % 2 ? -1 : 1);
					settle(snow + SHAKE);
				}}
			>
				<svg class="inside" viewBox={VIEW} aria-hidden="true">
					<path class="water" d={art.glass.water} />
					<path class="snowfield" d={art.maker.hill} />
					<path class="ink on-snow" d={art.maker.hillInk} />
					<path class="tone on-snow" d={art.maker.hillTone} />
					<path class="tree" d={art.maker.tree} />
					<path class="tone" d={art.maker.treeTone} />
					<path class="walls" d={art.maker.walls} />
					<path class="tone" d={art.maker.wallTone} />
					<path class="walls" d={art.maker.chimney} />
					<path class="roof" d={art.maker.roof} />
					<path class="ink" d={art.maker.ink} />
					<path class="drift-edge" d={art.maker.caps} />
					<path class="drift" d={art.maker.caps} />
				</svg>
				<div class="set">
					<Santa />
				</div>
				<svg class="front" viewBox={VIEW} aria-hidden="true">
					<g class="flakes">
						@for (const flake of art.flakes; key flake.id) {
							<circle el={flakeEls} class="flake" cx={flake.x} cy={flake.y} r={flake.r} />
						}
					</g>
					<path class="ink" d={art.glass.ink} />
					<path class="glint" d={art.glass.glints} />
					<path class="wood" d={art.base.wood} />
					<path class="tone" d={art.base.grain} />
					<path class="ink" d={art.base.ink} />
					<path class="tag" d={art.base.plaque} />
					<path class="ink" d={art.base.plaqueInk} />
					<text class="name" x={art.base.name[0]} y={art.base.name[1]}>globe.tsrx</text>
					<text class="label" x={art.base.snowLabel[0]} y={art.base.snowLabel[1]}>
						--snow <tspan class="value">{shownSnow(snow)}</tspan>
					</text>
				</svg>
			</div>
			<svg class="tags" viewBox={VIEW} aria-hidden="true">
				<path class="pencil" d={art.tag.lead} />
				<path class="pencil" d={art.santa.tag.lead} />
				<path class="tag" d={art.tag.paper} />
				<path class="ink" d={art.tag.ink} />
				<text class="name" x={art.tag.x} y={art.tag.y}>.roof</text>
				<path class="tag" d={art.santa.tag.paper} />
				<path class="ink" d={art.santa.tag.ink} />
				<text class="name" x={art.santa.tag.x} y={art.santa.tag.y}>.roof</text>
				<path class="ink" d={art.tag.dot} />
				<path class="ink" d={art.santa.tag.dot} />
			</svg>
		</div>
		<figcaption class="sr">
			An ink drawing of a snow globe on a shelf, its base plaque reading globe.tsrx. Inside stand the maker's cottage, whose roof is painted blue, and a fir tree. Glued in beside them is Santa,
			in his red suit with a sack over his shoulder, and his little wooden workshop, on their own round stand labelled santa.tsrx. Both roofs carry the class .roof, but only the cottage roof is
			blue. Drag the globe side to side, or focus it and press Space or an arrow key, to shake it: the flakes swirl and fall, --snow goes up, and snow settles on everything, Santa and his workshop
			too.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.snow-globe {
				--water: color-mix(in oklch, var(--purple) 45%, var(--green-soft));
				--snowy: color-mix(in oklch, var(--cream) 30%, white);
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

			.globe,
			.set,
			.front,
			.inside,
			.tags {
				position: absolute;
				inset: 0;
			}

			.set,
			.front,
			.inside,
			.tags {
				pointer-events: none;
			}

			.globe {
				transform-origin: 50% 94%;
				cursor: grab;
				touch-action: pan-y;
				outline: none;
			}

			.snow-globe[data-held='yes'] .globe {
				cursor: grabbing;
			}

			.globe:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: -4px;
				border-radius: 12px;
			}

			.water {
				fill: color-mix(in srgb, var(--water) 22%, var(--cream));
			}

			.snowfield {
				fill: var(--snowy);
			}

			.walls {
				fill: var(--figure-sheet);
			}

			.roof {
				fill: color-mix(in srgb, color-mix(in oklch, var(--purple) 55%, var(--green-soft)) 85%, var(--cream));
			}

			.tree {
				fill: color-mix(in oklch, var(--green-soft) 80%, var(--figure-ok));
			}

			.wood {
				fill: var(--wood);
			}

			.tag {
				fill: var(--figure-sheet);
			}

			.ink {
				fill: var(--ink);
			}

			.glint {
				fill: var(--figure-sheet);
			}

			.tone {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.6;
				stroke-dasharray: 1.4 1.6;
			}

			.name,
			.label {
				fill: var(--ink);
				font: 700 10px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.label {
				font-weight: 400;
			}

			.value {
				font-weight: 800;
			}

			.drift,
			.drift-edge {
				fill: none;
				stroke-linecap: round;
				stroke-linejoin: round;
			}

			.drift {
				stroke: var(--snowy);
				stroke-width: calc(var(--snow) * 4px);
			}

			.drift-edge {
				stroke: var(--ink);
				stroke-width: calc(var(--snow) * 5.2px);
			}

			.flake {
				fill: var(--snowy);
				stroke: var(--ink);
				stroke-width: 0.25;
				opacity: 0;
			}

			html.dark .snow-globe :is(.water) {
				fill: var(--figure-sheet);
			}

			html.dark .snow-globe .on-snow {
				fill: var(--on-accent);
				stroke: var(--on-accent);
			}

			html.dark .snow-globe .tone.on-snow {
				fill: none;
			}

			@media (prefers-reduced-motion: no-preference) {
				.drift,
				.drift-edge {
					transition: stroke-width 2.4s cubic-bezier(0.55, 0, 0.75, 0.6) 0.3s;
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
