// Take 4: the address leaves the scene for the notebook's header row, as a tab like the file tabs, open onto the result below it.
import { computed, state } from '@markless/core';
import { flip, freshPart, nextStop, PANES, enteredAddress } from './address.ts';
import Stage from './stage.tsrx';

export default function TabTake() @{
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
					<div class="tab">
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

			.tab {
				position: absolute;
				z-index: 1;
				top: calc(-1 * var(--head) + 0.5rem);
				left: 0.5rem;
				width: 7.6rem;
				height: calc(var(--head) - 0.5rem + 2px);
				margin: 0;
				padding: 0 0.9rem;
				border: 2px solid var(--ink);
				border-block-end: 0;
				border-radius: 22px 24px 5px 4px / 18px 20px 5px 4px;
				background: var(--paper);
				box-sizing: border-box;
			}

			.slot {
				position: absolute;
				inset: 0.25rem 0.8rem 0.3rem;
				font-size: 1.05rem;
				line-height: calc(var(--head) - 1.05rem);
				cursor: text;
			}

			.tab:focus-within {
				outline: 2px dashed var(--ink);
				outline-offset: -6px;
			}

			.mirror,
			.slot input {
				position: absolute;
				inset: 0;
				margin: 0;
				padding: 0;
				font: inherit;
				letter-spacing: 0;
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
				animation: tab-mark-odd 2.4s ease-in forwards;
			}

			.take[data-beat='even'] .fresh {
				animation: tab-mark-even 2.4s ease-in forwards;
			}

			@keyframes tab-mark-odd {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@keyframes tab-mark-even {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.take[data-beat='odd'] .slot {
					animation: tab-stamp-odd 0.26s cubic-bezier(0.2, 1.3, 0.5, 1);
				}

				.take[data-beat='even'] .slot {
					animation: tab-stamp-even 0.26s cubic-bezier(0.2, 1.3, 0.5, 1);
				}
			}

			@keyframes tab-stamp-odd {
				from {
					scale: 1.35;
					opacity: 0.2;
				}
			}

			@keyframes tab-stamp-even {
				from {
					scale: 1.35;
					opacity: 0.2;
				}
			}
		</style>
	</div>
}
