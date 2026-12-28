import { computed, element, state } from '@markless/core';
import { pepper } from '@fold/pepper';
import { FRAMES, FRAMES_PER_PINCH, grip, letGo, spin, tapped, turn } from '../twist.ts';

type Press = PointerEvent & { currentTarget: HTMLButtonElement };

export default function Mill() @{
	const ridges = element<HTMLElement>();
	let frame = state(0);
	const shown = computed(() => ((frame % FRAMES) + FRAMES) % FRAMES);
	const falling = computed(() =>
		[pepper.pinches - 2, pepper.pinches - 1, pepper.pinches].filter((pinch) => pinch > 0));

	function drag(event: Press) {
		const moved = turn(event);
		frame += moved.frames;
		pepper.pinches += moved.pinches;
	}

	function grind() {
		spin(ridges, frame);
		frame += FRAMES_PER_PINCH;
		pepper.pinches++;
	}

	function press(event: MouseEvent & { currentTarget: HTMLButtonElement }) {
		if (tapped(event.currentTarget)) grind();
	}

	function arrow(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') grind();
	}

	<div class="mill" data-fresh={pepper.pinches === 0}>
		<img class="mill-body" src="/examples/ink/shared-fold-mill.svg" alt="A pepper mill" />
		<button
			type="button"
			class="mill-crown"
			aria-label="Twist the pepper mill"
			onPointerDown={grip}
			onPointerMove={drag}
			onPointerUp={letGo}
			onPointerCancel={letGo}
			onClick={press}
			onKeyDown={arrow}
		>
			<i el={ridges} class="mill-ridges" style={'--frame:' + shown} />
		</button>
		@for (const pinch of falling; key pinch) {
			<i class="mill-drift">
				<img class="mill-pinch" src={'/examples/ink/shared-fold-pepper-' + ((pinch % 3) + 1) + '.svg'} alt="" />
			</i>
		}
		<style>
			.mill {
				position: relative;
				width: 100%;
				height: 100%;
				overflow: hidden;
				user-select: none;
				-webkit-user-select: none;
			}

			.mill-body {
				position: absolute;
				top: 19cqh;
				left: 14cqw;
				width: 38cqw;
				pointer-events: none;
			}

			.mill-crown {
				position: absolute;
				top: 4.8cqh;
				left: 18.75cqw;
				width: 28.5cqw;
				aspect-ratio: 60 / 44;
				padding: 0;
				border: 0;
				border-radius: 40% 40% 8% 8%;
				background: none;
				cursor: grab;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
			}

			.mill-crown::before {
				position: absolute;
				inset: -30% -25%;
				content: '';
			}

			.mill-crown:active {
				cursor: grabbing;
			}

			.mill-crown:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.mill-ridges {
				position: absolute;
				inset: 0;
				background: url(/examples/ink/shared-fold-crown.svg) 0 0 / 800% 100% no-repeat;
				background-position: calc(var(--frame) * 100% / 7) 0;
			}

			.mill-drift {
				position: absolute;
				top: 75cqh;
				left: 26cqw;
				width: 15cqw;
				opacity: 0;
				animation: mill-fade 1.1s forwards;
			}

			.mill-pinch {
				display: block;
				width: 100%;
			}

			@keyframes mill-fade {
				0% {
					opacity: 1;
				}

				70% {
					opacity: 1;
				}

				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.mill-drift {
					opacity: 1;
					animation: mill-drift 0.75s linear forwards;
				}

				.mill-pinch {
					animation: mill-fall 0.75s cubic-bezier(0.3, 0, 0.7, 0.5) forwards;
				}

				.mill[data-fresh='true'] .mill-crown:not(:active) .mill-ridges {
					animation: mill-nudge 3.2s 1.2s infinite;
				}

				@keyframes mill-drift {
					from {
						transform: translateX(0);
					}

					to {
						transform: translateX(82cqw);
					}
				}

				@keyframes mill-fall {
					from {
						transform: translateY(-4cqh) scale(0.6) rotate(0deg);
					}

					to {
						transform: translateY(7cqh) scale(1) rotate(40deg);
					}
				}

				@keyframes mill-nudge {
					0%,
					80%,
					96%,
					100% {
						background-position: 0 0;
						animation-timing-function: steps(1, end);
					}

					84%,
					92% {
						background-position: 14.29% 0;
						animation-timing-function: steps(1, end);
					}

					88% {
						background-position: 28.57% 0;
						animation-timing-function: steps(1, end);
					}
				}
			}
		</style>
	</div>
}
