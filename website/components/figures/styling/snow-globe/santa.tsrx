// Santa's set, a component in its own file: its .roof rule keeps the workshop's bare wood, and its snow reads --snow from the globe around it.
import { art } from './snow-globe.art.ts';

const set = art.santa;

export default function Santa() @{
	<div class="santa-set">
		<svg viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
			<path class="stand" d={set.rim} />
			<path class="stand-top" d={set.stand} />
			<path class="ink" d={set.standInk} />
			<text class="name" x={set.name[0]} y={set.name[1]}>santa.tsrx</text>
			<path class="hut" d={set.hut} />
			<path class="roof" d={set.roof} />
			<path class="tone" d={set.planks} />
			<path class="ink" d={set.hutInk} />
			<path class="holly" d={set.wreath} />
			<path class="ink" d={set.wreathInk} />
			<path class="sack" d={set.sack} />
			<path class="tone" d={set.sackTone} />
			<path class="ink" d={set.sackInk} />
			<path class="suit" d={set.suit} />
			<path class="face" d={set.face} />
			<path class="beard" d={set.white} />
			<path class="boots" d={set.dark} />
			<path class="gold" d={set.buckle} />
			<path class="ink on-suit" d={set.bodyInk} />
			<path class="drift-edge" d={set.caps} />
			<path class="drift" d={set.caps} />
		</svg>
		<style>
			.santa-set {
				position: absolute;
				inset: 0;
				pointer-events: none;
			}

			svg {
				display: block;
				width: 100%;
				height: 100%;
			}

			.roof,
			.hut,
			.stand {
				fill: var(--wood);
			}

			.stand-top,
			.sack {
				fill: var(--figure-kraft);
			}

			.suit {
				fill: color-mix(in oklch, var(--figure-error) 80%, var(--cream));
			}

			.beard {
				fill: color-mix(in oklch, var(--cream) 30%, white);
			}

			.face {
				fill: color-mix(in oklch, var(--yellow) 15%, var(--cream));
			}

			.boots {
				fill: var(--on-accent);
			}

			.gold {
				fill: var(--yellow);
			}

			.holly {
				fill: color-mix(in oklch, var(--green-soft) 70%, var(--figure-ok));
			}

			.ink {
				fill: var(--ink);
			}

			.tone {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.4;
				opacity: 0.6;
			}

			.name {
				fill: var(--ink);
				font: 700 9px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.drift,
			.drift-edge {
				fill: none;
				stroke-linecap: round;
				stroke-linejoin: round;
			}

			.drift {
				stroke: color-mix(in oklch, var(--cream) 30%, white);
				stroke-width: calc(var(--snow, 0) * 4px);
			}

			.drift-edge {
				stroke: var(--ink);
				stroke-width: calc(var(--snow, 0) * 5.2px);
			}

			html.dark .santa-set .on-suit {
				fill: var(--on-accent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.drift,
				.drift-edge {
					transition: stroke-width 2.4s cubic-bezier(0.55, 0, 0.75, 0.6) 0.3s;
				}
			}
		</style>
	</div>
}
