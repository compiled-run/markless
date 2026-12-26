import { state } from '@markless/core';
import '../home-round/palette.css';
import { shift, slide, take, type Pull } from './pull.ts';
import { art } from './rail.art.ts';
import INK from './rail.ink.svg?url';

export default function Rail() @{
	let arrived = state(false);
	let drag = state<Pull | null>(null);

	function move(toEnd: boolean) {
		arrived = toEnd;
		drag = null;
	}

	<figure class="anatomy cafe-ink" data-build-figure="rail"
		data-end={arrived ? 'yes' : 'no'}
		data-held={drag ? 'yes' : 'no'}
		style={{ '--turn': slide(arrived ? 1 : 0, drag?.distance ?? 0, 331) }}
		onKeyDown={(event) => {
			if (event.key === 'Escape' || event.key === 'ArrowLeft') move(false);
			if (event.key === 'ArrowRight') move(true);
		}}
	>
		<svg viewBox="0 0 680 346" aria-hidden="true">
			@for (const piece of art; key piece.name) {
				<g class={piece.name}>
					<g transform="scale(2)">
						@for (const layer of piece.layers; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			}
			<text x="310" y="94" class="letter">CAFÉ EXPRESS</text>
			<text x="146" y="249">Union</text>
			<text x="313" y="249">Park</text>
			<text class="last" x="474" y="249">Harbor</text>
		</svg>
		<button
			type="button"
			aria-label="Slide the train along the route"
			aria-pressed={arrived}
			onPointerDown={(event) => drag = take(event, 139, 'x')}
			onPointerMove={(event) => {
				if (drag?.pointer === event.pointerId) drag = shift(drag, event.clientX, -331, 331);
			}}
			onPointerUp={(event) => {
				if (drag?.pointer !== event.pointerId) return;
				move(Math.abs(drag.distance) < 7 ? !arrived : drag.distance > 0);
			}}
			onPointerCancel={() => drag = null}
			onClick={(event) => {
				if (!event.detail) move(!arrived);
			}}
		/>
		<figcaption aria-live="polite">{arrived ? 'The train followed the printed route from Union to Harbor.' : 'The train is at Union. The ticket shows its route to Harbor.'}</figcaption>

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
			button { left: calc(11.8% + var(--turn) * 48.68%); top: 32%; width: 20.4%; height: 31%; }
			.train { translate: calc(var(--turn) * 331px); }
			.arrival { opacity: 0; }
			[data-end=yes][data-held=no] .arrival { opacity: 1; }
			[data-end=yes][data-held=no] .last { fill: var(--on-accent); }
			@media (prefers-reduced-motion: no-preference) {
				[data-held=no] .train { transition: translate 660ms ease-in-out; }
				[data-end=yes] .arrival { transition: opacity 150ms 520ms; }
				[data-end=yes] .last { transition: fill 150ms 520ms; }
			}
		</style>
	</figure>
}
