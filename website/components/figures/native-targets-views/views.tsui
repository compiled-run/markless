// A game's start screen on an iPhone: pull the screen protector's tab and the screen comes apart into the views each element became.
import { computed, element, state } from '@markless/core';
import { LAYERS } from './views.ts';

const INK = '/examples/ink/native-targets-';
const OPEN = 50;
const HERO = 'Ash';

export default function ViewLayers() @{
	const stage = element<HTMLDivElement>();
	let pull = state(0);
	let dragging = state(false);
	let moved = state(false);
	let from = state(0);
	let start = state(0);
	let started = state(false);
	const open = computed(() => pull >= OPEN);
	const title = computed(() => (started ? 'Good luck, ' + HERO : 'New game'));

	function grab(event: PointerEvent & { currentTarget: HTMLButtonElement }) {
		event.currentTarget.setPointerCapture(event.pointerId);
		dragging = true;
		moved = false;
		from = event.clientX;
		start = pull;
	}

	function drag(event: PointerEvent) {
		if (!dragging) return;
		const reach = stage.getBoundingClientRect().width * 0.45;
		const next = Math.round(start + ((event.clientX - from) / reach) * 100);
		if (Math.abs(event.clientX - from) > 4) moved = true;
		pull = Math.max(0, Math.min(100, next));
	}

	function drop() {
		if (!dragging) return;
		dragging = false;
		if (!moved) pull = pull >= OPEN ? 0 : 100;
	}

	function nudge(event: KeyboardEvent) {
		if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') event.preventDefault();
		if (event.key === 'ArrowRight' || event.key === 'ArrowUp') pull = Math.min(100, pull + 10);
		if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') pull = Math.max(0, pull - 10);
		if (event.key === 'Home') pull = 0;
		if (event.key === 'End') pull = 100;
		if (event.key === 'Enter' || event.key === ' ') pull = pull >= OPEN ? 0 : 100;
	}

	<figure
		class="view-layers"
		style={'--pull: ' + pull}
		data-open={open ? 'yes' : 'no'}
		data-drag={dragging ? 'yes' : 'no'}
	>
		<div class="stage" el={stage}>
			<div class="phone">
				<img class="frame" src={INK + 'same-iphone.svg'} alt="" />
				<p class="clock">9:41</p>

				<div class="layer" style="--z: 0">
					<div class="main">
						<img class="crest" src={INK + 'views-crest.svg'} alt="" />
					</div>
					<p class="tag" style={'--y: ' + LAYERS[0].y}>
						<code>{LAYERS[0].tag}</code>
						<span>{'iOS: ' + LAYERS[0].ios}</span>
						<span>{'Android: ' + LAYERS[0].android}</span>
					</p>
				</div>

				<div class="layer" style="--z: 1">
					<p class="title">{title}</p>
					<p class="tag" style={'--y: ' + LAYERS[1].y}>
						<code>{LAYERS[1].tag}</code>
						<span>{'iOS: ' + LAYERS[1].ios}</span>
						<span>{'Android: ' + LAYERS[1].android}</span>
					</p>
				</div>

				<div class="layer" style="--z: 2">
					<img class="trailer" src={INK + 'views-trailer.svg'} alt="A trailer page: a dragon over green hills" />
					<p class="tag web" style={'--y: ' + LAYERS[2].y}>
						<code>{LAYERS[2].tag}</code>
						<span>{'iOS: ' + LAYERS[2].ios}</span>
						<span>{'Android: ' + LAYERS[2].android}</span>
					</p>
				</div>

				<div class="layer" style="--z: 3">
					<input class="hero" value={HERO} aria-label="Hero name" readonly tabindex="-1" />
					<p class="tag" style={'--y: ' + LAYERS[3].y}>
						<code>{LAYERS[3].tag}</code>
						<span>{'iOS: ' + LAYERS[3].ios}</span>
						<span>{'Android: ' + LAYERS[3].android}</span>
					</p>
				</div>

				<div class="layer" style="--z: 4">
					<button class="start" onClick={() => (started = true)}>Start</button>
					<p class="tag" style={'--y: ' + LAYERS[4].y}>
						<code>{LAYERS[4].tag}</code>
						<span>{'iOS: ' + LAYERS[4].ios}</span>
						<span>{'Android: ' + LAYERS[4].android}</span>
					</p>
					<button
						class="tab"
						role="slider"
						aria-label="Pull the screen apart"
						aria-valuemin="0"
						aria-valuemax="100"
						aria-valuenow={pull}
						onPointerDown={grab}
						onPointerMove={drag}
						onPointerUp={drop}
						onPointerCancel={drop}
						onKeyDown={nudge}
					>
						<img src={INK + 'views-tab.svg'} alt="" />
					</button>
				</div>
			</div>
		</div>
		<ol class="legend" aria-hidden="true">
			<li class="head">
				<span />
				<span>iOS</span>
				<span>Android</span>
			</li>
			@for (const layer of LAYERS; key layer.tag) {
				<li class={layer.tag === '<iframe>' ? 'web' : ''}>
					<code>{layer.tag}</code>
					<span>{layer.ios}</span>
					<span>{layer.android}</span>
				</li>
			}
		</ol>
		<p class="sr" aria-live="polite">
			{open ? 'The screen is apart: each element is its own view, and the iframe is a web view.' : 'The screen is together.'}
		</p>
		<style>
			.view-layers {
				margin: var(--space-m) 0;
				container: view-layers / inline-size;
				user-select: none;
			}

			.view-layers .stage {
				position: relative;
				height: min(74cqi, 34rem);
				perspective: 1800px;
				--shift: 0.3cqi;
				perspective-origin: 40% 40%;
				touch-action: pan-y;
			}

			.view-layers .phone {
				position: absolute;
				top: 2%;
				left: 50%;
				height: 92%;
				aspect-ratio: 352 / 724;
				container-type: size;
				--u: calc(100cqh / 724);
				--spread: 1.45;
				transform-style: preserve-3d;
				translate: calc(-50% - var(--pull) * var(--shift)) 0;
				rotate: y calc(var(--pull) * 0.5deg);
			}

			.view-layers .frame {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				pointer-events: none;
				translate: 0 0 -1px;
			}

			.view-layers .clock {
				position: absolute;
				top: calc(34 * var(--u));
				left: calc(52 * var(--u));
				margin: 0;
				font-size: calc(17 * var(--u));
				font-weight: 800;
				color: var(--ink);
				translate: 0 0 -1px;
			}

			.view-layers .layer {
				position: absolute;
				left: calc(22 * var(--u));
				top: calc(22 * var(--u));
				width: calc(300 * var(--u));
				height: calc(660 * var(--u));
				border-radius: calc(44 * var(--u));
				outline: 1.5px dashed transparent;
				transform-style: preserve-3d;
				translate: 0 0 calc((var(--pull) * var(--spread) + 0.5) * var(--z) * var(--u));
				pointer-events: none;
				--sheet: color-mix(in oklch, var(--paper) 45%, white);

				html.dark & {
					--sheet: var(--figure-sheet);
				}
			}

			.view-layers[data-open='yes'] .layer:not(:first-of-type) {
				outline-color: color-mix(in oklch, var(--ink) 45%, transparent);
			}

			.view-layers .layer > * {
				pointer-events: auto;
			}

			.view-layers .main {
				position: absolute;
				inset: 0;
				border-radius: inherit;
				background: var(--sheet);
				pointer-events: none;
			}

			.view-layers .crest {
				position: absolute;
				left: calc(92 * var(--u));
				top: calc(64 * var(--u));
				width: calc(116 * var(--u));
			}

			.view-layers .title {
				position: absolute;
				left: 0;
				right: 0;
				top: calc(180 * var(--u));
				margin: 0;
				font-size: calc(30 * var(--u));
				font-weight: 800;
				text-align: center;
				color: var(--ink);
				white-space: nowrap;
			}

			.view-layers .trailer {
				position: absolute;
				left: calc(18 * var(--u));
				top: calc(240 * var(--u));
				width: calc(264 * var(--u));
				pointer-events: none;
			}

			.view-layers .hero {
				position: absolute;
				left: calc(18 * var(--u));
				top: calc(428 * var(--u));
				box-sizing: border-box;
				width: calc(264 * var(--u));
				height: calc(54 * var(--u));
				padding: 0 calc(14 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(12 * var(--u));
				background: var(--sheet);
				color: var(--ink);
				font: inherit;
				font-size: max(calc(20 * var(--u)), 16px);
				pointer-events: none;
			}

			.view-layers .start:focus-visible,
			.view-layers .tab:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
			}

			.view-layers .start {
				position: absolute;
				left: calc(18 * var(--u));
				top: calc(530 * var(--u));
				width: calc(264 * var(--u));
				height: calc(58 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(14 * var(--u));
				background: var(--pink);
				color: var(--on-accent);
				font: inherit;
				font-size: calc(24 * var(--u));
				font-weight: 800;
				cursor: pointer;
			}

			.view-layers .start:active {
				translate: 0 2px;
			}

			.view-layers .tab {
				position: absolute;
				left: calc(296 * var(--u));
				top: calc(84 * var(--u));
				width: calc(70 * var(--u));
				height: calc(60 * var(--u));
				padding: 0;
				border: 0;
				background: none;
				cursor: grab;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
			}

			.view-layers[data-drag='yes'] .tab {
				cursor: grabbing;
			}

			.view-layers .tab img {
				width: 100%;
				pointer-events: none;
			}

			.view-layers .tag {
				position: absolute;
				left: calc(318 * var(--u));
				top: calc(var(--y) * var(--u));
				display: grid;
				margin: 0;
				padding: calc(6 * var(--u)) calc(12 * var(--u));
				border: 2px solid var(--ink);
				border-radius: calc(10 * var(--u));
				background: var(--sheet);
				color: var(--ink);
				font-size: calc(19 * var(--u));
				line-height: 1.25;
				white-space: nowrap;
				opacity: calc((var(--pull) - 40) / 40);
				rotate: y calc(var(--pull) * -0.5deg);
				transform-origin: left center;
				pointer-events: none;
			}

			.view-layers .tag code {
				font-family: var(--font-mono);
				font-size: calc(17 * var(--u));
				opacity: 0.75;
			}

			.view-layers .tag span:first-of-type {
				font-weight: 800;
			}

			.view-layers .tag.web code {
				color: var(--on-accent);
			}

			.view-layers .tag.web {
				background: color-mix(in oklch, var(--yellow) 60%, var(--cream));
				color: var(--on-accent);
			}

			.view-layers .legend {
				display: none;
			}

			@container view-layers (max-width: 560px) {
				.view-layers .stage {
					height: 112cqi;
					--shift: 0.18cqi;
				}

				.view-layers .phone {
					--spread: 0.8;
					rotate: y calc(var(--pull) * 0.4deg);
				}

				.view-layers .tag {
					display: none;
				}

				.view-layers .legend {
					display: grid;
					grid-template-columns: auto auto auto;
					gap: 0.15rem 0.6rem;
					justify-content: center;
					margin: 0.5rem 0 0;
					padding: 0;
					list-style: none;
					font-size: 0.85rem;
					opacity: calc((var(--pull) - 40) / 40);
				}

				.view-layers .legend li {
					display: contents;
				}

				.view-layers .legend code {
					font-family: var(--font-mono);
					font-size: 0.8rem;
				}

				.view-layers .legend .head span {
					font-weight: 400;
					opacity: 0.7;
				}

				.view-layers .legend span:first-of-type {
					font-weight: 800;
				}

				.view-layers .legend .web span {
					background: color-mix(in oklch, var(--yellow) 60%, var(--cream));
					color: var(--on-accent);
				}
			}

			.view-layers .sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}

			@media (prefers-reduced-motion: no-preference) {
				.view-layers:not([data-drag='yes']) :is(.phone, .layer) {
					transition:
						translate 420ms cubic-bezier(0.3, 0.7, 0.4, 1),
						rotate 420ms cubic-bezier(0.3, 0.7, 0.4, 1),
						outline-color 200ms ease;
				}
			}
		</style>
	</figure>
}
