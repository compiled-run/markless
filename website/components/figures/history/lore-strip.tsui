// A strip of stops on one line, each with its drawing: press a stop, or move along with the arrow keys, and its story shows below.
import { computed, element, state } from '@markless/core';
import { step, storyParts, STRIPS, type StripName } from './history.ts';
import INK from './history.ink.svg?url';

export default function LoreStrip({
	strip,
}: {
	/** Which strip to draw: where the idea came from, or what Markless is made of. */
	readonly strip: StripName;
}) @{
	const buttons = element<HTMLButtonElement[]>();
	let chosen = state(0);
	const shown = computed(() => STRIPS[strip].stops[chosen]!);

	<div class="lore-wrap">
		<div
			class="lore"
			role="tablist"
			aria-label={STRIPS[strip].label}
			style={'--stops:' + STRIPS[strip].stops.length}
			onKeyDown={(event) => {
				if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
				event.preventDefault();
				chosen = step(chosen, event.key, STRIPS[strip].stops.length);
				buttons[chosen]?.focus();
			}}
		>
			<div class="line" />
			@for (const stop of STRIPS[strip].stops; key stop.name) {
				<button
					el={buttons}
					type="button"
					class="stop"
					role="tab"
					aria-selected={stop.at === chosen ? 'true' : 'false'}
					tabindex={stop.at === chosen ? 0 : -1}
					onClick={() => (chosen = stop.at)}
				>
					<svg class="art" aria-hidden="true">
						<use href={INK + '#' + stop.art} width="100%" height="100%" />
					</svg>
					<i />
					<b>{stop.name}</b>
					<small>{stop.small}</small>
				</button>
			}
		</div>
		<div class="caps">
			@for (const stop of STRIPS[strip].stops; key stop.name) {
				<p class="cap sizer" aria-hidden="true">
					<strong>{stop.name + '.'}</strong> {stop.story.replaceAll('`', '')}
				</p>
			}
			<p class="cap" aria-live="polite">
				<strong>{shown.name + '.'}</strong>{' '}
				@for (const part of storyParts(shown.story); key part.at) {
					@if (part.code) {
						<code>{part.text}</code>
					} @else {
						<span>{part.text}</span>
					}
				}
			</p>
		</div>

		<style>
			.lore-wrap {
				container-type: inline-size;
				--history-tone: var(--yellow);
				--history-tone-opacity: 0.85;
				--history-yellow: var(--yellow);
				--history-pink: var(--pink);
				--history-wash-opacity: 0.9;

				html.dark & {
					--history-tone: var(--ink);
					--history-tone-opacity: 0.2;
					--history-yellow: color-mix(in srgb, var(--yellow) 60%, var(--cream));
					--history-pink: color-mix(in srgb, var(--pink) 60%, var(--cream));
					--history-wash-opacity: 1;
					--history-on-wash: var(--on-accent);
					--history-on-wash-display: inline;
				}
			}

			.lore {
				--art-h: 5.2rem;
				--dot: 1.15rem;
				position: relative;
				display: grid;
				grid-template-columns: repeat(var(--stops), minmax(0, 1fr));
				margin: 1.2rem 0 1rem;
			}

			/* Runs from the first dot's center to the last one's, through the middle of every dot. */
			.line {
				position: absolute;
				inset-inline: calc(50% / var(--stops));
				top: calc(var(--art-h) + 1.4rem + var(--dot) / 2 - 1.5px);
				border-top: 3px solid var(--ink);
				border-radius: 2px;
			}

			.stop {
				all: unset;
				box-sizing: border-box;
				cursor: pointer;
				display: flex;
				flex-direction: column;
				align-items: center;
				text-align: center;
				padding: 0 0.2rem 0.4rem;
				position: relative;
				color: var(--ink);
				-webkit-tap-highlight-color: transparent;
			}

			.stop:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 4px;
				border-radius: 8px;
			}

			.art {
				width: 5.6rem;
				height: var(--art-h);
				margin-bottom: 1.4rem;
				overflow: visible;
				color: var(--ink);
				transition: transform 0.18s ease;
			}

			.stop:hover .art {
				transform: translateY(-3px);
			}

			.stop[aria-selected='false'] .art {
				opacity: 0.78;
			}

			.stop i {
				width: var(--dot);
				height: var(--dot);
				box-sizing: border-box;
				border: 3px solid var(--ink);
				border-radius: 50%;
				background: var(--paper);
				margin-bottom: 0.7rem;
				position: relative;
				z-index: 1;
			}

			.stop[aria-selected='true'] i {
				background: var(--yellow);
				scale: 1.25;
			}

			.stop b {
				font: 700 1.15rem/1.2 'Joy Elia', sans-serif;
			}

			.stop small {
				font-size: 0.82rem;
				opacity: 0.7;
				margin-top: 0.15rem;
			}

			/* Every story sits hidden in the same cell, so the caption is as tall as the longest and nothing below jumps. */
			.caps {
				display: grid;
				margin: 0 0 1rem;
			}

			.cap {
				grid-area: 1 / 1;
				margin: 0;
			}

			.sizer {
				visibility: hidden;
			}

			@container (max-width: 36rem) {
				.lore {
					--art-h: 3.2rem;
				}

				.art {
					width: 3.4rem;
				}

				.stop b {
					font-size: 0.85rem;
				}

				.stop small {
					display: none;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.art {
					transition: none;
				}
			}
		</style>
	</div>
}
