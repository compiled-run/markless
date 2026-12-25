import { state } from '@markless/core';
import TornPaper from '../torn-paper.tsrx';
import { CLEARED, describePart, RELOADED, stepPart } from './model.ts';
import { art } from './printout.art.ts';

/** Moves the one tab stop to `key`'s button, focusing it when asked. */
function rove(group: Element, key: string, focus: boolean) {
	for (const button of group.querySelectorAll<HTMLButtonElement>('button.part')) {
		button.tabIndex = button.dataset.key === key ? 0 : -1;
		if (focus && button.dataset.key === key) button.focus();
	}
}

export default function PrintoutAnatomy() @{
	const page = art.page;
	let part = state('');
	let guests = state('full');
	let said = state('');

	const pick = (key: string) => {
		if (part === key) return;
		part = key;
		said = describePart(key, guests === 'empty' ? 'empty' : 'full');
	};

	<figure
		class="anatomy"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			said = guests === 'empty' ? RELOADED : 'Nothing selected.';
			part = '';
			guests = 'full';
		}}
	>
		<div class="stage" data-part={part} data-guests={guests}>
			<div class="print">
				<TornPaper bounds="inset:0" />
				<svg class="scene" viewBox={'0 0 ' + art.view.width + ' ' + art.view.height} style={'--type:' + art.fontSize + 'px'} aria-hidden="true">
					@for (const mark of art.parts; key mark.key) {
						<path class={(mark.swipe ? 'mark swipe on-' : 'mark bracket on-') + mark.key} d={mark.mark.d} style={'stroke-width:' + (mark.swipe ? mark.mark.width : 1.7) + 'px'} />
					}
					@for (const line of art.lines; key line.key) {
						<g>
							@for (const piece of line.pieces; key piece.key) {
								<text class={(piece.tint === '' ? 'code' : 'code tint') + (piece.lit ? ' on-' + piece.lit : '')} style={piece.tint} x={piece.x} y={line.y}>{piece.text}</text>
							}
						</g>
					}
				</svg>
				<div
					class="parts"
					role="group"
					aria-label="Parts of guest-list.tsrx"
					onClick={(event) => {
						const key = (event.target as HTMLElement).dataset.key;
						if (!key) return;
						rove(event.currentTarget as Element, key, false);
						pick(key);
					}}
					onPointerOver={(event) => {
						const key = (event.target as HTMLElement).dataset.key;
						if (key && event.pointerType === 'mouse') pick(key);
					}}
					onFocusIn={(event) => {
						const key = (event.target as HTMLElement).dataset.key;
						if (key) pick(key);
					}}
					onKeyDown={(event) => {
						if (event.key !== 'ArrowDown' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') return;
						const moves: Record<string, string> = { ArrowDown: stepPart(part, 1), ArrowRight: stepPart(part, 1), ArrowUp: stepPart(part, -1), ArrowLeft: stepPart(part, -1), Home: stepPart('', 1), End: stepPart('', -1) };
						const key = moves[event.key];
						if (!key) return;
						event.preventDefault();
						rove(event.currentTarget as Element, key, true);
						pick(key);
					}}
				>
					@for (const hit of art.parts; key hit.key) {
						<button type="button" class="part" data-key={hit.key} style={hit.hit} tabindex={hit.key === 'guests' ? '0' : '-1'} aria-pressed={part === hit.key ? 'true' : 'false'} aria-label={hit.label} />
					}
				</div>
			</div>
			<div class="page">
				<svg class="screen" viewBox={'0 0 ' + page.width + ' ' + page.height} aria-hidden="true">
					@for (const shape of page.shapes; key shape.key) {
						<path class={shape.cls} d={shape.d} />
					}
					@for (const word of page.texts; key word.key) {
						<text class={word.cls} x={word.x} y={word.y}>{word.text}</text>
					}
					@for (const note of page.notes; key note.key) {
						<text class={note.cls} x={page.noteAt.x} y={page.noteAt.y}>{note.text}</text>
					}
				</svg>
				<button
					type="button"
					class="hit clear"
					style={page.clear}
					aria-label="Clear, on the page: runs the clear function"
					onClick={() => {
						guests = 'empty';
						part = 'if';
						said = CLEARED;
					}}
				/>
				<button
					type="button"
					class="hit reload"
					style={page.reload}
					aria-label="Reload the page"
					title="Reload the page"
					onClick={() => {
						guests = 'full';
						part = '';
						said = RELOADED;
					}}
				>
					<svg viewBox="0 0 24 24" aria-hidden="true">
						<path d="M20 14a8.3 8.3 0 1 1-2-7.8" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
						<path d="M21 2v8h-8z" fill="currentColor" />
					</svg>
				</button>
			</div>
		</div>
		<figcaption class="sr">
			A printout of guest-list.tsrx beside the small page it produces: Ada, Grace and a Clear button. Press a part of the file, or move between parts with
			the arrow keys, to see what it is and what it becomes on the page. Escape clears.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.anatomy {
				margin: var(--flow-block, var(--space-m)) 0;

				@media (max-width: 600px) {
					margin-inline: calc(50% - 50vw + 0.8rem);
					overflow-x: clip;
					padding: 1.2rem 0.25rem 0;
				}
			}

			.stage {
				display: grid;
				grid-template-columns: minmax(0, 7fr) minmax(0, 3fr);
				align-items: center;
				gap: 1.4rem;
				--sheet: color-mix(in oklch, var(--paper) 50%, white);
				--sheet-ink: var(--ink);
				--shade: color-mix(in oklch, var(--ink) 24%, transparent);

				html.dark & {
					--sheet: var(--figure-sheet);
					--shade: var(--figure-shade);
				}

				@media (max-width: 600px) {
					grid-template-columns: minmax(0, 1fr);
				}
			}

			.print,
			.page {
				position: relative;
			}

			.page {
				@media (max-width: 600px) {
					justify-self: center;
					width: min(18rem, 78%);
					margin-top: -0.4rem;
				}
			}

			.scene,
			.screen {
				position: relative;
				display: block;
				width: 100%;
				height: auto;
				overflow: hidden;
			}

			.part,
			.hit {
				position: absolute;
				padding: 0;
				border: 0;
				border-radius: 4px;
				background: none;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			/* Pointing is enough here, so the pointer stays an arrow across the whole sheet. */
			.part {
				cursor: default;
			}

			.part:focus-visible,
			.hit:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 1px;
			}

			.paper {
				fill: var(--sheet);
			}

			.chrome {
				fill: color-mix(in oklch, var(--ink) 10%, var(--sheet));
			}

			.address {
				fill: var(--paper);
			}

			.coral { fill: #ef9879; }
			.honey { fill: #f6ce70; }
			.mint { fill: #8fc7af; }

			.url {
				font: 600 12px 'Shantell Sans', sans-serif;
				fill: var(--ink);
			}

			.reload {
				display: grid;
				place-items: center;
				color: var(--ink);
			}

			.reload svg {
				width: 69%;
			}

			.reload:is(:hover, :focus-visible) {
				background: color-mix(in oklch, var(--ink) 9%, transparent);
			}

			.ink {
				fill: var(--sheet-ink);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.75;
				stroke-linecap: round;
			}

			.shade {
				fill: var(--shade);
			}

			.code {
				font-family: var(--font-mono);
				font-variation-settings: 'MONO' 1, 'CASL' 1;
				font-size: var(--type);
				font-weight: 500;
				white-space: pre;
				fill: var(--sheet-ink);
			}

			.tint {
				fill: var(--c);
			}

			.stage[data-part='guests'] .on-guests,
			.stage[data-part='clear'] .on-clear,
			.stage[data-part='section'] .on-section,
			.stage[data-part='for'] .on-for,
			.stage[data-part='class'] .on-class,
			.stage[data-part='name'] .on-name,
			.stage[data-part='if'] .on-if,
			.stage[data-part='onclick'] .on-onclick {
				--lit: 1;
				--word: var(--on-accent);
			}

			.stage[data-guests='empty'] .full-only,
			.stage[data-guests='full'] .empty-only {
				display: none;
			}

			.mark,
			.wash,
			.ghost,
			.ghost-text,
			.note {
				opacity: var(--lit, 0);
				transition: opacity 160ms ease-out;
			}

			.mark {
				fill: none;
				stroke-linecap: round;
				stroke-linejoin: round;
			}

			.swipe,
			.wash {
				mix-blend-mode: multiply;
				opacity: calc(var(--lit, 0) * 0.75);

				html.dark & {
					mix-blend-mode: normal;
					opacity: var(--lit, 0);
				}
			}

			.swipe {
				stroke: var(--yellow);

				html.dark & {
					stroke: var(--mark);
				}
			}

			.wash {
				fill: var(--yellow);

				html.dark & {
					fill: var(--mark);
				}
			}

			.bracket {
				stroke: var(--sheet-ink);
			}

			.press {
				fill: var(--pink);
				opacity: 0;
				transition: opacity 120ms ease-out;
			}

			.page:has(.clear:hover) .press {
				opacity: 0.6;
			}

			.ui,
			.ghost-text {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 15px;
				fill: var(--word, var(--sheet-ink));
			}

			.host {
				font-weight: 700;
			}

			.mid,
			.note {
				text-anchor: middle;
			}

			.ghost {
				fill: none;
				stroke: var(--sheet-ink);
				stroke-width: 1;
				stroke-dasharray: 3 4;
				stroke-linecap: round;
			}

			.ghost-text {
				fill: var(--sheet-ink);
				opacity: calc(var(--lit, 0) * 0.5);
			}

			.note {
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: 15px;
				letter-spacing: 0.06em;
				fill: var(--ink);
			}

			html.dark .scene {
				.tint {
					fill: var(--cd);
				}
			}

			html.dark .stage[data-part='class'] .code.on-class,
			html.dark .stage[data-part='name'] .code.on-name,
			html.dark .stage[data-part='onclick'] .code.on-onclick {
				fill: var(--on-accent);
			}

			@media (prefers-reduced-motion: reduce) {
				.stage * {
					transition: none !important;
				}
			}

			.sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</figure>
}
