import { state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { accountAt, beat, greeting, guest, turn } from './model.ts';
import { art } from './accounts.art.ts';
import INK from './accounts.ink.svg?url';

export default function Greeting() @{
	let page = state(greeting(guest));
	let pressed = state<{ start: number; index: number } | null>(null);

	function visit(index: number) {
		page = greeting(index, page.visit + 1);
		pressed = null;
	}

	function move(event: PointerEvent, index: number) {
		if (!pressed || !event.isPrimary || !(event.currentTarget instanceof HTMLElement)) return;
		const height = event.currentTarget.getBoundingClientRect().height;
		pressed = { start: pressed.start, index: accountAt(index, event.clientY - pressed.start, height, art.visitors.length) };
	}

	function keys(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			pressed = null;
			page = greeting(guest);
		}
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		event.preventDefault();
		visit(turn(page.index, event.key === 'ArrowDown' ? 1 : -1, art.visitors.length));
	}

	<figure class="anatomy account" data-account={page.index} data-beat={beat(page.visit)} onKeyDown={keys}>
		<div class="picker">
			@for (const visitor of art.visitors; key visitor.index) {
				<button
					type="button"
					aria-label={'Visit as ' + visitor.label}
					aria-pressed={page.index === visitor.index ? 'true' : 'false'}
					data-preview={pressed?.index === visitor.index ? 'yes' : 'no'}
					onPointerDown={(event) => {
						if (!event.isPrimary || event.button !== 0) return;
						capture(event);
						pressed = { start: event.clientY, index: visitor.index };
					}}
					onPointerMove={(event) => move(event, visitor.index)}
					onPointerUp={(event) => {
						if (event.isPrimary && pressed) visit(pressed.index);
					}}
					onPointerCancel={() => (pressed = null)}
					onClick={(event) => {
						if (event.detail === 0) visit(visitor.index);
					}}
				>
					<svg viewBox="0 0 54 52" aria-hidden="true">
						@for (const layer of visitor.parts; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
						<g class="tick">
							@for (const layer of art.check; key layer.id) {
								<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
							}
						</g>
					</svg>
					{visitor.label}
				</button>
			}
		</div>
		<svg viewBox="0 0 680 357" aria-hidden="true" class="assistant">
			<g transform="scale(2)">
				@for (const visitor of art.visitors; key visitor.index) {
					<use href={INK + visitor.arrow} fill="var(--ink)" opacity={page.index === visitor.index ? 1 : 0} />
				}
				<g transform="translate(0 -18)">
					@for (const layer of art.screen; key layer.id) {
						<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
					}
				</g>
			</g>
			<text class="value" x="549" y="79">{page.reader}</text>
			<text x="523" y="175" class="greeting">{page.message}</text>
		</svg>
		<figcaption aria-live="polite">{page.said}</figcaption>
		<style>
			.account {
				position: relative;
				margin: var(--space-m) 0;
				container-type: inline-size;
			}

			svg {
				display: block;
				pointer-events: none;
				stroke-width: 0.52;
				stroke-linecap: round;
			}

			.assistant { width: 100%; }
			.picker {
				position: absolute;
				inset: 2% 68% 3% 0;
				display: grid;
				grid-template-rows: repeat(3, 1fr);
			}

			button {
				display: flex;
				align-items: center;
				padding: 0;
				min-height: 0;
				border: none;
				background: none;
				color: var(--ink);
				font: inherit;
				font-size: 4.1cqw;
				font-weight: 700;
				gap: 1.7cqw;
				touch-action: pan-x;
				cursor: pointer;
				user-select: none;
			}
			button svg { width: 48%; }
			[data-preview='yes'] svg { scale: 0.93; }
			button:focus-visible { outline: 2px dashed var(--ink); }
			button[aria-pressed='false'] .tick { visibility: hidden; }
			text {
				fill: var(--ink);
				font-weight: 700;
				text-anchor: middle;
			}
			.value { font-size: 25px; text-anchor: start; }
			.greeting { font-size: 42px; }
			@media (prefers-reduced-motion: no-preference) {
				[data-beat='odd'] :is(.value, .greeting) { animation-name: write-account; }
				[data-beat='even'] :is(.value, .greeting) { animation-name: rewrite-account; }
				.value, .greeting { animation-duration: 175ms; animation-fill-mode: both; }
				.greeting { animation-delay: 125ms; }
				@keyframes write-account { from { opacity: 0; transform: translateY(-10px); } }
				@keyframes rewrite-account { from { opacity: 0; transform: translateY(-10px); } }
			}
			figcaption { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
		</style>
	</figure>
}
