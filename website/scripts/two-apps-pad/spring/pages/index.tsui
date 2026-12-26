import { computed } from '@markless/core';
import { pad } from '@hop/presses';
import { play } from '../play.ts';

export default function Spring() @{
	const hop = computed(() => play(pad.presses));
	const place = computed(() => `--from:${hop.from};--spot:${hop.spot};--facing:${hop.facing}`);

	<div class="spring" data-end={hop.end}>
		<p class="spring-count">Soaks: {hop.soaks} · Dunks: {hop.dunks}</p>
		<div class="spring-scene">
			<img
				class="spring-stream"
				src="/examples/ink/shared-pad-stream.svg"
				alt="A stream with three stepping stones and a hot spring at the far end"
			/>
			@for (const turn of [pad.presses.length]; key turn) {
				<i class="spring-capybara" data-move={hop.move} data-end={hop.end} style={place} />
			}
			@if (hop.end !== 'soak') {
				<img class="spring-yuzu" src="/examples/ink/shared-pad-yuzu.svg" alt="A yuzu floating in the hot spring" />
			}
			@if (hop.end === 'dunk') {
				<img class="spring-splash" style={place} src="/examples/ink/shared-pad-splash.svg" alt="" />
			}
		</div>
		<style>
			.spring {
				position: relative;
				width: 100%;
				height: 100%;
				overflow: hidden;
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.spring-scene {
				position: absolute;
				top: calc(100cqh - 84cqw);
				left: 0;
				width: 100cqw;
				aspect-ratio: 300 / 260;
			}

			.spring-stream {
				position: absolute;
				inset: 0;
				width: 100%;
			}

			.spring-capybara {
				position: absolute;
				top: 28.31%;
				left: calc(var(--spot) * 15.333% + 0.167%);
				width: 31%;
				aspect-ratio: 56 / 60;
				background: url(/examples/ink/shared-pad-capybara.svg) 0 0 / 400% 100% no-repeat;
				scale: var(--facing) 1;
			}

			.spring-capybara[data-end='dunk'] {
				top: 30.27%;
				background-position: 66.667% 0;
			}

			.spring-capybara[data-end='soak'] {
				top: 25.27%;
				left: 69.5%;
				background-position: 100% 0;
			}

			.spring-splash {
				position: absolute;
				top: 44.23%;
				left: calc(var(--spot) * 15.333% + 0.667%);
				width: 30%;
				transform-origin: 50% 100%;
			}

			.spring-yuzu {
				position: absolute;
				top: 54.6%;
				left: 81.67%;
				width: 11.3%;
			}

			.spring p {
				margin: 0;
			}

			.spring-count {
				position: absolute;
				top: 7cqh;
				right: 0;
				left: 0;
				font-size: 7cqw;
				font-weight: 700;
				text-align: center;
			}

			@media (prefers-reduced-motion: no-preference) {
				.spring-capybara:is([data-move='left'], [data-move='right']) {
					animation:
						spring-slide 0.22s cubic-bezier(0.4, 0, 0.6, 1),
						spring-step 0.22s ease-out,
						spring-stand 0.22s steps(1, end),
						spring-sink 0.14s 0.22s ease-in backwards;
				}

				.spring-capybara[data-move='jump'] {
					animation:
						spring-slide 0.42s linear,
						spring-leap 0.42s linear,
						spring-air 0.42s steps(1, end),
						spring-sink 0.14s 0.42s ease-in backwards;
				}

				.spring-capybara[data-move='start'] {
					animation: spring-back 0.3s cubic-bezier(0.3, 1.5, 0.6, 1);
				}

				.spring-splash {
					animation: spring-splash 0.45s 0.2s cubic-bezier(0.2, 0.8, 0.4, 1) backwards;
				}

				[data-move='jump'] ~ .spring-splash {
					animation-delay: 0.4s;
				}

				@keyframes spring-slide {
					from {
						left: calc(var(--from) * 15.333% + 0.167%);
					}
				}

				@keyframes spring-sink {
					from {
						top: 28.31%;
					}
				}

				@keyframes spring-step {
					50% {
						translate: 0 -6%;
					}
				}

				@keyframes spring-leap {
					0% {
						translate: 0 0;
						animation-timing-function: cubic-bezier(0.3, 0.6, 0.6, 1);
					}

					50% {
						translate: 0 -90%;
						animation-timing-function: cubic-bezier(0.4, 0, 0.7, 0.4);
					}

					100% {
						translate: 0 0;
					}
				}

				@keyframes spring-stand {
					0%,
					99% {
						background-position: 0 0;
					}
				}

				@keyframes spring-air {
					0%,
					99% {
						background-position: 33.333% 0;
					}
				}

				@keyframes spring-back {
					from {
						opacity: 0;
						translate: 0 -20%;
					}
				}

				@keyframes spring-splash {
					from {
						opacity: 0;
						scale: 0.4 0.2;
					}
				}
			}
		</style>
	</div>
}
