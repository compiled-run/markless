// An engine pulling labelled carriages out of a shed; every button runs the array method it names on `train`.
import { computed, state } from '@markless/core';
import MethodButton from './method-button.tsrx';
import { describe, GAP, itemClass, itemStyle, type Method, press, readout, refusal, startOf, TRAIN } from './model.ts';
import { art } from './trial-array.art.ts';

export default function TrainAnatomy() @{
	const T = art.train;
	const C = art.train.carriage;
	let view = state(startOf(TRAIN));
	let said = state('');
	const shown = computed(() => readout(TRAIN, view.items));
	const full = computed(() => refusal(TRAIN, view, 'push') !== '');
	const empty = computed(() => view.items.length === 0);
	const short = computed(() => view.items.length < 2);
	function act(method: Method) {
		const no = refusal(TRAIN, view, method);
		if (no !== '') {
			said = no;
			return;
		}
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const next = press(TRAIN, view, method, performance.now(), calm ? 0 : GAP);
		if (next === view) return;
		view = next;
		said = describe(TRAIN, view);
	}

	<figure
		class="anatomy train"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			view = startOf(TRAIN);
			said = describe(TRAIN, view);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + T.width + ' ' + T.height} aria-hidden="true">
			<path class="pencil" d={T.pencil} />
			<path class="hatch" d={T.ground} />
			<path class="ink" d={T.sleepers} />
			<path class="ink" d={T.rails} />
			<path class="ink faint" d={T.engine.smoke} />
			<path class="sheet" d={T.engine.fill} />
			<path class="sheet" d={T.engine.wheelFill} />
			<path class="hatch" d={T.engine.shade} />
			<path class="ink" d={T.engine.ink} />
			@for (const car of T.cargo; key car.id) {
				<g class={itemClass(view, car.id)} style={itemStyle(view, car.id, T.track)}>
					<path class="sheet" d={C.fill} />
					<path class="sheet" d={C.wheelFill} />
					<path class="hatch" d={C.shade} />
					<path class="ink" d={C.ink} />
					<text class="cargo" x={C.labelX} y={C.labelY}>{car.id}</text>
				</g>
			}
			<path class="sheet" d={T.shed.fill} />
			<path class="hatch" d={T.shed.shade} />
			<path class="ink" d={T.shed.ink} />
			@for (const mark of T.index; key mark.i) {
				<text class="digit" x={mark.x} y={T.indexY}>{mark.i}</text>
			}
		</svg>
		<p class="array"><code>{shown}</code></p>
		<div class="buttons" role="group" aria-label="Array methods on train">
			<MethodButton name="push" off={full} onPress={() => act('push')} />
			<MethodButton name="pop" off={empty} onPress={() => act('pop')} />
			<MethodButton name="splice(1, 1)" off={short} onPress={() => act('splice')} />
			<MethodButton name="reverse" onPress={() => act('reverse')} />
		</div>
		<figcaption class="sr">
			An ink drawing of a steam engine pulling labelled carriages, numbered from 0 behind the engine, with a shed at the far end. The
			buttons run array methods on train: push rolls a carriage out of the shed onto the back, pop rolls the last one into the shed,
			splice(1, 1) lifts out the carriage at index 1 and the rest close up, and reverse turns the order of the carriages round. Escape
			starts again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.train {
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

			.faint {
				opacity: 0.5;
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

			.cargo,
			.digit {
				fill: var(--ink);
				font: 600 17px var(--font-mono);
				text-anchor: middle;
			}

			.digit {
				font-weight: 700;
			}

			.item {
				transform: translate(calc(var(--x) * 1px), 0);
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
				animation: roll-a 720ms ease-out;
			}

			.enter-even {
				animation: roll-b 720ms ease-out;
			}

			.leave-odd {
				animation: carry-a 720ms ease-in-out;
			}

			.leave-even {
				animation: carry-b 720ms ease-in-out;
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

			@keyframes roll-a {
				from {
					transform: translate(calc(var(--wx) * 1px), 0);
				}
			}

			@keyframes roll-b {
				from {
					transform: translate(calc(var(--wx) * 1px), 0);
				}
			}

			@keyframes carry-a {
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
					transform: translate(calc(var(--x) * 1px), 0);
				}
			}

			@keyframes carry-b {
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
					transform: translate(calc(var(--x) * 1px), 0);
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
