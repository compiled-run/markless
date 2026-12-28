// A ship's log: the left page is the day's entry in plain .mdx text, the right page is the inked entry, and its <Compass /> is alive: turn the compass and the needle swings back to north.
import { computed, element, state } from '@markless/core';

const angleOf = (x: number, y: number, box: DOMRect) => (Math.atan2(y - (box.top + box.height / 2), x - (box.left + box.width / 2)) * 180) / Math.PI;

export default function MarkdownLog() @{
	let turn = state(-30);
	let grabbed = state(false);
	let moved = state(false);
	let from = state(0);
	let said = state('');
	let beat = state('rest');
	const compass = element<HTMLButtonElement>();
	const dial = computed(() => `--turn:${turn.toFixed(1)}deg`);

	function settle() {
		beat = beat === 'a' ? 'b' : 'a';
		said = 'The compass turned and its needle swung back to north: it is a component, alive inside the Markdown page.';
	}

	<figure
		class="pages-run markdown3-log"
		data-grabbed={grabbed ? 'yes' : 'no'}
		data-beat={beat}
		style={dial}
		onPointerDown={(event) => {
			if (!(event.target instanceof Element) || !event.target.closest('.compass')) return;
			grabbed = true;
			moved = false;
			from = angleOf(event.clientX, event.clientY, compass.getBoundingClientRect());
		}}
		onPointerMove={(event) => {
			if (!grabbed) return;
			const angle = angleOf(event.clientX, event.clientY, compass.getBoundingClientRect());
			const step = ((angle - from + 540) % 360) - 180;
			from = angle;
			turn = turn + step;
			if (Math.abs(step) > 0.5) moved = true;
		}}
		onPointerUp={() => {
			if (!grabbed) return;
			grabbed = false;
			if (moved) settle();
		}}
		onPointerCancel={() => (grabbed = false)}
	>
		<div class="log">
			<div class="source">
				<p class="file">pages/log/day-12.mdx</p>
				<p>
					<b>#</b> Day 12
				</p>
				<p>
					Wind from the <b>**</b>north<b>**</b>.
				</p>
				<p class="tag">{'<Compass />'}</p>
				<p>Land ahead.</p>
			</div>
			<div class="page">
				<p class="title">Day 12</p>
				<p>
					Wind from the <strong>north</strong>.
				</p>
				<button
					class="compass"
					el={compass}
					aria-label="Turn the compass. Drag it round, press it, or use the arrow keys."
					onClick={() => {
						if (moved) {
							moved = false;
							return;
						}
						turn = turn + 90;
						settle();
					}}
					onKeyDown={(event) => {
						if (event.key === 'ArrowLeft') turn = turn - 15;
						if (event.key === 'ArrowRight') turn = turn + 15;
						if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
						event.preventDefault();
						settle();
					}}
				>
					<i class="dial" />
					<i class="needle" />
				</button>
				<p>Land ahead.</p>
			</div>
		</div>

		<figcaption class="sr">
			An ink ship's logbook open on a chart table. The left page is the file pages/log/day-12.mdx in plain text: # Day 12, Wind from the **north**., the tag &lt;Compass /&gt;, and Land ahead. The right page is the inked entry: a heading, a bold north, a brass compass, and the last line. Drag the compass round, press it, or focus it and use the arrow keys: its dial turns, and its red needle swings back to point north, because the compass is a component, alive inside the Markdown page.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.markdown3-log {
				margin: var(--space-m) auto;
				max-width: 640px;
				font-family: 'Shantell Sans', sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.markdown3-log .log {
				--u: calc(100cqw / 200);
				position: relative;
				box-sizing: border-box;
				container-type: inline-size;
				margin: 0;
				aspect-ratio: 200 / 120;
				background: url(/examples/ink/pages-markdown3-log.svg) 0 0 / 100% 100% no-repeat;
				color: var(--on-accent);
			}

			.markdown3-log p {
				margin: 0;
			}

			.markdown3-log .source,
			.markdown3-log .page {
				position: absolute;
				top: calc(12 * var(--u));
				width: calc(78 * var(--u));
				display: grid;
				justify-items: start;
				gap: calc(3 * var(--u));
			}

			.markdown3-log .source {
				left: calc(15 * var(--u));
				font: calc(5.4 * var(--u)) / 1.3 var(--font-mono);
				opacity: 0.85;
			}

			.markdown3-log .file {
				font-size: calc(4 * var(--u));
				opacity: 0.7;
			}

			.markdown3-log .source b {
				color: var(--figure-error);
			}

			.markdown3-log .tag {
				padding: 0 calc(1 * var(--u));
				background: color-mix(in oklch, var(--pink) 60%, var(--cream));
				font-weight: 700;
			}

			.markdown3-log .page {
				left: calc(108 * var(--u));
				font: calc(6 * var(--u)) / 1.3 'Shantell Sans', sans-serif;
			}

			.markdown3-log .title {
				font: 800 calc(11 * var(--u)) / 1.1 'Shantell Sans', sans-serif;
			}

			.markdown3-log .compass {
				position: relative;
				justify-self: center;
				width: calc(46 * var(--u));
				height: calc(46 * var(--u));
				padding: 0;
				border: 0;
				border-radius: 50%;
				background: none;
				cursor: grab;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
				--glow: var(--yellow);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 4px var(--glow));
			}

			.markdown3-log .compass:is(:hover, :focus-visible) {
				--glow: var(--pink);
			}

			.markdown3-log .compass:focus-visible {
				outline: 2px dashed var(--on-accent);
				outline-offset: 2px;
			}

			.markdown3-log[data-grabbed='yes'] .compass {
				cursor: grabbing;
			}

			.markdown3-log .compass i {
				position: absolute;
				inset: 0;
				background-position: 0 0;
				background-size: 100% 100%;
				background-repeat: no-repeat;
			}

			.markdown3-log .dial {
				background-image: url(/examples/ink/pages-markdown3-compass.svg);
				rotate: var(--turn);
			}

			.markdown3-log .needle {
				background-image: url(/examples/ink/pages-markdown3-needle.svg);
			}

			@media (prefers-reduced-motion: no-preference) {
				.markdown3-log[data-grabbed='no'] .dial {
					transition: rotate 500ms ease-out;
				}

				.markdown3-log[data-grabbed='yes'] .needle {
					rotate: calc(var(--turn) * 0.2);
				}

				.markdown3-log .needle {
					transition: rotate 900ms cubic-bezier(0.3, 2.2, 0.4, 0.8);
				}

				.markdown3-log[data-grabbed='no'][data-beat='a'] .needle {
					animation: markdown3-log-swing-a 1100ms ease-out;
				}

				.markdown3-log[data-grabbed='no'][data-beat='b'] .needle {
					animation: markdown3-log-swing-b 1100ms ease-out;
				}
			}

			@keyframes markdown3-log-swing-a {
				20% {
					rotate: 28deg;
				}
				45% {
					rotate: -16deg;
				}
				70% {
					rotate: 7deg;
				}
			}

			@keyframes markdown3-log-swing-b {
				20% {
					rotate: 28deg;
				}
				45% {
					rotate: -16deg;
				}
				70% {
					rotate: 7deg;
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
