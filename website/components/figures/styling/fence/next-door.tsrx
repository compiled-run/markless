// The neighbour's garden, a component in its own file: its lawn rule reads --sky from the element around it, and the yard's .lawn rule never reaches it.
import { art } from './fence.art.ts';

const garden = art.nextDoor;

export default function NextDoor() @{
	<div class="next-door">
		<svg viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
			<path class="lawn" d={garden.lawn} />
			<path class="stripes" d={garden.stripes} />
			<path class="blades" d={garden.tufts} />
			<path class="hedge" d={garden.hedge.fill} />
			<path class="tone" d={garden.hedge.tone} />
			<path class="ink" d={garden.hedge.ink} />
			<path class="ink" d={garden.edge} />
			<path class="tone" d={garden.chair.shade} />
			<path class="canvas" d={garden.chair.canvas} />
			<path class="ink" d={garden.chair.ink} />
			<path class="clay" d={garden.pot.clay} />
			<path class="ink" d={garden.pot.ink} />
			<path class="tone" d={garden.stake.shade} />
			<path class="tag" d={garden.stake.paper} />
			<path class="stick" d={garden.stake.wood} />
			<path class="ink" d={garden.stake.ink} />
			<text class="name" x={garden.stake.x} y={garden.stake.y}>.lawn</text>
			<path class="tag" d={garden.tab.paper} />
			<path class="tab-ink" d={garden.tab.ink} />
			<text class="name" x={garden.tab.x} y={garden.tab.y}>next-door.tsrx</text>
		</svg>
		<style>
			.next-door {
				--dusk: color-mix(in oklch, var(--highlight) 70%, var(--figure-ring));
				position: absolute;
				inset: 0;
				pointer-events: none;
			}

			svg {
				display: block;
				width: 100%;
				height: 100%;
			}

			.lawn {
				fill: color-mix(in oklch, color-mix(in oklch, var(--green-soft) 75%, var(--cream)), var(--dusk) calc(var(--sky, 0) * 55%));
			}

			.hedge {
				fill: color-mix(in oklch, color-mix(in oklch, var(--green-soft), var(--figure-ok) 25%), var(--dusk) calc(var(--sky, 0) * 45%));
			}

			.stripes {
				fill: var(--cream);
				opacity: 0.4;
			}

			.canvas {
				fill: color-mix(in oklch, var(--green-soft) 25%, var(--cream));
			}

			.clay {
				fill: color-mix(in oklch, var(--figure-ring) 40%, var(--cream));
			}

			.tag {
				fill: var(--figure-sheet);
			}

			.stick {
				fill: var(--wood);
			}

			.ink,
			.tab-ink {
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

			.name {
				fill: var(--ink);
				font: 700 10px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			html.dark .next-door .ink {
				fill: var(--on-accent);
			}

			html.dark .next-door :is(.tone, .blades) {
				stroke: var(--on-accent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.lawn,
				.hedge {
					transition: fill 160ms ease-out;
				}
			}
		</style>
	</div>
}
