// Letter tiles on a numbered rack, with the bag they come from; every button runs the array method it names on `tiles`.
import { computed, state } from '@markless/core';
import MethodButton from './method-button.tsrx';
import { describe, GAP, itemClass, itemStyle, type Method, press, readout, refusal, startOf, TILES } from './model.ts';
import { tiles } from './tiles.art.ts';
import INK from './tiles.ink.svg?url';

export default function TilesAnatomy() @{
	const R = tiles;
	let view = state(startOf(TILES));
	let said = state('');
	const shown = computed(() => readout(TILES, view.items));
	const full = computed(() => refusal(TILES, view, 'push') !== '');
	const empty = computed(() => view.items.length === 0);
	function act(method: Method) {
		const no = refusal(TILES, view, method);
		if (no !== '') {
			said = no;
			return;
		}
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const next = press(TILES, view, method, performance.now(), calm ? 0 : GAP);
		if (next === view) return;
		view = next;
		said = describe(TILES, view);
	}

	<figure
		class="anatomy tiles"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			view = startOf(TILES);
			said = describe(TILES, view);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + R.width + ' ' + R.height} aria-hidden="true">
			<use class="pencil" href={INK + R.pencil} />
			<use class="hole" href={INK + R.bag.mouth} />
			<use class="ink" href={INK + R.bag.mouthInk} />
			@for (const piece of R.pieces; key piece.id) {
				<g class={itemClass(view, piece.id)} style={itemStyle(view, piece.id, R.track)}>
					<use class="tile" href={INK + R.tile.fill} />
					<use class="hatch" href={INK + R.tile.shade} />
					<use class="ink" href={INK + R.tile.ink} />
					<text class="letter" x={R.tile.lx} y={R.tile.ly}>{piece.letter}</text>
				</g>
			}
			<use class="wood" href={INK + R.rack.fill} />
			<use class="hatch" href={INK + R.rack.shade} />
			<use class="ink" href={INK + R.rack.ink} />
			@for (const mark of R.index; key mark.i) {
				<text class="digit" x={mark.x} y={R.indexY}>{mark.i}</text>
			}
			<use class="sheet" href={INK + R.bag.fill} />
			<use class="hatch" href={INK + R.bag.shade} />
			<use class="ink" href={INK + R.bag.ink} />
		</svg>
		<p class="array"><code>{shown}</code></p>
		<div class="buttons" role="group" aria-label="Array methods on tiles">
			<MethodButton name="push" off={full} onPress={() => act('push')} />
			<MethodButton name="pop" off={empty} onPress={() => act('pop')} />
			<MethodButton name="reverse" onPress={() => act('reverse')} />
			<MethodButton name="sort" onPress={() => act('sort')} />
		</div>
		<figcaption class="sr">
			An ink drawing of letter tiles standing on a rack numbered from 0, spelling STOP, with a tile bag beside it. The buttons run array
			methods on tiles: push takes the next tile from the bag and stands it at the end, pop drops the last tile back in the bag,
			reverse turns the word round, and sort puts the letters in alphabetical order. Escape starts again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.tiles {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.6;
				opacity: 0.5;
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

			.sheet {
				fill: var(--figure-sheet);
			}

			.tile {
				fill: color-mix(in oklch, var(--yellow) 40%, var(--cream));
			}

			.wood {
				fill: var(--figure-kraft);
			}

			.hole {
				fill: var(--figure-shade);
			}

			.letter {
				fill: var(--on-accent);
				font: 700 34px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.digit {
				fill: var(--ink);
				font: 700 16px var(--font-mono);
				text-anchor: middle;
			}

			.item {
				transform: translate(calc(var(--x) * 1px), 0);
			}

			html.dark .item .ink {
				fill: var(--on-accent);
			}

			html.dark .item .hatch {
				stroke: var(--on-accent);
			}

			.out,
			.leave {
				opacity: 0;
			}

			.in-odd {
				animation: tile-move-a 720ms ease-in-out;
			}

			.in-even {
				animation: tile-move-b 720ms ease-in-out;
			}

			.enter-odd {
				animation: tile-draw-a 720ms ease-in-out;
			}

			.enter-even {
				animation: tile-draw-b 720ms ease-in-out;
			}

			.leave-odd {
				animation: tile-drop-a 720ms ease-in-out;
			}

			.leave-even {
				animation: tile-drop-b 720ms ease-in-out;
			}

			@keyframes tile-move-a {
				from {
					transform: translate(calc(var(--wx) * 1px), 0);
				}

				50% {
					transform: translate(calc((var(--wx) + var(--x)) * 0.5px), calc(var(--hop) * -1px));
				}
			}

			@keyframes tile-move-b {
				from {
					transform: translate(calc(var(--wx) * 1px), 0);
				}

				50% {
					transform: translate(calc((var(--wx) + var(--x)) * 0.5px), calc(var(--hop) * -1px));
				}
			}

			@keyframes tile-draw-a {
				0% {
					transform: translate(calc(var(--wx) * 1px), 34px);
				}

				30% {
					transform: translate(calc(var(--wx) * 1px), calc(var(--hop) * -1px));
				}

				70% {
					transform: translate(calc(var(--x) * 1px), calc(var(--hop) * -1px));
				}
			}

			@keyframes tile-draw-b {
				0% {
					transform: translate(calc(var(--wx) * 1px), 34px);
				}

				30% {
					transform: translate(calc(var(--wx) * 1px), calc(var(--hop) * -1px));
				}

				70% {
					transform: translate(calc(var(--x) * 1px), calc(var(--hop) * -1px));
				}
			}

			@keyframes tile-drop-a {
				0% {
					opacity: 1;
					transform: translate(calc(var(--wx) * 1px), 0);
				}

				30% {
					opacity: 1;
					transform: translate(calc(var(--wx) * 1px), calc(var(--hop) * -1px));
				}

				70% {
					opacity: 1;
					transform: translate(calc(var(--x) * 1px), calc(var(--hop) * -1px));
				}

				100% {
					opacity: 1;
					transform: translate(calc(var(--x) * 1px), 34px);
				}
			}

			@keyframes tile-drop-b {
				0% {
					opacity: 1;
					transform: translate(calc(var(--wx) * 1px), 0);
				}

				30% {
					opacity: 1;
					transform: translate(calc(var(--wx) * 1px), calc(var(--hop) * -1px));
				}

				70% {
					opacity: 1;
					transform: translate(calc(var(--x) * 1px), calc(var(--hop) * -1px));
				}

				100% {
					opacity: 1;
					transform: translate(calc(var(--x) * 1px), 34px);
				}
			}

			.array {
				margin: var(--space-xs, 0.5rem) 0 var(--space-s, 0.75rem);
				text-align: center;
			}

			.array code {
				padding: 0;
				background: none;
				font-size: 0.8rem;
			}

			.buttons {
				display: flex;
				flex-wrap: wrap;
				justify-content: center;
				gap: 0.5rem;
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
