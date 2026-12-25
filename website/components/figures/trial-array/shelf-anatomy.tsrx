// Books standing on a shelf with numbered places; every button runs the array method it names on `books`.
import { computed, state } from '@markless/core';
import MethodButton from './method-button.tsrx';
import { describe, GAP, itemClass, itemStyle, type Method, press, readout, refusal, SHELF, startOf } from './model.ts';
import { art } from './trial-array.art.ts';

export default function ShelfAnatomy() @{
	const S = art.shelf;
	let view = state(startOf(SHELF));
	let said = state('');
	const shown = computed(() => readout(SHELF, view.items));
	const full = computed(() => refusal(SHELF, view, 'push') !== '');
	function act(method: Method) {
		const no = refusal(SHELF, view, method);
		if (no !== '') {
			said = no;
			return;
		}
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const next = press(SHELF, view, method, performance.now(), calm ? 0 : GAP);
		if (next === view) return;
		view = next;
		said = describe(SHELF, view);
	}

	<figure
		class="anatomy shelf"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			view = startOf(SHELF);
			said = describe(SHELF, view);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + S.width + ' ' + S.height} aria-hidden="true">
			<path class="pencil" d={S.pencil} />
			@for (const book of S.books; key book.id) {
				<g class={itemClass(view, book.id)} style={itemStyle(view, book.id, S.track)}>
					<path class="sheet" d={book.fill} />
					<path class="hatch" d={book.shade} />
					<path class="ink" d={book.ink} />
					<text class="title" x={book.tx} y={book.ty} transform={'rotate(-90 ' + book.tx + ' ' + book.ty + ')'}>{book.id}</text>
				</g>
			}
			<path class="wood" d={S.board.fill} />
			<path class="hatch" d={S.boardShade} />
			<path class="ink" d={S.board.ink} />
			@for (const mark of S.index; key mark.i) {
				<text class="digit" x={mark.x} y={S.indexY}>{mark.i}</text>
			}
		</svg>
		<p class="array"><code>{shown}</code></p>
		<div class="buttons" role="group" aria-label="Array methods on books">
			<MethodButton name="push" off={full} onPress={() => act('push')} />
			<MethodButton name="sort" onPress={() => act('sort')} />
			<MethodButton name="reverse" onPress={() => act('reverse')} />
		</div>
		<figcaption class="sr">
			An ink drawing of books standing on a shelf, their places numbered from 0. The buttons run array methods on books: push stands a
			new book at the end, sort slides them into alphabetical order by title, and reverse flips the order. Escape starts again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.shelf {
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

			.wood {
				fill: var(--figure-kraft);
			}

			.title {
				fill: var(--ink);
				font: 600 18px var(--font-mono);
				text-anchor: middle;
				dominant-baseline: central;
			}

			.digit {
				fill: var(--ink);
				font: 700 16px var(--font-mono);
				text-anchor: middle;
			}

			.item {
				transform: translate(calc(var(--x) * 1px), 0);
			}

			.out {
				opacity: 0;
			}

			.in-odd {
				animation: move-a 720ms ease-in-out;
			}

			.in-even {
				animation: move-b 720ms ease-in-out;
			}

			.enter-odd {
				animation: stand-a 620ms ease-out;
			}

			.enter-even {
				animation: stand-b 620ms ease-out;
			}

			@keyframes move-a {
				from {
					transform: translate(calc(var(--wx) * 1px), 0);
				}

				50% {
					transform: translate(calc((var(--wx) + var(--x)) * 0.5px), calc(var(--hop) * -1px));
				}
			}

			@keyframes move-b {
				from {
					transform: translate(calc(var(--wx) * 1px), 0);
				}

				50% {
					transform: translate(calc((var(--wx) + var(--x)) * 0.5px), calc(var(--hop) * -1px));
				}
			}

			@keyframes stand-a {
				from {
					opacity: 0;
					transform: translate(calc((var(--x) + 40) * 1px), -24px);
				}

				40% {
					opacity: 1;
				}
			}

			@keyframes stand-b {
				from {
					opacity: 0;
					transform: translate(calc((var(--x) + 40) * 1px), -24px);
				}

				40% {
					opacity: 1;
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
