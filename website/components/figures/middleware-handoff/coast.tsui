import { state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { beat, postcard, slide, turn } from './model.ts';
import { art } from './coast.art.ts';
import INK from './coast.ink.svg?url';

export default function Coast() @{
	let page = state(postcard(0));
	let drag = state<ReturnType<typeof slide> | null>(null);

	function flip(direction: number) {
		page = postcard(turn(page.index, direction, 3), page.visit + 1);
	}
	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			drag = null;
			page = postcard(0);
		}
		if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
		event.preventDefault();
		flip(event.key === 'ArrowRight' ? 1 : -1);
	}

	<figure class="anatomy postcard" data-language={page.locals.language} data-beat={beat(page.visit)}>
		<div class="card">
			<button
				type="button"
				aria-label={page.message + ' Turn the postcard for another language.'}
				onPointerDown={(event) => {
					if (!event.isPrimary || event.button !== 0) return;
					capture(event);
					drag = slide(event.clientX, event.clientX);
				}}
				onPointerMove={(event) => {
					if (event.isPrimary && drag) drag = slide(drag.start, event.clientX);
				}}
				onPointerUp={(event) => {
					if (!event.isPrimary || !drag) return;
					flip(event.clientX > drag.start + 8 ? -1 : 1);
					drag = null;
				}}
				onPointerCancel={() => (drag = null)}
				onClick={(event) => {
					if (event.detail === 0) flip(1);
				}}
				onKeyDown={keys}
			/>
			<svg viewBox="0 0 680 355" aria-hidden="true" style={{ '--tilt': (drag?.offset ?? 0) + 'deg' }}>
				<g transform="scale(2)">
					@for (const layer of art.paper; key layer.id) {
						<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
				</g>
				<text class="local" x="355" y="59">http.locals</text>
				<text class="local" x="355" y="94">.language</text>
				<text class="stamp" x="595" y="85">{page.locals.language}</text>
				<text class="message" x="489" y="196">{page.message}</text>
				<g class="turn">
					<g transform="scale(2)">
						@for (const layer of art.corner; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			</svg>
		</div>
		<figcaption aria-live="polite">{page.said}</figcaption>
		<style>
			.postcard { position: relative; margin: var(--space-m) 0; }
			.card { position: relative; user-select: none; }
			button {
				position: absolute;
				inset: 0;
				display: block;
				width: 100%;
				padding: 0;
				background: none;
				border: none;
				font: inherit;
				cursor: grab;
				touch-action: pan-y;
				user-select: none;
			}
			button:active { cursor: grabbing; }
			button:focus-visible { outline: 2px dashed var(--ink); }
			svg { display: block; width: 100%; stroke-width: 0.52; stroke-linecap: round; pointer-events: none; }
			text { fill: var(--ink); text-anchor: middle; }
			.local { font: 600 26px var(--font-mono, monospace); text-anchor: start; }
			.stamp { font: 700 31px var(--font-mono, monospace); fill: var(--on-accent); }
			.message { font-size: 64px; font-weight: 650; }
			@media (prefers-reduced-motion: no-preference) {
				.card { perspective: 1000px; }
				svg { rotate: y var(--tilt); }
				[data-beat='odd'] svg { animation: turn-card 325ms ease-out; }
				[data-beat='even'] svg { animation: turn-again 325ms ease-out; }
				[data-beat='odd'] .message { animation: write-card 200ms 130ms both; }
				[data-beat='even'] .message { animation: rewrite-card 200ms 130ms both; }
				@keyframes turn-card { from { transform: rotateY(80deg); } }
				@keyframes turn-again { from { transform: rotateY(80deg); } }
				@keyframes write-card { from { opacity: 0; } }
				@keyframes rewrite-card { from { opacity: 0; } }
			}
			figcaption { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
		</style>
	</figure>
}
