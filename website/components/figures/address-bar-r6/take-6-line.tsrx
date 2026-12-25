// Take 6: the quiet one. The same line in the site's hand, path only, a pencil to say it can be written in, and its ink line redrawn on every change.
import { computed, state } from '@markless/core';
import { flip, freshPart, nextStop, PANES, enteredAddress } from './address.ts';
import { art } from './art.art.ts';
import Stage from './stage.tsrx';

export default function LineTake() @{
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
					<div class="written">
						<label class="slot">
							<span class="mirror" aria-hidden="true" hidden={typing}>
								{address.slice(0, kept)}
								<span class="fresh">{fresh}</span>
							</span>
							<input name="address" value={address} aria-label="Address" autocomplete="off" spellcheck={false} enterkeyhint="go" onInput={() => (typing = true)} onKeyDown={go} />
						</label>
						<svg class="pencil" viewBox="0 0 24 24" aria-hidden="true">
							<path class="lead" d={art.pencil.tip} />
							<path class="wood" d={art.pencil.face} />
							<path class="rubber" d={art.pencil.rubber} />
							<path class="ink" d={art.pencil.ink} />
						</svg>
						<svg class="rule" viewBox="0 0 300 8" preserveAspectRatio="none" aria-hidden="true">
							<path class="ink" d={art.underline} />
						</svg>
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

			.written {
				position: relative;
				height: 30px;
				margin: 0.5rem 0.3rem 0;
			}

			.slot {
				position: absolute;
				top: 0;
				left: 0.1rem;
				right: 28px;
				height: 26px;
				border-radius: 4px;
				font-size: 1rem;
				line-height: 26px;
				cursor: text;
			}

			.mirror,
			.slot input {
				position: absolute;
				inset: 0;
				margin: 0;
				padding: 0;
				font: inherit;
				letter-spacing: 0.01em;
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

			.pencil {
				position: absolute;
				top: -1px;
				right: 2px;
				width: 24px;
				height: 24px;
				overflow: visible;
				pointer-events: none;
				transition: rotate 160ms ease;
				transform-origin: 2px 20px;
			}

			.wood {
				fill: var(--figure-sheet);
			}

			.rubber {
				fill: var(--raised);
			}

			.lead,
			.ink {
				fill: var(--ink);
			}

			.rule {
				position: absolute;
				left: 0;
				right: 0;
				bottom: 0;
				width: 100%;
				height: 8px;
				overflow: visible;
				opacity: 0.55;
				transition: opacity 160ms ease;
			}

			.written:focus-within .rule {
				opacity: 1;
			}

			.written:focus-within .pencil {
				rotate: -14deg;
			}

			.slot:has(input:focus-visible) {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.take[data-beat='odd'] .fresh {
				animation: line-mark-odd 2.4s ease-in forwards;
			}

			.take[data-beat='even'] .fresh {
				animation: line-mark-even 2.4s ease-in forwards;
			}

			@keyframes line-mark-odd {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@keyframes line-mark-even {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.take[data-beat='odd'] .rule {
					animation: line-draw-odd 0.45s ease-out;
				}

				.take[data-beat='even'] .rule {
					animation: line-draw-even 0.45s ease-out;
				}
			}

			@keyframes line-draw-odd {
				from {
					clip-path: inset(0 100% 0 0);
					opacity: 1;
				}
				to {
					clip-path: inset(0 0 0 0);
					opacity: 1;
				}
			}

			@keyframes line-draw-even {
				from {
					clip-path: inset(0 100% 0 0);
					opacity: 1;
				}
				to {
					clip-path: inset(0 0 0 0);
					opacity: 1;
				}
			}
		</style>
	</div>
}
