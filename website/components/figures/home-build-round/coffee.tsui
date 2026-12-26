import { state } from '@markless/core';
import '../home-round/palette.css';
import { shift, slide, take, type Pull } from './pull.ts';
import { art } from './coffee.art.ts';
import INK from './coffee.ink.svg?url';

export default function Coffee() @{
	let brewing = state(false);
	let drag = state<Pull | null>(null);

	function move(toEnd: boolean) {
		brewing = toEnd;
		drag = null;
	}

	<figure class="anatomy cafe-ink" data-build-figure="coffee"
		data-end={brewing ? 'yes' : 'no'}
		data-held={drag ? 'yes' : 'no'}
		style={{ '--turn': slide(brewing ? 1 : 0, drag?.distance ?? 0, 138) }}
		onKeyDown={(event) => {
			if (event.key === 'Escape' || event.key === 'ArrowLeft') move(false);
			if (event.key === 'ArrowRight') move(true);
		}}
	>
		<svg viewBox="0 0 680 396" aria-hidden="true">
			@for (const piece of art; key piece.name) {
				<g class={piece.name}>
					<g transform="scale(2)">
						@for (const layer of piece.layers; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			}
			<text x="279" y="86">Beanshop</text>
		</svg>
		<button
			type="button"
			aria-label="Pull the espresso lever"
			aria-pressed={brewing}
			onPointerDown={(event) => drag = take(event, 192, 'y')}
			onPointerMove={(event) => {
				if (drag?.pointer === event.pointerId) drag = shift(drag, event.clientY, -138, 138);
			}}
			onPointerUp={(event) => {
				if (drag?.pointer !== event.pointerId) return;
				move(!brewing);
			}}
			onPointerCancel={() => drag = null}
			onClick={(event) => {
				if (!event.detail) move(!brewing);
			}}
		/>
		<figcaption aria-live="polite">{brewing ? 'The split spout filled both cups.' : 'Both empty cups are under the spouts.'}</figcaption>

		<style>
			figure {
				position: relative;
				margin: var(--space-m) 0;
				user-select: none;
				-webkit-user-select: none;
			}
			svg {
				display: block;
				width: 100%;
				stroke-width: .32;
				stroke-linecap: round;
				pointer-events: none;
			}
			text {
				font: 750 21px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				fill: var(--ink);
			}
			.letter { fill: var(--on-accent); }
			button {
				position: absolute;
				border: none;
				padding: 0;
				background: none;
				cursor: grab;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
			}
			button:focus-visible { outline: 2px dashed var(--ink); }
			figcaption {
				position: absolute;
				width: 1px;
				height: 1px;
				clip-path: inset(50%);
				overflow: hidden;
			}
			button { left: 68%; top: calc(1% + var(--turn) * 35%); width: 28.2%; height: 27%; }
			.handle { transform-origin: 415px 80px; rotate: calc(var(--turn) * 41deg); }
			.streams, .crema { opacity: 0; }
			[data-end=yes] .crema { opacity: 1; }
			@media (prefers-reduced-motion: no-preference) {
				[data-held=no] .handle { transition: rotate 230ms ease-out; }
				[data-end=yes] .streams { animation: pour 760ms 110ms both; transform-origin: 280px 205px; }
				[data-end=yes] .crema { transition: opacity 460ms 200ms; }
				@keyframes pour {
					0% { opacity: 1; scale: 1 0; }
					16%, 90% { opacity: 1; scale: 1; }
					100% { opacity: 0; }
				}
			}
		</style>
	</figure>
}
