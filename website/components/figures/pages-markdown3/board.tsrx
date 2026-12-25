// A classroom blackboard: type the lesson in the notebook as Markdown and the board shows it, # as a heading, ** as bold, and <Volcano /> as a live volcano you can set off.
import { computed, state } from '@markless/core';
import * as board from './board.ts';

export default function MarkdownBoard() @{
	let typed = state(board.START);
	let beat = state('rest');
	let said = state('');
	const volcano = computed(() => board.hasVolcano(typed));

	<figure class="pages-run markdown3-board" data-beat={beat} data-volcano={volcano ? 'yes' : 'no'}>
		<div class="board">
			<div class="lesson">
				@for (const slot of board.SLOTS; key slot) {
					@if (board.lineAt(typed, slot).kind === 'volcano') {
						<button
							class="volcano"
							aria-label="Set off the volcano"
							onClick={() => {
								beat = beat === 'a' ? 'b' : 'a';
								said = 'The volcano erupts: it is a component, alive inside the Markdown page.';
							}}
						>
							<i class="cone" />
							<i class="lava" />
						</button>
					} @else {
						<p class="line" data-kind={board.lineAt(typed, slot).kind}>
							{board.lineAt(typed, slot).before}
							<strong>{board.lineAt(typed, slot).bold}</strong>
							{board.lineAt(typed, slot).after}
						</p>
					}
				}
			</div>
		</div>

		<div class="notebook">
			<label for="markdown3-board-source">pages/volcanoes.mdx</label>
			<p class="import">import Volcano from './volcano.tsrx';</p>
			<textarea
				id="markdown3-board-source"
				rows="4"
				spellcheck="false"
				value={typed}
				onInput={(event) => {
					if (event.target instanceof HTMLTextAreaElement) typed = event.target.value;
				}}
			/>
		</div>

		<figcaption class="sr">
			An ink classroom blackboard with a lesson in chalk: a big heading, Volcanoes; a line, They are very hot, with very hot in thick chalk; and a chalk volcano. Below is a notebook holding the file pages/volcanoes.mdx: an import line, then the lesson typed as Markdown, # Volcanoes, They are **very hot**., and &lt;Volcano /&gt;. Type in the notebook and the board follows: a line starting with # becomes a heading, words between double stars turn bold, and the line &lt;Volcano /&gt; puts the volcano on the board. Press the volcano to make it erupt.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.markdown3-board {
				margin: var(--space-m) auto;
				max-width: 640px;
				font-family: 'Shantell Sans', sans-serif;
			}

			.markdown3-board .board,
			.markdown3-board .notebook {
				--u: calc(100cqw / 200);
				position: relative;
				box-sizing: border-box;
				container-type: inline-size;
				margin: 0;
			}

			.markdown3-board .board {
				aspect-ratio: 200 / 110;
				background: url(/examples/ink/pages-markdown3-board.svg) 0 0 / 100% 100% no-repeat;
			}

			.markdown3-board .lesson {
				position: absolute;
				left: calc(16 * var(--u));
				right: calc(16 * var(--u));
				top: calc(12 * var(--u));
				bottom: calc(14 * var(--u));
				display: flex;
				flex-direction: column;
				align-items: flex-start;
				gap: calc(2 * var(--u));
				overflow: hidden;
				color: var(--cream);
			}

			.markdown3-board .line {
				margin: 0;
				font: calc(7 * var(--u)) / 1.25 'Shantell Sans', sans-serif;
				white-space: pre-wrap;
				overflow-wrap: anywhere;
			}

			.markdown3-board .line[data-kind='none'] {
				display: none;
			}

			.markdown3-board .line[data-kind='heading'] {
				font-size: calc(13 * var(--u));
				font-weight: 800;
				text-decoration: underline calc(0.6 * var(--u));
				text-underline-offset: calc(1.5 * var(--u));
			}

			.markdown3-board .line strong {
				font-weight: 800;
				text-shadow: 0 0 calc(0.4 * var(--u)) var(--cream);
			}

			.markdown3-board .volcano {
				position: relative;
				flex: none;
				width: calc(66 * var(--u));
				height: calc(55 * var(--u));
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
				--glow: var(--yellow);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 4px var(--glow));
			}

			.markdown3-board .volcano:is(:hover, :focus-visible) {
				--glow: var(--pink);
			}

			.markdown3-board .volcano:focus-visible {
				outline: 2px dashed var(--cream);
				outline-offset: 2px;
			}

			.markdown3-board .volcano i {
				position: absolute;
				inset: 0;
				background-position: 0 0;
				background-size: 100% 100%;
				background-repeat: no-repeat;
			}

			.markdown3-board .cone {
				background-image: url(/examples/ink/pages-markdown3-volcano.svg);
			}

			.markdown3-board .lava {
				background-image: url(/examples/ink/pages-markdown3-volcano-erupt.svg);
				opacity: 0;
			}

			.markdown3-board .notebook {
				display: grid;
				gap: calc(1 * var(--u));
				margin-top: var(--space-2xs);
				padding: calc(4 * var(--u)) calc(8 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(2 * var(--u));
				background: var(--figure-sheet);
			}

			.markdown3-board .notebook label,
			.markdown3-board .import {
				margin: 0;
				font: calc(4.6 * var(--u)) var(--font-mono);
				opacity: 0.7;
			}

			.markdown3-board textarea {
				box-sizing: border-box;
				width: 100%;
				padding: calc(1 * var(--u)) calc(2 * var(--u));
				border: 0;
				border-left: 2px solid var(--pink);
				background: repeating-linear-gradient(transparent 0 calc(8.6 * var(--u)), color-mix(in oklch, var(--ink) 18%, transparent) calc(8.6 * var(--u)) calc(8.9 * var(--u)));
				color: var(--ink);
				font: calc(6 * var(--u)) / calc(8.9 * var(--u)) var(--font-mono);
				resize: none;
				outline: none;
			}

			.markdown3-board textarea:focus-visible {
				background-color: color-mix(in oklch, var(--yellow) 22%, transparent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.markdown3-board .volcano {
					animation: markdown3-board-draw 500ms ease-out both;
				}

				.markdown3-board[data-beat='a'] .lava {
					animation: markdown3-board-erupt-a 1400ms ease-out;
				}

				.markdown3-board[data-beat='b'] .lava {
					animation: markdown3-board-erupt-b 1400ms ease-out;
				}

				.markdown3-board[data-beat='a'] .cone {
					animation: markdown3-board-shake-a 400ms ease-in-out;
				}

				.markdown3-board[data-beat='b'] .cone {
					animation: markdown3-board-shake-b 400ms ease-in-out;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.markdown3-board[data-beat='a'] .lava {
					opacity: 1;
				}
			}

			@keyframes markdown3-board-draw {
				from {
					clip-path: inset(100% 0 0 0);
				}
				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes markdown3-board-erupt-a {
				10%,
				75% {
					opacity: 1;
				}
			}

			@keyframes markdown3-board-erupt-b {
				10%,
				75% {
					opacity: 1;
				}
			}

			@keyframes markdown3-board-shake-a {
				25% {
					translate: calc(-1 * var(--u)) 0;
				}
				75% {
					translate: calc(1 * var(--u)) 0;
				}
			}

			@keyframes markdown3-board-shake-b {
				25% {
					translate: calc(-1 * var(--u)) 0;
				}
				75% {
					translate: calc(1 * var(--u)) 0;
				}
			}

			.pages-run .sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</figure>
}
