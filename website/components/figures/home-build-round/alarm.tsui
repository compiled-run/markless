import { state } from '@markless/core';
import '../home-round/palette.css';
import { shift, slide, take, type Pull } from './pull.ts';
import { art } from './alarm.art.ts';
import INK from './alarm.ink.svg?url';

export default function Alarm() @{
	let seven = state(false);
	let drag = state<Pull | null>(null);

	function move(toEnd: boolean) {
		seven = toEnd;
		drag = null;
	}

	<figure class="anatomy cafe-ink" data-build-figure="alarm"
		data-end={seven ? 'yes' : 'no'}
		data-held={drag ? 'yes' : 'no'}
		style={{ '--turn': slide(seven ? 1 : 0, drag?.distance ?? 0, 154) }}
		onKeyDown={(event) => {
			if (event.key === 'Escape' || event.key === 'ArrowLeft') move(false);
			if (event.key === 'ArrowRight') move(true);
		}}
	>
		<svg viewBox="32 0 594 438" aria-hidden="true">
			@for (const piece of art; key piece.name) {
				<g class={piece.name}>
					<g transform="scale(2)">
						@for (const layer of piece.layers; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			}
			<text x="326" y="130">12</text>
			<text x="374" y="143">1</text>
			<text x="408" y="178">2</text>
			<text x="421" y="225">3</text>
			<text x="408" y="273">4</text>
			<text x="374" y="307">5</text>
			<text x="326" y="320">6</text>
			<text x="279" y="307" class="letter">7</text>
			<text x="244" y="273">8</text>
			<text x="231" y="225">9</text>
			<text x="244" y="178">10</text>
			<text x="278" y="143">11</text>
		</svg>
		<button
			type="button"
			aria-label="Move the clock between six and seven"
			aria-pressed={seven}
			onPointerDown={(event) => drag = take(event, 272, 'x')}
			onPointerMove={(event) => {
				if (drag?.pointer === event.pointerId) drag = shift(drag, event.clientX, -154, 154);
			}}
			onPointerUp={(event) => {
				if (drag?.pointer !== event.pointerId) return;
				move(!seven);
			}}
			onPointerCancel={() => drag = null}
			onClick={(event) => {
				if (!event.detail) move(!seven);
			}}
		/>
		<figcaption aria-live="polite">{seven ? 'The bells ring at seven, the time marked by the alarm hand.' : 'It is six. The alarm hand is set for seven.'}</figcaption>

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
			button { left: 26%; top: 20%; width: 46%; height: 64%; border-radius: 50%; }
			.hour, .minute { transform-origin: 326px 218px; }
			.hour { rotate: calc(30deg * var(--turn)); }
			.minute { rotate: calc(360deg * var(--turn)); }
			.ring { opacity: 0; }
			[data-end=yes][data-held=no] .ring { opacity: 1; }
			@media (prefers-reduced-motion: no-preference) {
				[data-held=no] .hour, [data-held=no] .minute { transition: rotate 530ms ease-in-out; }
				[data-end=yes][data-held=no] .ring { transition: opacity 130ms 480ms; }
				[data-end=yes][data-held=no] .bells { animation: clang 85ms 500ms 5 alternate; }
				@keyframes clang { from { translate: -4px; } to { translate: 4px; } }
			}
		</style>
	</figure>
}
