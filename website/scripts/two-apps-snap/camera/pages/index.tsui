import { computed, element } from '@markless/core';
import { roll } from '@snap/roll';
import { firstFree, frameOn } from '../film.ts';

const ink = (name: string) => '/examples/ink/shared-snap-' + name + '.svg';

export default function Camera() @{
	const film = element<HTMLImageElement>();
	const last = computed(() => roll.shots.slice(-1));
	const flashes = computed(() => (roll.taken > 0 ? [roll.taken] : []));
	const full = computed(() => roll.shots.length >= roll.room);

	function shoot() {
		if (full) return;
		roll.shots.push({ id: roll.taken, frame: frameOn(film), slot: firstFree(roll.shots, roll.room) });
		roll.taken++;
	}

	<div class="cam" data-full={full}>
		<div class="cam-finder">
			<div class="cam-picture">
				<img class="cam-cage" src={ink('cage')} alt="A hamster wheel and a food bowl" />
				<img el={film} class="cam-film cam-live" src={ink('scenes')} alt="" />
				@for (const flash of flashes; key flash) {
					<i class="cam-flash" />
				}
			</div>
			<img class="cam-edge" src={ink('finder')} alt="" />
		</div>

		<div class="cam-thumb">
			@for (const shot of last; key shot.id) {
				<div class="cam-picture cam-last">
					<img class="cam-cage" src={ink('cage')} alt="The last photo" />
					<img class="cam-film" src={ink('scenes')} alt="" style={'--frame:' + shot.frame} />
				</div>
			}
		</div>

		<button
			type="button"
			class="cam-shutter"
			aria-label="Take a photo"
			disabled={full}
			onPointerDown={(event: PointerEvent) => event.button === 0 && shoot()}
			onClick={(event: MouseEvent) => event.detail === 0 && shoot()}
		>
			<img src={ink('shutter')} alt="" />
		</button>

		@if (full) {
			<p class="cam-room">Storage full</p>
		} @else {
			<p class="cam-room">{roll.shots.length} of {roll.room} photos</p>
		}

		<style>
			.cam {
				position: relative;
				width: 100%;
				height: 100%;
				overflow: hidden;
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.cam-finder {
				position: absolute;
				top: 9cqw;
				left: 4cqw;
				width: 92cqw;
				aspect-ratio: 212 / 172;
			}

			.cam-edge {
				position: absolute;
				inset: 0;
				width: 100%;
				pointer-events: none;
			}

			.cam-finder > .cam-picture {
				position: absolute;
				top: 3.49%;
				left: 2.83%;
				width: 94.34%;
			}

			.cam-picture {
				position: relative;
				aspect-ratio: 200 / 160;
				overflow: hidden;
			}

			.cam-cage {
				display: block;
				width: 100%;
			}

			.cam-film {
				position: absolute;
				top: 0;
				left: 0;
				width: 8400%;
				max-width: none;
				translate: calc(var(--frame) * -100% / 84) 0;
			}

			.cam-live {
				animation: cam-roll 14.7s steps(21) infinite;
			}

			.cam-flash {
				position: absolute;
				inset: 0;
				background: #fffdf6;
				opacity: 0;
				animation: cam-flash 0.3s ease-out;
			}

			.cam-thumb {
				position: absolute;
				top: 101cqw;
				left: 7cqw;
				width: 21cqw;
				aspect-ratio: 200 / 160;
				border: 2px solid var(--ink);
				border-radius: 2cqw;
				overflow: hidden;
			}

			.cam-shutter {
				position: absolute;
				top: 94cqw;
				left: 36cqw;
				width: 28cqw;
				aspect-ratio: 1;
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			.cam-shutter img {
				display: block;
				width: 100%;
			}

			.cam-shutter:active:not(:disabled) img {
				scale: 0.9;
			}

			.cam-shutter:disabled {
				cursor: not-allowed;
			}

			.cam-shutter:disabled img {
				filter: grayscale(1);
				opacity: 0.45;
			}

			.cam-shutter:focus-visible {
				border-radius: 50%;
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.cam p {
				margin: 0;
			}

			.cam-room {
				position: absolute;
				top: 125cqw;
				right: 0;
				left: 0;
				font-size: 7cqw;
				font-weight: 700;
				text-align: center;
			}

			.cam[data-full='true'] .cam-room {
				color: #c0392b;
			}

			:root.dark .cam[data-full='true'] .cam-room {
				color: #f08c7c;
			}

			@keyframes cam-roll {
				from {
					translate: 0 0;
				}

				to {
					translate: -100% 0;
				}
			}

			@keyframes cam-flash {
				from {
					opacity: 0.95;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.cam-live {
					animation: cam-roll 3.5s steps(84) infinite;
				}

				.cam-last {
					animation: cam-pop 0.3s cubic-bezier(0.3, 1.5, 0.6, 1);
				}

				@keyframes cam-pop {
					from {
						scale: 0.4;
					}
				}
			}
		</style>
	</div>
}
