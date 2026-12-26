// A field guide page with a lens: through the glass the page is its plain .mdx text, # and ** and all; the beetle is a component, alive on the page and a tag under the glass.
import { computed, element, state } from '@markless/core';

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** Where a tap on the lens takes it next: over the heading, the bold words, the beetle, the last line. */
const STOPS = [
	[56, 28],
	[92, 46],
	[146, 70],
	[54, 96],
];

export default function MarkdownGuide() @{
	let lensX = state(56);
	let lensY = state(28);
	let dragging = state(false);
	let moved = state(false);
	let stop = state(0);
	let scurry = state(0);
	let said = state('');
	const page = element<HTMLDivElement>();
	const lens = computed(() => `--lx:${lensX.toFixed(1)};--ly:${lensY.toFixed(1)}`);
	const beetle = computed(() => `--walk:${(scurry % 4) * 14}`);

	function moveTo(x: number, y: number) {
		lensX = clamp(x, 20, 180);
		lensY = clamp(y, 20, 100);
	}

	function follow(clientX: number, clientY: number) {
		const rect = page.getBoundingClientRect();
		moveTo(((clientX - rect.left) / rect.width) * 200, ((clientY - rect.top) / rect.width) * 200);
	}

	<figure
		class="pages-run markdown3-guide"
		data-dragging={dragging ? 'yes' : 'no'}
		style={lens}
		onPointerDown={(event) => {
			if (!(event.target instanceof Element) || !event.target.closest('.lens')) return;
			dragging = true;
			moved = false;
		}}
		onPointerMove={(event) => {
			if (!dragging) return;
			moved = true;
			follow(event.clientX, event.clientY);
		}}
		onPointerUp={() => {
			if (!dragging) return;
			dragging = false;
			said = 'Under the lens is the plain text of pages/moss-beetle.mdx.';
		}}
		onPointerCancel={() => (dragging = false)}
	>
		<div class="guide" el={page}>
			<div class="page">
				<p class="title">Moss beetle</p>
				<p class="text">
					Found under <strong>wet logs</strong> in spring.
				</p>
				<button
					class="beetle"
					style={beetle}
					aria-label="Poke the beetle"
					onClick={() => {
						scurry = scurry + 1;
						said = 'The beetle scurries: it is a component, alive inside the Markdown page.';
					}}
				/>
				<p class="text last">Eats moss. Harmless.</p>
			</div>
			<div class="source" aria-hidden="true">
				<p class="title">
					<b>#</b> Moss beetle
				</p>
				<p class="text">
					Found under <b>**</b>wet logs<b>**</b> in spring.
				</p>
				<p class="tag">{'<Beetle />'}</p>
				<p class="text last">Eats moss. Harmless.</p>
			</div>
			<button
				class="lens"
				aria-label="Lens. Drag it over the page, press it to move it to the next line, or use the arrow keys, to read the page's plain text."
				onClick={() => {
					if (moved) {
						moved = false;
						return;
					}
					stop = (stop + 1) % STOPS.length;
					moveTo(STOPS[stop]?.[0] ?? 52, STOPS[stop]?.[1] ?? 26);
					said = 'The lens moves to the next line of pages/moss-beetle.mdx.';
				}}
				onKeyDown={(event) => {
					if (event.key === 'ArrowLeft') moveTo(lensX - 8, lensY);
					if (event.key === 'ArrowRight') moveTo(lensX + 8, lensY);
					if (event.key === 'ArrowUp') moveTo(lensX, lensY - 8);
					if (event.key === 'ArrowDown') moveTo(lensX, lensY + 8);
					if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
					event.preventDefault();
				}}
			/>
		</div>

		<figcaption class="sr">
			An ink field guide page about a moss beetle: a big heading, a line with two bold words, a live green beetle, and a last line. A brass lens lies on the page. Drag the lens, or focus it and use the arrow keys: inside the glass the page shows its plain text, the file pages/moss-beetle.mdx, where the heading is a line starting with #, the bold words sit between double stars, and the beetle is the tag &lt;Beetle /&gt;. Press the beetle to make it scurry; it is a component living inside the Markdown page.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.markdown3-guide {
				margin: var(--space-m) auto;
				max-width: 640px;
				font-family: 'Shantell Sans', sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.markdown3-guide .guide {
				--u: calc(100cqw / 200);
				position: relative;
				box-sizing: border-box;
				container-type: inline-size;
				margin: 0;
				aspect-ratio: 200 / 120;
				background: url(/examples/ink/pages-markdown3-guide.svg) 0 0 / 100% 100% no-repeat;
				color: var(--on-accent);
			}

			.markdown3-guide .page,
			.markdown3-guide .source {
				position: absolute;
				inset: calc(9 * var(--u));
			}

			.markdown3-guide p {
				position: absolute;
				left: calc(8 * var(--u));
				margin: 0;
				white-space: nowrap;
			}

			.markdown3-guide .title {
				top: calc(6 * var(--u));
				font: 800 calc(12 * var(--u)) / 1.1 'Shantell Sans', sans-serif;
			}

			.markdown3-guide .text {
				top: calc(24 * var(--u));
				font: calc(6.4 * var(--u)) / 1.3 'Shantell Sans', sans-serif;
			}

			.markdown3-guide .text.last {
				top: calc(84 * var(--u));
			}

			.markdown3-guide .source {
				z-index: 2;
				background: color-mix(in oklch, var(--cream) 85%, var(--yellow));
				clip-path: circle(calc(27 * var(--u)) at calc((var(--lx) - 9) * var(--u)) calc((var(--ly) - 9) * var(--u)));
				font-family: var(--font-mono);
				pointer-events: none;
			}

			.markdown3-guide .source p {
				font-family: var(--font-mono);
				font-weight: 500;
			}

			.markdown3-guide .source .title {
				font-size: calc(10 * var(--u));
			}

			.markdown3-guide .source .text {
				font-size: calc(5.6 * var(--u));
			}

			.markdown3-guide .source b {
				color: var(--figure-error);
			}

			.markdown3-guide .tag {
				top: calc(57 * var(--u));
				left: calc(118 * var(--u));
				padding: 0 calc(1 * var(--u));
				background: color-mix(in oklch, var(--pink) 60%, var(--cream));
				font: 700 calc(7 * var(--u)) var(--font-mono);
			}

			.markdown3-guide button {
				padding: 0;
				border: 0;
				background: none;
				color: inherit;
				font: inherit;
				-webkit-tap-highlight-color: transparent;
			}

			.markdown3-guide .beetle {
				position: absolute;
				left: calc((112 - var(--walk)) * var(--u));
				top: calc(34 * var(--u));
				width: calc(52 * var(--u));
				height: calc(52 * var(--u));
				background: url(/examples/ink/pages-markdown3-beetle.svg) 0 0 / 100% 100% no-repeat;
				cursor: pointer;
				rotate: calc(var(--walk) * 6deg);
				transition: left 380ms ease-in-out, rotate 380ms ease-in-out;
				--glow: var(--yellow);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 4px var(--glow));
			}

			.markdown3-guide .beetle:is(:hover, :focus-visible) {
				--glow: var(--pink);
			}

			.markdown3-guide .lens {
				position: absolute;
				z-index: 3;
				left: calc((var(--lx) - 36) * var(--u));
				top: calc((var(--ly) - 36) * var(--u));
				width: calc(83 * var(--u));
				height: calc(83 * var(--u));
				background: url(/examples/ink/pages-markdown3-lens.svg) 0 0 / 100% 100% no-repeat;
				cursor: grab;
				touch-action: none;
				--glow: var(--yellow);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 3px var(--glow));
			}

			.markdown3-guide .lens:is(:hover, :focus-visible) {
				--glow: var(--pink);
			}

			.markdown3-guide .lens:focus-visible {
				outline: 2px dashed var(--on-accent);
				outline-offset: 2px;
				border-radius: 50%;
			}

			.markdown3-guide[data-dragging='yes'] .lens {
				cursor: grabbing;
			}

			@media (prefers-reduced-motion: reduce) {
				.markdown3-guide .beetle {
					transition: none;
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
