import { state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { beat, result, slide, turn } from './model.ts';
import { art } from './finish.art.ts';
import INK from './finish.ink.svg?url';

export default function Finish() @{
	let page = state(result(0));
	let pull = state<ReturnType<typeof slide> | null>(null);

	function next() {
		page = result(turn(page.index, 1, 2), page.visit + 1);
	}
	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			pull = null;
			page = result(0);
		}
		if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
		event.preventDefault();
		next();
	}

	<figure class="anatomy race" data-bib={page.bib} data-beat={beat(page.visit)}>
		<button
			type="button"
			aria-label={'Bib ' + page.bib + '. Show the next finish photo'}
			onPointerDown={(event) => {
				if (event.isPrimary && event.button === 0) {
					capture(event);
					pull = slide(event.clientX, event.clientX);
				}
			}}
			onPointerMove={(event) => {
				if (event.isPrimary && pull) pull = slide(pull.start, event.clientX);
			}}
			onPointerUp={(event) => {
				if (event.isPrimary && pull !== null) {
					pull = null;
					next();
				}
			}}
			onPointerCancel={() => (pull = null)}
			onClick={(event) => {
				if (event.detail === 0) next();
			}}
			onKeyDown={keys}
		>
			<svg viewBox="0 0 364 337" aria-hidden="true" style={{ '--drag': (pull?.offset ?? 0) + 'px' }}>
				<g transform="scale(2)">
					@for (const layer of art.film; key layer.id) {
						<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
				</g>
				<g class="photo">
					<g transform="scale(2)" class="hare">
						@for (const layer of art.hare; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
					<g transform="scale(2)" class="turtle">
						@for (const layer of art.turtle; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
					<text class="bib" x="184" y="184">{page.bib}</text>
				</g>
			</svg>
		</button>
		<svg viewBox="364 0 316 337" aria-hidden="true" class="cup">
			<g transform="scale(2)">
				@for (const layer of art.prize; key layer.id) {
					<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
				}
			</g>
			<text class="local" x="521" y="38">http.locals.runner</text>
			<text class="name" x="521" y="84">{page.locals.runner}</text>
			<text class="engraving" x="521" y="192">{page.locals.runner}</text>
		</svg>
		<figcaption aria-live="polite">{page.said}</figcaption>
		<style>
			.race { display: flex; position: relative; margin: var(--space-m) 0; }
			svg { display: block; width: 100%; stroke-width: 0.52; stroke-linecap: round; pointer-events: none; }
			.cup { width: 46.47%; }
			button {
				width: 53.53%;
				padding: 0;
				background: none;
				border: none;
				cursor: grab;
				touch-action: pan-y;
				user-select: none;
			}
			button:active { cursor: grabbing; }
			button:focus-visible { outline: 2px dashed var(--ink); }
			text { fill: var(--ink); text-anchor: middle; font-weight: 750; font-size: 32px; }
			.local { font: 600 24px var(--font-mono, monospace); }
			.name, .engraving { fill: var(--on-accent); }
			.engraving { font-weight: 850; font-size: 35px; }
			[data-bib='21'] .turtle, [data-bib='84'] .hare { display: none; }
			@media (prefers-reduced-motion: no-preference) {
				button { overflow: hidden; }
				button svg { translate: var(--drag) 0; }
				[data-beat='odd'] .photo { animation: next-photo 230ms ease-out both; }
				[data-beat='even'] .photo { animation: first-photo 230ms ease-out both; }
				[data-beat='odd'] .engraving { animation: engrave 220ms 120ms both; }
				[data-beat='even'] .engraving { animation: etch 220ms 120ms both; }
				@keyframes next-photo { from { opacity: 0; transform: translateX(74px); } }
				@keyframes first-photo { from { opacity: 0; transform: translateX(74px); } }
				@keyframes engrave { from { clip-path: inset(0 100% 0 0); } }
				@keyframes etch { from { clip-path: inset(0 100% 0 0); } }
			}
			figcaption { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
		</style>
	</figure>
}
