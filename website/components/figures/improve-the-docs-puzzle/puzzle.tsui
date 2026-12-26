// A jigsaw on a table with one piece lying beside it: pointing at it, focusing it or pressing it puts the piece in, the way one small fix finishes a page.
import { state } from '@markless/core';

export default function PuzzleFigure() @{
	let piece = state('loose');

	<figure class="itd-puzzle">
		<button
			type="button"
			class="scene"
			data-piece={piece}
			aria-pressed={piece === 'in'}
			aria-label="A jigsaw of a sunny hill and a cottage, with one piece, half the cottage, lying on the table beside it. Press to put the piece in."
			onClick={() => {
				piece = piece === 'in' ? 'out' : 'in';
			}}
		>
			<i class="piece" />
		</button>

		<style>
			.itd-puzzle {
				margin: var(--space-m) auto;
				max-width: 36rem;
				padding: 0;
				user-select: none;
				-webkit-user-select: none;
			}

			.itd-puzzle .scene {
				position: relative;
				display: block;
				width: 100%;
				aspect-ratio: 200 / 96;
				margin: 0;
				padding: 0;
				border: 0;
				border-radius: 3%;
				overflow: clip;
				background: url(/examples/ink/improve-the-docs-puzzle-scene.light.svg) 0 0 / 100% 100% no-repeat;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			html.dark .itd-puzzle .scene {
				background-image: url(/examples/ink/improve-the-docs-puzzle-scene.dark.svg);
			}

			.itd-puzzle .scene:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.itd-puzzle .piece {
				position: absolute;
				inset: 0;
				background: url(/examples/ink/improve-the-docs-puzzle-piece.light.svg) 0 0 / 100% 100% no-repeat;
				transform-origin: 48.5% 50%;
				translate: 38% 3%;
				rotate: -14deg;
				transition: translate 0.6s cubic-bezier(0.3, 1.3, 0.5, 1), rotate 0.6s ease-out;
			}

			html.dark .itd-puzzle .piece {
				background-image: url(/examples/ink/improve-the-docs-puzzle-piece.dark.svg);
			}

			.itd-puzzle .scene:is([data-piece='in'], [data-piece='loose']:is(:hover, :focus-visible)) .piece {
				translate: 0 0;
				rotate: 0deg;
			}

			@media (prefers-reduced-motion: reduce) {
				.itd-puzzle .piece {
					transition: none;
				}
			}
		</style>
	</figure>
}
