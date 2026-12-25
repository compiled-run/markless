// A code file on a cutting mat: pressing it cuts out the four pieces the compiler makes, each tagged with when it runs. Art: scripts/example-art/lazy-chunks-pieces.ts.
import { state } from '@markless/core';

const PIECES = [
	{ code: 'const hot = computed(() => likes > 9);', when: 'when likes changes', tilt: '-1.4deg' },
	{ code: '<p>{likes} likes</p>', when: 'when likes changes', tilt: '1.2deg' },
	{ code: '<button onClick={() => likes++}>+1</button>', when: 'on click', tilt: '-1deg' },
	{ code: '@if (hot) { <b>On fire</b> }', when: 'when hot changes', tilt: '1.5deg' },
];

export default function LazyPieces() @{
	let cut = state(false);

	<figure class="lazy-pieces">
		<button
			type="button"
			class="mat"
			data-cut={cut}
			aria-pressed={cut}
			aria-label="A code file, likes.tsrx, on a cutting mat, with four lines marked to cut out. Press to cut them out: each piece gets a tag that says when it runs."
			onClick={() => {
				cut = !cut;
			}}
		>
			<span class="title">likes.tsrx</span>
			<code class="line">{'let likes = state(0);'}</code>
			@for (const piece of PIECES; index i; key i) {
				<span class="piece" style={{ '--row': i, '--tilt': piece.tilt }}>
					<code class="strip">{piece.code}</code>
					<span class="tag">{piece.when}</span>
				</span>
			}
			<i class="scissors" />
		</button>
		<p class="sr" aria-live="polite">
			{cut ? 'Cut into four pieces. The computed value and the paragraph run when likes changes, the button function runs on click, and the @if runs when hot changes.' : ''}
		</p>
		<style>
			.lazy-pieces {
				margin: var(--space-m) 0;
				padding: 0;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
			}

			.lazy-pieces .mat {
				--u: calc(100cqw / 320);
				--strip-x: 17;
				--top: 48;
				--step: 22;
				--line-top: 26;
				--title-top: 10;
				--tag-x: 179;
				--tag-y: 1;
				--shift: 14;
				position: relative;
				display: block;
				width: 100%;
				aspect-ratio: 320 / 150;
				margin: 0;
				padding: 0;
				border: 0;
				border-radius: calc(3 * var(--u));
				background: url(/examples/ink/lazy-chunks-pieces-wide.light.svg) 0 0 / 100% 100% no-repeat;
				color: #2d2a24;
				font: inherit;
				text-align: left;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			html.dark .lazy-pieces .mat {
				background-image: url(/examples/ink/lazy-chunks-pieces-wide.dark.svg);
			}

			@container (width < 560px) {
				.lazy-pieces .mat {
					--u: calc(100cqw / 180);
					--strip-x: 13;
					--top: 50;
					--step: 44;
					--line-top: 24;
					--title-top: 8;
					--tag-x: 17;
					--tag-y: 21;
					--shift: 4;
					aspect-ratio: 180 / 262;
					background-image: url(/examples/ink/lazy-chunks-pieces-narrow.light.svg);
				}

				html.dark .lazy-pieces .mat {
					background-image: url(/examples/ink/lazy-chunks-pieces-narrow.dark.svg);
				}

				.lazy-pieces .mat .scissors {
					left: calc(61 * var(--u));
					top: calc(227 * var(--u));
				}
			}

			.lazy-pieces .mat:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.lazy-pieces .mat :is(.title, .line, .strip) {
				margin: 0;
				padding: 0;
				border: 0;
				border-radius: 0;
				background-color: transparent;
				color: #2d2a24;
				font-family: var(--font-mono);
				font-size: calc(5.4 * var(--u));
				line-height: 1;
				white-space: nowrap;
			}

			.lazy-pieces .title {
				position: absolute;
				left: calc((var(--strip-x) + 1) * var(--u));
				top: calc(var(--title-top) * var(--u));
				font-weight: 700;
			}

			.lazy-pieces .line {
				position: absolute;
				left: calc((var(--strip-x) + 5) * var(--u));
				top: calc(var(--line-top) * var(--u));
				display: flex;
				align-items: center;
				height: calc(18 * var(--u));
			}

			.lazy-pieces .piece {
				position: absolute;
				left: calc(var(--strip-x) * var(--u));
				top: calc((var(--top) + var(--row) * var(--step)) * var(--u));
				width: calc(154 * var(--u));
				height: calc(18 * var(--u));
			}

			.lazy-pieces .mat .strip {
				position: absolute;
				inset: 0;
				display: flex;
				align-items: center;
				padding-left: calc(5 * var(--u));
				background: url(/examples/ink/lazy-chunks-pieces-strip.light.svg) 0 0 / 100% 100% no-repeat;
				transition: translate 350ms cubic-bezier(0.3, 1.3, 0.5, 1), rotate 350ms ease-out, filter 350ms ease-out;
			}

			.lazy-pieces .tag {
				position: absolute;
				left: calc(var(--tag-x) * var(--u));
				top: calc(var(--tag-y) * var(--u));
				display: flex;
				align-items: center;
				width: calc(100 * var(--u));
				height: calc(16 * var(--u));
				padding-left: calc(13 * var(--u));
				box-sizing: border-box;
				background: url(/examples/ink/lazy-chunks-pieces-tag.light.svg) 0 0 / 100% 100% no-repeat;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: calc(6.4 * var(--u));
				font-weight: 600;
				white-space: nowrap;
				opacity: 0;
				translate: calc(-10 * var(--u)) 0;
				transition: opacity 250ms ease-out 300ms, translate 250ms ease-out 300ms;
			}

			.lazy-pieces [data-cut='true'] .strip {
				translate: calc(var(--shift) * var(--u)) calc(-1 * var(--u));
				rotate: var(--tilt);
				filter: drop-shadow(calc(1.5 * var(--u)) calc(1.5 * var(--u)) 0 rgb(0 0 0 / 0.35));
			}

			.lazy-pieces [data-cut='true'] .tag {
				opacity: 1;
				translate: 0 0;
			}

			.lazy-pieces .scissors {
				position: absolute;
				left: calc(252 * var(--u));
				top: calc(8 * var(--u));
				width: calc(58 * var(--u));
				height: calc(34 * var(--u));
				background: url(/examples/ink/lazy-chunks-pieces-scissors.light.svg) 0 0 / 100% 100% no-repeat;
				transform-origin: 58% 50%;
			}

			.lazy-pieces .mat:is(:hover, :focus-visible) .scissors {
				animation: lazy-pieces-snip 450ms ease-in-out;
			}

			@keyframes lazy-pieces-snip {
				40% {
					rotate: -9deg;
				}
				70% {
					rotate: 4deg;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.lazy-pieces :is(.strip, .tag) {
					transition: none;
				}

				.lazy-pieces .mat:is(:hover, :focus-visible) .scissors {
					animation: none;
				}
			}

			.lazy-pieces .sr {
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
