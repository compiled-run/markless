// Take 1: the result is a little paper browser window; the address sits in the window's pill.
import { computed, state } from '@markless/core';
import { flip, freshPart, nextStop, PANES, enteredAddress } from './address.ts';
import { art } from './art.art.ts';
import Stage from './stage.tsrx';

export default function WindowTake() @{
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
					<div class="window">
						<svg class="bar" viewBox="0 0 330 40" preserveAspectRatio="none" aria-hidden="true">
							<path class="face" d={art.windowBar.face} />
							<path class="pill" d={art.windowBar.pill} />
							<path class="ink" d={art.windowBar.ink} />
						</svg>
						<label class="slot">
							<span class="mirror" aria-hidden="true" hidden={typing}>
								{address.slice(0, kept)}
								<span class="fresh">{fresh}</span>
							</span>
							<input name="address" value={address} aria-label="Address" autocomplete="off" spellcheck={false} enterkeyhint="go" onInput={() => (typing = true)} onKeyDown={go} />
						</label>
					</div>
					<i class="frame" aria-hidden="true">
						<svg class="left" viewBox="0 0 6 400" preserveAspectRatio="none">
							<path class="ink" d={art.windowFrame.left} />
						</svg>
						<svg class="right" viewBox="324 0 6 400" preserveAspectRatio="none">
							<path class="ink" d={art.windowFrame.right} />
						</svg>
						<svg class="bottom" viewBox="0 0 330 14" preserveAspectRatio="none">
							<path class="hatch" d={art.windowFrame.bottomShade} />
							<path class="ink" d={art.windowFrame.bottom} />
						</svg>
					</i>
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

			.window {
				position: relative;
				height: 40px;
				margin: 0.6rem 0 -0.6rem;
			}

			.bar {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 40px;
				overflow: visible;
			}

			.face {
				fill: var(--figure-sheet);
			}

			.pill {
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
				opacity: 0.4;
			}

			.slot {
				position: absolute;
				top: 8px;
				bottom: 8px;
				left: calc(15.2% + 11px);
				right: calc(3% + 11px);
				border-radius: 11px;
				font-size: 0.95rem;
				line-height: 24px;
				cursor: text;
			}

			.slot:focus-within {
				outline: 2px solid var(--ink);
				outline-offset: 4px;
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

			.frame {
				position: absolute;
				top: calc(0.6rem + 38px);
				left: calc(0.35rem - 3px);
				right: calc(0.35rem - 3px);
				bottom: calc(0.6rem - 7px);
				pointer-events: none;
			}

			.frame svg {
				position: absolute;
				overflow: visible;
			}

			.frame .left,
			.frame .right {
				top: 0;
				bottom: 10px;
				width: 6px;
				height: calc(100% - 10px);
			}

			.frame .left {
				left: 0;
			}

			.frame .right {
				right: 0;
			}

			.frame .bottom {
				left: 0;
				bottom: 0;
				width: 100%;
				height: 14px;
			}

			.take[data-beat='odd'] .fresh {
				animation: window-mark-odd 2.4s ease-in forwards;
			}

			.take[data-beat='even'] .fresh {
				animation: window-mark-even 2.4s ease-in forwards;
			}

			@keyframes window-mark-odd {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}

			@keyframes window-mark-even {
				0%,
				45% {
					opacity: 1;
				}
				100% {
					opacity: 0;
				}
			}
		</style>
	</div>
}
