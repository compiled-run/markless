// Take 2: a kraft luggage tag pinned to the top rule, hanging over the scene's corner, with the address written on it.
import { computed, state } from '@markless/core';
import { flip, freshPart, nextStop, PANES, enteredAddress } from './address.ts';
import { art } from './art.art.ts';
import Stage from './stage.tsrx';

export default function TagTake() @{
	let address = state('/field');
	let kept = state(6);
	let beat = state('rest');
	let typing = state(false);
	let said = state('');
	const fresh = computed(() => address.slice(kept));

	const show = (next: string) => {
		kept = freshPart(address, next);
		address = next;
		beat = flip(beat);
		typing = false;
		said = 'The address is now ' + next + '.';
	};
	const go = (event: KeyboardEvent) => {
		const next = enteredAddress(event);
		if (next !== undefined) show(next);
	};

	<div class="take" data-beat={beat}>
		<button type="button" class="step" onClick={() => show(nextStop(address))}>Go to {nextStop(address)}</button>
		<div class="panes">
			@for (const pane of PANES; key pane.id) {
				<Stage scene={pane.scene} dark={pane.dark}>
					<div class="tag">
						<svg viewBox="0 0 190 80" aria-hidden="true">
							<path class="hatch" d={art.tag.shade} />
							<path class="kraft" d={art.tag.face} />
							<path class="hole" d={art.tag.hole} />
							<path class="pin" d={art.tag.pinFace} />
							<path class="ink" d={art.tag.ink} />
							<path class="ink" d={art.tag.pin} />
						</svg>
						<label class="slot">
							<span class="mirror" aria-hidden="true" hidden={typing}>
								{address.slice(0, kept)}
								<span class="fresh">{fresh}</span>
							</span>
							<input name="address" value={address} aria-label="Address" autocomplete="off" spellcheck={false} enterkeyhint="go" onInput={() => (typing = true)} onKeyDown={go} />
						</label>
					</div>
				</Stage>
			}
		</div>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.take {
				display: grid;
				gap: 0.8rem;
				margin: var(--space-s) 0 var(--space-m);
			}

			.panes {
				display: grid;
				grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 335px));
				gap: 1.2rem 1.6rem;
			}

			.step {
				justify-self: start;
				padding: 0.35em 0.9em;
				border: 2px solid var(--ink);
				border-radius: 8px;
				background: transparent;
				color: var(--ink);
				font: inherit;
				cursor: pointer;
				user-select: none;
			}

			.step:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}

			.tag {
				position: absolute;
				z-index: 1;
				top: -5px;
				right: 2px;
				width: 152px;
				height: 64px;
				margin: 0;
				transform-origin: 36px 3px;
				rotate: -4deg;
			}

			.tag svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.kraft {
				fill: var(--figure-kraft);
			}

			.hole {
				fill: var(--paper);
			}

			.pin {
				fill: var(--raised);
			}

			.ink {
				fill: var(--ink);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.45;
			}

			.slot {
				position: absolute;
				top: 31px;
				left: 25px;
				width: 118px;
				height: 26px;
				border-radius: 4px;
				font-size: 0.95rem;
				font-weight: 700;
				line-height: 26px;
				cursor: text;
			}

			.slot:focus-within {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.mirror,
			.slot input {
				position: absolute;
				inset: 0;
				margin: 0;
				padding: 0;
				font: inherit;
				letter-spacing: 0;
				white-space: pre;
			}

			.mirror {
				color: transparent;
				pointer-events: none;
			}

			.fresh {
				border-radius: 3px;
				box-shadow: inset 0 -0.42em var(--yellow);
				opacity: 0;
			}

			.theme-dark .fresh,
			html.dark .fresh {
				box-shadow: inset 0 -0.16em var(--yellow);
			}

			.slot input {
				width: 100%;
				border: 0;
				background: transparent;
				color: var(--ink);
				outline: none;
			}

			.take[data-beat='odd'] .fresh {
				animation: tag-mark-odd 2.4s ease-in forwards;
			}

			.take[data-beat='even'] .fresh {
				animation: tag-mark-even 2.4s ease-in forwards;
			}

			@keyframes tag-mark-odd {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@keyframes tag-mark-even {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.take[data-beat='odd'] .tag {
					animation: tag-swing-odd 1.1s ease-out;
				}

				.take[data-beat='even'] .tag {
					animation: tag-swing-even 1.1s ease-out;
				}
			}

			@keyframes tag-swing-odd {
				0% {
					rotate: -4deg;
				}
				18% {
					rotate: 7deg;
				}
				42% {
					rotate: -10deg;
				}
				64% {
					rotate: 0deg;
				}
				84% {
					rotate: -6deg;
				}
				100% {
					rotate: -4deg;
				}
			}

			@keyframes tag-swing-even {
				0% {
					rotate: -4deg;
				}
				18% {
					rotate: 7deg;
				}
				42% {
					rotate: -10deg;
				}
				64% {
					rotate: 0deg;
				}
				84% {
					rotate: -6deg;
				}
				100% {
					rotate: -4deg;
				}
			}
		</style>
	</div>
}
