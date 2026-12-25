// Take 5: a sign plate on two brackets hangs from the top rule, like a station's name board; a new address flips the plate over.
import { computed, state } from '@markless/core';
import { flip, freshPart, nextStop, PANES, enteredAddress } from './address.ts';
import { art } from './art.art.ts';
import Stage from './stage.tsrx';

export default function PlateTake() @{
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
					<div class="plate">
						<svg viewBox="0 0 250 70" aria-hidden="true">
							<path class="hatch" d={art.plate.shade} />
							<path class="enamel" d={art.plate.face} />
							<path class="ink" d={art.plate.ink} />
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

			.plate {
				position: relative;
				align-self: center;
				width: 250px;
				height: 70px;
				margin: -1px 0 0;
				transform-origin: 50% 0;
			}

			.plate svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.enamel {
				fill: var(--figure-sheet);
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
				top: 20px;
				bottom: 12px;
				left: 30px;
				right: 30px;
				border-radius: 4px;
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: 1.55rem;
				line-height: 38px;
				cursor: text;
			}

			.slot:focus-within {
				outline: 2px dashed var(--ink);
				outline-offset: 1px;
			}

			.mirror,
			.slot input {
				position: absolute;
				inset: 0;
				margin: 0;
				padding: 0;
				font: inherit;
				letter-spacing: 0.04em;
				text-align: center;
				white-space: pre;
			}

			.mirror {
				color: transparent;
				pointer-events: none;
			}

			.fresh {
				border-radius: 3px;
				box-shadow: inset 0 -0.38em var(--yellow);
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
				animation: plate-mark-odd 2.4s ease-in forwards;
			}

			.take[data-beat='even'] .fresh {
				animation: plate-mark-even 2.4s ease-in forwards;
			}

			@keyframes plate-mark-odd {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@keyframes plate-mark-even {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.take[data-beat='odd'] .plate {
					animation: plate-flip-odd 0.5s ease-out;
				}

				.take[data-beat='even'] .plate {
					animation: plate-flip-even 0.5s ease-out;
				}
			}

			@keyframes plate-flip-odd {
				0% {
					transform: perspective(400px) rotateX(0);
				}
				35% {
					transform: perspective(400px) rotateX(88deg);
				}
				75% {
					transform: perspective(400px) rotateX(-14deg);
				}
				100% {
					transform: perspective(400px) rotateX(0);
				}
			}

			@keyframes plate-flip-even {
				0% {
					transform: perspective(400px) rotateX(0);
				}
				35% {
					transform: perspective(400px) rotateX(88deg);
				}
				75% {
					transform: perspective(400px) rotateX(-14deg);
				}
				100% {
					transform: perspective(400px) rotateX(0);
				}
			}
		</style>
	</div>
}
