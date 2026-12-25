import { state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { beat, greeting, guest, slide, turn } from './model.ts';
import { art } from './daisy.art.ts';
import { art as accounts } from './accounts.art.ts';
import INK from './daisy.ink.svg?url';
import PEOPLE from './accounts.ink.svg?url';

export default function Daisy() @{
	let page = state(greeting(guest));
	let drag = state<ReturnType<typeof slide> | null>(null);

	function choose(direction: number) {
		drag = null;
		page = greeting(turn(page.index, direction, guest + 1), page.visit + 1);
	}

	function release(event: PointerEvent) {
		if (!event.isPrimary || !drag || !(event.currentTarget instanceof HTMLElement)) return;
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const dx = event.clientX - drag.start;
		const back = Math.abs(dx) > 8 ? dx > 0 : event.clientX < left + width / 3;
		choose(back ? -1 : 1);
	}

	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			drag = null;
			page = greeting(guest);
		}
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		choose(event.key === 'ArrowRight' ? 1 : -1);
	}

	<figure class="anatomy daisy" data-beat={beat(page.visit)} data-account={page.index}>
		<button
			type="button"
			aria-label={page.reader + '. Swipe the photo or press for a different visitor.'}
			onPointerDown={(event) => {
				if (!event.isPrimary || event.button !== 0) return;
				capture(event);
				drag = slide(event.clientX, event.clientX);
			}}
			onPointerMove={(event) => {
				if (event.isPrimary && drag) drag = slide(drag.start, event.clientX);
			}}
			onPointerUp={release}
			onPointerCancel={() => (drag = null)}
			onClick={(event) => {
				if (event.detail === 0) choose(1);
			}}
			onKeyDown={keys}
		/>
		<svg viewBox="0 0 680 291" aria-hidden="true">
			<g transform="scale(2)">
				@for (const layer of art.stack; key layer.id) {
					<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
				}
				@for (const layer of art.plant; key layer.id) {
					<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
				}
				@for (const face of art.faces; key face.index) {
					<g data-face={face.index}>
						@for (const layer of face.layers; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				}
			</g>
			<g class="photo" style={{ '--dx': (drag?.offset ?? 0) + 'px', '--tilt': (drag?.offset ?? 0) / 5 + 'deg' }}>
				<g transform="scale(2)">
					@for (const layer of art.card; key layer.id) {
						<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
				</g>
				@for (const visitor of accounts.visitors; key visitor.index) {
					<g transform="translate(48 57) scale(2.75)" data-face={visitor.index}>
						@for (const layer of visitor.parts; key layer.id) {
							<use href={PEOPLE + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				}
				<text class="name" x="120" y="235">{page.reader}</text>
			</g>
			<g class="answer">
				<g transform="scale(2)">
					@for (const layer of art.bubble; key layer.id) {
						<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
				</g>
				<text x="359" y="133">{page.message}</text>
			</g>
		</svg>
		<figcaption aria-live="polite">{page.said}</figcaption>
		<style>
			.daisy {
				position: relative;
				margin: var(--space-m) 0;
				--apricot: color-mix(in oklch, var(--highlight) 58%, var(--cream));
			}
			button {
				position: absolute;
				inset: 9% 66% 8% 2%;
				background: none;
				border: none;
				padding: 0;
				font: inherit;
				cursor: grab;
				touch-action: pan-y;
				user-select: none;
			}
			button:active { cursor: grabbing; }
			button:focus-visible { outline: 2px dashed var(--ink); }
			svg { display: block; width: 100%; pointer-events: none; stroke-width: 0.5; stroke-linecap: round; }
			text { fill: var(--ink); text-anchor: middle; font-size: 45px; font-weight: 700; }
			.name { font-size: 30px; }
			[data-face] { display: none; }
			[data-account='0'] [data-face='0'],
			[data-account='1'] [data-face='1'],
			[data-account='2'] [data-face='2'] { display: inline; }
			.photo { transform-origin: 120px 233px; }
			button:active + svg .photo { transform: translateX(var(--dx)) rotate(var(--tilt)) translateY(-6px); }
			@media (prefers-reduced-motion: no-preference) {
				.answer { transform-origin: 486px 163px; animation-duration: 240ms; }
				[data-beat='odd'] .answer { animation-name: greet; }
				[data-beat='even'] .answer { animation-name: greet-again; }
				@keyframes greet { from { transform: scale(0.75); opacity: 0; } }
				@keyframes greet-again { from { transform: scale(0.75); opacity: 0; } }
			}
			figcaption { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
		</style>
	</figure>
}
