// Take 3: a strip of masking tape holds the scene to the page, the path written on it in marker; a new address is a fresh strip slapped on.
import { computed, state } from '@markless/core';
import { flip, freshPart, nextStop, PANES, enteredAddress } from './address.ts';
import { art } from './art.art.ts';
import Stage from './stage.tsrx';

export default function TapeTake() @{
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
					<div class="tape">
						<svg viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true">
							<path class="strip" d={art.tape.face} />
							<path class="hatch" d={art.tape.crinkle} />
							<path class="ink" d={art.tape.ink} />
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

			.tape {
				position: absolute;
				z-index: 1;
				top: -17px;
				left: 50%;
				width: 176px;
				height: 34px;
				margin: 0;
				translate: -50% 0;
				rotate: -2deg;
			}

			.tape svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.strip {
				fill: color-mix(in oklch, var(--yellow) 26%, var(--cream));
				opacity: 0.86;
			}

			.ink {
				fill: var(--on-accent);
				opacity: 0.7;
			}

			.hatch {
				fill: none;
				stroke: var(--on-accent);
				stroke-width: 0.6;
				stroke-linecap: round;
				opacity: 0.3;
			}

			.theme-dark .strip,
			html.dark .strip {
				opacity: 1;
			}

			.slot {
				position: absolute;
				top: 3px;
				bottom: 3px;
				left: 18px;
				right: 18px;
				border-radius: 3px;
				font-size: 1.1rem;
				font-weight: 700;
				line-height: 28px;
				cursor: text;
			}

			.slot:focus-within {
				outline: 2px dashed var(--on-accent);
				outline-offset: 0;
			}

			.mirror,
			.slot input {
				position: absolute;
				inset: 0;
				margin: 0;
				padding: 0;
				font: inherit;
				letter-spacing: 0.02em;
				text-align: center;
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

			.slot input {
				width: 100%;
				border: 0;
				background: transparent;
				color: var(--on-accent);
				outline: none;
			}

			.take[data-beat='odd'] .fresh {
				animation: tape-mark-odd 2.4s ease-in forwards;
			}

			.take[data-beat='even'] .fresh {
				animation: tape-mark-even 2.4s ease-in forwards;
			}

			@keyframes tape-mark-odd {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@keyframes tape-mark-even {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.take[data-beat='odd'] .tape {
					animation: tape-slap-odd 0.32s cubic-bezier(0.3, 1.4, 0.5, 1);
				}

				.take[data-beat='even'] .tape {
					animation: tape-slap-even 0.32s cubic-bezier(0.3, 1.4, 0.5, 1);
				}
			}

			@keyframes tape-slap-odd {
				from {
					translate: -46% -16px;
					rotate: -7deg;
					scale: 1.08;
					opacity: 0.3;
				}
			}

			@keyframes tape-slap-even {
				from {
					translate: -46% -16px;
					rotate: -7deg;
					scale: 1.08;
					opacity: 0.3;
				}
			}
		</style>
	</div>
}
