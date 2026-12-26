// A bike inner tube dunked in a tank of water: bubbles rise from its one hole, the way a failing test points at the bug. Plays once when pointed at, focused or pressed.
import { state } from '@markless/core';

export default function FailingTestFigure() @{
	let beat = state('a');

	<figure class="first-pr-tube">
		<button
			type="button"
			class="scene"
			data-beat={beat}
			aria-label="A red bike inner tube dunked in a glass tank of water, a stream of bubbles rising from the one hole in it. Press to send up the bubbles again."
			onClick={() => {
				beat = beat === 'a' ? 'b' : 'a';
			}}
		>
			<i class="bubbles" />
		</button>

		<style>
			.first-pr-tube {
				margin: var(--space-m) auto;
				max-width: 36rem;
				padding: 0;
				user-select: none;
				-webkit-user-select: none;
			}

			.first-pr-tube .scene {
				position: relative;
				display: block;
				width: 100%;
				aspect-ratio: 200 / 96;
				margin: 0;
				padding: 0;
				border: 0;
				border-radius: 3%;
				background: url(/examples/ink/first-pr-failing-test-scene.light.svg) 0 0 / 100% 100% no-repeat;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			html.dark .first-pr-tube .scene {
				background-image: url(/examples/ink/first-pr-failing-test-scene.dark.svg);
			}

			.first-pr-tube .scene:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.first-pr-tube .bubbles {
				position: absolute;
				inset: 0;
				background: url(/examples/ink/first-pr-failing-test-bubbles.light.svg) 0 0 / 100% 100% no-repeat;
			}

			html.dark .first-pr-tube .bubbles {
				background-image: url(/examples/ink/first-pr-failing-test-bubbles.dark.svg);
			}

			.first-pr-tube .scene:is(:hover, :focus-visible) .bubbles {
				animation: first-pr-tube-rise-a 1.1s ease-out both;
			}

			.first-pr-tube .scene[data-beat='b']:is(:hover, :focus-visible) .bubbles {
				animation-name: first-pr-tube-rise-b;
			}

			@keyframes first-pr-tube-rise-a {
				0% { opacity: 0; transform: translateY(14%); }
				30% { opacity: 1; }
				100% { opacity: 1; transform: none; }
			}

			@keyframes first-pr-tube-rise-b {
				0% { opacity: 0; transform: translateY(14%); }
				30% { opacity: 1; }
				100% { opacity: 1; transform: none; }
			}

			@media (prefers-reduced-motion: reduce) {
				.first-pr-tube .scene:is(:hover, :focus-visible) .bubbles {
					animation: none;
				}
			}
		</style>
	</figure>
}
