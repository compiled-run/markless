import { state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { beat, comic, slide } from './model.ts';
import { art } from './strip.art.ts';
import INK from './strip.ink.svg?url';

export default function Strip() @{
	let page = state(comic(0));
	let drag = state<ReturnType<typeof slide> | null>(null);

	function change() {
		drag = null;
		page = comic(page.visit + 1);
	}
	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			drag = null;
			page = comic(0);
		}
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		if ((event.key === 'ArrowRight') !== page.locals.member) change();
	}

	<figure class="anatomy strip" data-beat={beat(page.visit)} data-member={page.locals.member ? 'yes' : 'no'}>
		<button
			type="button"
			role="switch"
			aria-label="Guest or member. Switch on for the member’s comic."
			aria-checked={page.locals.member ? 'true' : 'false'}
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
				if (Math.abs(drag.offset) < 6 || (drag.offset > 0) !== page.locals.member) change();
				else drag = null;
			}}
			onPointerCancel={() => (drag = null)}
			onClick={(event) => {
				if (event.detail === 0) change();
			}}
			onKeyDown={keys}
		>
			<svg viewBox="0 0 680 308" aria-hidden="true">
				<text x="271" y="47" text-anchor="end">Guest</text>
				<text x="407" y="47">Member</text>
				<g transform="scale(2)">
					@for (const layer of art.track; key layer.id) {
						<use class="track" href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
					<g class="thumb" style={{ '--x': Math.min(23, Math.max(0, (page.locals.member ? 23 : 0) + (drag?.offset ?? 0) / 2)) + 'px' }}>
						@for (const layer of art.thumb; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
					@for (const layer of art.preview; key layer.id) {
						<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
					<g class="ending">
						@for (const layer of art.ending; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
					<g class="cover">
						@for (const layer of art.cover; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			</svg>
		</button>
		<figcaption aria-live="polite">{page.said}</figcaption>
		<style>
			.strip {
				position: relative;
				margin: var(--space-m) 0;
				--lock: color-mix(in oklch, var(--purple) 52%, var(--cream));
				--tide: color-mix(in oklch, skyblue 52%, var(--cream));
				--whale: color-mix(in oklch, cornflowerblue 70%, var(--cream));
			}
			button {
				display: block;
				background: none;
				border: none;
				padding: 0;
				font: inherit;
				width: 100%;
				cursor: pointer;
				touch-action: pan-y;
				user-select: none;
			}
			button:focus-visible { outline: 2px dashed var(--ink); }
			svg { display: block; width: 100%; pointer-events: none; stroke-width: 0.55; stroke-linecap: round; }
			text { fill: var(--ink); font-size: 33px; font-weight: 700; }
			html.dark .track, html.dark .thumb {
				--ink: var(--on-accent);
				--figure-sheet: var(--cream);
			}
			.thumb { transform: translateX(var(--x)); }
			[data-member='no'] .ending, [data-member='yes'] .cover { display: none; }
			@media (prefers-reduced-motion: no-preference) {
				.thumb { transition: transform 110ms ease-out; }
				button:active .thumb { transition: none; }
				.ending { animation: surface 245ms ease-out; transform-origin: 266px 145px; }
				@keyframes surface { from { transform: scaleY(0.84); opacity: 0; } }
			}
			figcaption { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
		</style>
	</figure>
}
