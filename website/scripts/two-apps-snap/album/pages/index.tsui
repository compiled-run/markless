import { computed, element, state } from '@markless/core';
import { roll } from '@snap/roll';
import { ink, intoBin, overBin, says, spot } from '../photos.ts';

export default function Album() @{
	const bin = element<HTMLImageElement>();
	const prints = element<HTMLButtonElement[]>();
	const shots = computed(() => roll.shots.slice());
	const places = computed(() => Array.from({ length: roll.room }, (_, at) => at));
	let held = state(-1);
	let tossed = state(-1);
	let start = state({ x: 0, y: 0 });
	let dx = state(0);
	let dy = state(0);

	function rest() {
		dx = 0;
		dy = 0;
	}
	let to = state({ x: 0, y: 0 });

	const grip = computed(() => '--dx:' + dx + 'px;--dy:' + dy + 'px;--to-x:' + to.x + 'px;--to-y:' + to.y + 'px');

	function pointer(event: PointerEvent, id: number) {
		if (event.type === 'pointerdown') grab(event, id);
		else if (event.type === 'pointermove') drag(event);
		else drop(event);
	}

	function grab(event: PointerEvent, id: number) {
		if (tossed === id || event.button !== 0) return;
		prints[shots.findIndex((shot) => shot.id === id)]?.setPointerCapture(event.pointerId);
		start = { x: event.clientX, y: event.clientY };
		rest();
		held = id;
	}

	function drag(event: PointerEvent) {
		if (held < 0) return;
		dx = event.clientX - start.x;
		dy = event.clientY - start.y;
	}

	function drop(event: PointerEvent) {
		if (held < 0) return;
		if (overBin(event, bin.getBoundingClientRect())) throwAway(held);
		else rest();
		held = -1;
	}

	function throwAway(id: number) {
		const print = prints[shots.findIndex((shot) => shot.id === id)];
		if (!print) return;
		const way = intoBin(print.getBoundingClientRect(), bin.getBoundingClientRect());
		if (held !== id) rest();
		to = { x: way.x + dx, y: way.y + dy };
		tossed = id;
	}

	function key(event: KeyboardEvent, id: number) {
		if (event.key === 'Delete' || event.key === 'Backspace') throwAway(id);
	}

	function gone(id: number) {
		if (tossed !== id) return;
		roll.shots = roll.shots.filter((shot) => shot.id !== id);
		tossed = -1;
		rest();
	}

	<div class="alb">
		<div class="alb-places">
			@for (const place of places; key place) {
				<img class="alb-corners" src={ink('corners')} alt="" />
			}
		</div>
		<div class="alb-page">
			@for (const shot of shots; key shot.id) {
				<button
					el={prints}
					type="button"
					class="alb-print"
					aria-label={'Photo: ' + says(shot.frame) + '. Delete throws it away'}
					data-held={held === shot.id}
					data-thrown={tossed === shot.id}
					style={held === shot.id || tossed === shot.id ? spot(shot.slot, shot.id) + grip : spot(shot.slot, shot.id)}
					onPointerDown={(event: PointerEvent) => pointer(event, shot.id)}
					onPointerMove={(event: PointerEvent) => pointer(event, shot.id)}
					onPointerUp={(event: PointerEvent) => pointer(event, shot.id)}
					onPointerCancel={(event: PointerEvent) => pointer(event, shot.id)}
					onKeyDown={(event: KeyboardEvent) => key(event, shot.id)}
					onClick={(event: MouseEvent) => event.detail === 0 && throwAway(shot.id)}
					onAnimationEnd={() => gone(shot.id)}
				>
					<img class="alb-paper" src={ink('print')} alt="" />
					<span class="alb-pic">
						<img class="alb-cage" src={ink('cage')} alt="" />
						<img class="alb-film" src={ink('scenes')} alt="" style={'--frame:' + shot.frame} />
					</span>
					<span class="alb-says">{says(shot.frame)}</span>
				</button>
			}
		</div>
		<img el={bin} class="alb-bin" src={ink('bin')} alt="A bin" />

		<style>
			.alb {
				position: relative;
				width: 100%;
				height: 100%;
				overflow: hidden;
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.alb-page {
				position: absolute;
				top: 9cqw;
				left: 6cqw;
			}

			.alb-places {
				position: absolute;
				top: 9cqw;
				left: 6cqw;
				display: grid;
				grid-template-columns: 41cqw 41cqw;
				grid-auto-rows: 41cqw;
				gap: 6cqw;
			}

			.alb-corners {
				width: 100%;
				opacity: 0.7;
			}

			.alb-bin {
				position: absolute;
				top: 103cqw;
				left: 35cqw;
				z-index: 3;
				width: 30cqw;
				pointer-events: none;
			}

			.alb-print {
				position: absolute;
				top: calc(var(--row) * 47cqw);
				left: calc(var(--col) * 47cqw);
				z-index: 1;
				width: 41cqw;
				height: 41cqw;
				padding: 0;
				border: 0;
				background: none;
				color: var(--ink);
				font: inherit;
				cursor: grab;
				touch-action: none;
				rotate: var(--tilt);
				-webkit-tap-highlight-color: transparent;
			}

			.alb-print[data-held='true'] {
				z-index: 2;
				cursor: grabbing;
				translate: var(--dx) var(--dy);
				rotate: 0deg;
				scale: 1.06;
				transition: none;
			}

			.alb-print:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.alb-print img {
				pointer-events: none;
				-webkit-user-drag: none;
			}

			.alb-paper {
				position: absolute;
				inset: 0;
				width: 100%;
			}

			.alb-pic {
				position: absolute;
				top: 6%;
				left: 6%;
				width: 88%;
				aspect-ratio: 200 / 160;
				overflow: hidden;
			}

			.alb-cage {
				display: block;
				width: 100%;
			}

			.alb-film {
				position: absolute;
				top: 0;
				left: 0;
				width: 8400%;
				max-width: none;
				translate: calc(var(--frame) * -100% / 84) 0;
			}

			.alb-says {
				position: absolute;
				right: 0;
				bottom: 4%;
				left: 0;
				font-size: 7cqw;
				font-weight: 700;
				text-align: center;
				white-space: nowrap;
			}

			.alb-print[data-thrown='true'] {
				pointer-events: none;
				animation: alb-toss 0.25s ease-in forwards;
			}

			@keyframes alb-toss {
				to {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.alb-print {
					transition: translate 0.25s cubic-bezier(0.3, 1.3, 0.6, 1);
					animation: alb-drop 0.45s cubic-bezier(0.3, 0.6, 0.5, 1) backwards;
				}

				.alb-print[data-thrown='true'] {
					animation: alb-toss 0.4s cubic-bezier(0.4, 0, 0.8, 0.6) forwards;
				}

				@keyframes alb-drop {
					0% {
						opacity: 0;
						translate: 0 -30cqw;
						rotate: -14deg;
					}

					20% {
						opacity: 1;
					}

					70% {
						translate: 0 0;
						rotate: var(--tilt);
					}

					85% {
						translate: 0 -1.5cqw;
					}
				}

				@keyframes alb-toss {
					from {
						translate: var(--dx) var(--dy);
					}

					to {
						translate: var(--to-x) var(--to-y);
						scale: 0.2;
						rotate: 200deg;
						opacity: 0;
					}
				}
			}
		</style>
	</div>
}
