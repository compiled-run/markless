// A line of the site's ink characters waiting at a door, each on a numbered spot; every button runs the array method it names on `line`.
import { computed, state } from '@markless/core';
import MethodButton from './method-button.tsrx';
import { describe, GAP, itemClass, itemStyle, type Method, press, QUEUE, readout, refusal, startOf } from './model.ts';
import { art } from './trial-array.art.ts';

export default function QueueAnatomy() @{
	const Q = art.queue;
	let view = state(startOf(QUEUE));
	let said = state('');
	const shown = computed(() => readout(QUEUE, view.items));
	const full = computed(() => refusal(QUEUE, view, 'push') !== '');
	const empty = computed(() => view.items.length === 0);
	function act(method: Method) {
		const no = refusal(QUEUE, view, method);
		if (no !== '') {
			said = no;
			return;
		}
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const next = press(QUEUE, view, method, performance.now(), calm ? 0 : GAP);
		if (next === view) return;
		view = next;
		said = describe(QUEUE, view);
	}

	<figure
		class="anatomy queue"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			view = startOf(QUEUE);
			said = describe(QUEUE, view);
		}}
	>
		<div class="stage" style={'aspect-ratio: ' + Q.width + ' / ' + Q.height}>
			<svg class="back" viewBox={'0 0 ' + Q.width + ' ' + Q.height} aria-hidden="true">
				<path class="pencil" d={Q.pencil} />
				<path class="room" d={Q.opening} />
				<path class="dark" d={Q.dark} />
				<path class="ink" d={Q.jamb} />
				<path class="sheet" d={Q.lintel.fill} />
				<path class="ink" d={Q.lintel.ink} />
				<path class="ink" d={Q.floorInk} />
				<path class="hatch" d={Q.floorHatch} />
				@for (const spot of Q.spots; key spot.x) {
					<path class="ink" d={spot.ink} />
				}
				<text class="digit" x={Q.spots[0].x} y="280">0</text>
				<text class="digit" x={Q.spots[1].x} y="280">1</text>
				<text class="digit" x={Q.spots[2].x} y="280">2</text>
				<text class="digit" x={Q.spots[3].x} y="280">3</text>
				<text class="digit" x={Q.spots[4].x} y="280">4</text>
			</svg>
			<div class="people" aria-hidden="true">
				@for (const person of Q.people; key person.id) {
					<div class={itemClass(view, person.id)} style={itemStyle(view, person.id, Q.track)}>
						<img src={person.src} alt="" draggable="false" />
						<span>{person.id}</span>
					</div>
				}
			</div>
			<svg class="front" viewBox={'0 0 ' + Q.width + ' ' + Q.height} aria-hidden="true">
				<path class="sheet" d={Q.wall.fill} />
				<path class="hatch" d={Q.wall.shade} />
				<path class="ink faint" d={Q.wall.bricks} />
				<path class="ink" d={Q.wall.ink} />
			</svg>
		</div>
		<p class="array"><code>{shown}</code></p>
		<div class="buttons" role="group" aria-label="Array methods on line">
			<MethodButton name="push" off={full} onPress={() => act('push')} />
			<MethodButton name="shift" off={empty} onPress={() => act('shift')} />
			<MethodButton name="reverse" onPress={() => act('reverse')} />
			<MethodButton name="sort" onPress={() => act('sort')} />
		</div>
		<figcaption class="sr">
			An ink drawing of people waiting in a line at a door, each standing on a numbered spot from 0 at the door. The buttons run array
			methods on line: push adds someone at the back, shift lets the first one in through the door, reverse turns the line round, and
			sort orders them by name. Escape starts again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.queue {
				margin: var(--space-m) 0;
			}

			.stage {
				position: relative;
				container-type: inline-size;
				width: 100%;
				--u: calc(100cqw / 600);
			}

			.back,
			.front {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.people {
				position: absolute;
				inset: 0;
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

			.faint {
				opacity: 0.45;
			}

			.hatch,
			.dark {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.5;
			}

			.dark {
				opacity: 0.8;
			}

			.room {
				fill: var(--figure-shade);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.digit {
				fill: var(--ink);
				font: 700 18px var(--font-mono);
				text-anchor: middle;
			}

			.item {
				position: absolute;
				top: calc(140 * var(--u));
				left: calc(-48 * var(--u));
				width: calc(96 * var(--u));
				transform: translate(calc(var(--x) * var(--u)), 0);
			}

			.item img {
				display: block;
				width: 100%;
				aspect-ratio: 1;
			}

			.item span {
				position: absolute;
				top: calc(101 * var(--u));
				left: -50%;
				right: -50%;
				color: var(--ink);
				font: 600 calc(16.5 * var(--u)) / 1 var(--font-mono);
				text-align: center;
			}

			.out,
			.leave {
				opacity: 0;
			}

			.in-odd {
				animation: move-a 720ms ease-in-out;
			}

			.in-even {
				animation: move-b 720ms ease-in-out;
			}

			.enter-odd {
				animation: enter-a 620ms ease-out;
			}

			.enter-even {
				animation: enter-b 620ms ease-out;
			}

			.leave-odd {
				animation: leave-a 720ms ease-in;
			}

			.leave-even {
				animation: leave-b 720ms ease-in;
			}

			@keyframes move-a {
				from {
					transform: translate(calc(var(--wx) * var(--u)), 0);
				}

				50% {
					transform: translate(calc((var(--wx) + var(--x)) * 0.5 * var(--u)), calc(var(--hop) * var(--u) * -1));
				}
			}

			@keyframes move-b {
				from {
					transform: translate(calc(var(--wx) * var(--u)), 0);
				}

				50% {
					transform: translate(calc((var(--wx) + var(--x)) * 0.5 * var(--u)), calc(var(--hop) * var(--u) * -1));
				}
			}

			@keyframes enter-a {
				from {
					opacity: 0;
					transform: translate(calc((var(--x) + 36) * var(--u)), 0);
				}
			}

			@keyframes enter-b {
				from {
					opacity: 0;
					transform: translate(calc((var(--x) + 36) * var(--u)), 0);
				}
			}

			@keyframes leave-a {
				from {
					opacity: 1;
					transform: translate(calc(var(--wx) * var(--u)), 0);
				}

				to {
					opacity: 1;
					transform: translate(calc(var(--x) * var(--u)), 0);
				}
			}

			@keyframes leave-b {
				from {
					opacity: 1;
					transform: translate(calc(var(--wx) * var(--u)), 0);
				}

				to {
					opacity: 1;
					transform: translate(calc(var(--x) * var(--u)), 0);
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
				.stage * {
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
