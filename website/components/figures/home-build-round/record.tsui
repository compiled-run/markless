import { state } from '@markless/core';
import '../home-round/palette.css';
import { shift, slide, take, type Pull } from './pull.ts';
import { art } from './record.art.ts';
import INK from './record.ink.svg?url';

export default function Record() @{
	let played = state(false);
	let drag = state<Pull | null>(null);

	function move(toEnd: boolean) {
		played = toEnd;
		drag = null;
	}

	<figure class="anatomy cafe-ink" data-build-figure="record"
		data-end={played ? 'yes' : 'no'}
		data-held={drag ? 'yes' : 'no'}
		style={{ '--turn': slide(played ? 1 : 0, drag?.distance ?? 0, 139) }}
		onKeyDown={(event) => {
			if (event.key === 'Escape' || event.key === 'ArrowLeft') move(false);
			if (event.key === 'ArrowRight') move(true);
		}}
	>
		<svg viewBox="0 0 680 375" aria-hidden="true">
			@for (const piece of art; key piece.name) {
				<g class={piece.name}>
					<g transform="scale(2)">
						@for (const layer of piece.layers; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			}
			<text x="326" y="272">SIDE A</text>
		</svg>
		<button
			type="button"
			aria-label="Turn the music box crank"
			aria-pressed={played}
			onPointerDown={(event) => drag = take(event, 130, 'y')}
			onPointerMove={(event) => {
				if (drag?.pointer === event.pointerId) drag = shift(drag, event.clientY, -139, 139);
			}}
			onPointerUp={(event) => {
				if (drag?.pointer !== event.pointerId) return;
				move(!played);
			}}
			onPointerCancel={() => drag = null}
			onClick={(event) => {
				if (!event.detail) move(!played);
			}}
		/>
		<figcaption aria-live="polite">{played ? 'The punched strip moved through the comb and played the notes.' : 'The holes already mark the notes.'}</figcaption>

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
			button { left: 67%; top: 39%; width: 19%; height: 56%; }
			.crank { transform-origin: 482px 258px; rotate: calc(var(--turn) * 360deg); }
			.score { translate: calc(-68px * var(--turn)); }
			.song { opacity: 0; }
			[data-end=yes] .song { opacity: 1; }
			@media (prefers-reduced-motion: no-preference) {
				[data-held=no] .crank { transition: rotate 710ms ease-in-out; }
				[data-held=no] .score { transition: translate 710ms ease-in-out; }
				[data-end=yes] .song { animation: notes 660ms ease-out; }
				@keyframes notes { from { translate: 0 30px; opacity: 0; } }
			}
		</style>
	</figure>
}
