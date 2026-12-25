import { computed, state } from '@markless/core';
import { asset } from '../../../site-base.ts';
import { INK_MARKS } from '../../docs/ink-marks.ts';
import TornPaper from '../torn-paper.tsrx';
import { BANNER_FS, CODE_FS, describe, FLAG_FS, NAME, NAME_FS, NOTE_FS, ORDER_FS, type Phase } from './model.ts';
import { art } from './name.art.ts';
import INK from './name.ink.svg?url';

export default function NameAnatomy({ simple, torn, buttonArt, ink }: { simple?: boolean; torn?: boolean; buttonArt?: string; ink?: number }) @{
	let phase = state('start');
	let spoken = state('');
	const label = computed(() => (phase === 'clean' ? '↺ show the marks' : '✎ erase the marks'));
	const scenes = simple ? [art.order, art.phone] : [art];

	<figure class="anatomy" data-simple={simple ? 'yes' : undefined} data-ink={ink}>
		<div class="scene" data-phase={phase} aria-hidden="true" style={'--code:' + (simple ? ORDER_FS : CODE_FS) + 'px;--flag:' + FLAG_FS + 'px;--name:' + NAME_FS + 'px;--note:' + NOTE_FS + 'px;--banner:' + BANNER_FS + 'px'}>
			@for (const scene of scenes; key scene.layout) {
				<>
				@if (torn && scene.layout !== 'full') {
					<div class="backdrop" data-layout={scene.layout}>
						<TornPaper bounds={scene.strip} />
					</div>
				}
				<svg class="drawing" data-layout={scene.layout} viewBox={scene.viewBox}>
					@if (!simple) {
						<use class="pencil" href={INK + art.sheet.pencil} />
					}
					@if (!torn) {
						<>
							<use class="shadow-wash" href={INK + scene.sheet.shadow.wash} />
							<use class="hatch deep faint" href={INK + scene.sheet.shadow.far} />
							<use class="hatch deep light" href={INK + scene.sheet.shadow.mid} />
							<use class="hatch deep" href={INK + scene.sheet.shadow.near} />
							<use class="sheet" href={INK + scene.sheet.paper} />
							<use class="hatch faint" href={INK + scene.sheet.tone} />
							<use class="ink" href={INK + scene.sheet.edge} />
						</>
					}
					@if (scene.layout !== 'full') {
						<>
						<g style={scene.rows[0]!.delay}>
							<text class="file original" transform={scene.file}>order.tsx</text>
							<text class="file replacement" transform={scene.file}>{art.code.file.text}</text>
						</g>
						<g class="swipes">
							@for (const swipe of scene.swipes; key swipe.key) {
								<use class="rub" href={INK + swipe.d} style={swipe.style + ';--row:' + swipe.key} />
							}
						</g>
						</>
					} @else {
						<text class="file" transform={art.code.file.m}>{art.code.file.text}</text>
					}
					<g class="code">
						@if (scene.layout !== 'full') {
							@for (const row of scene.rows; key row.key) {
								<g style={row.delay} transform={row.m}>
									@if (row.original) {
										<text class="tok original">
											@for (const token of row.original; key token.key) {
												<tspan class={token.tone}>{token.text}</tspan>
											}
										</text>
									}
									<text class={row.original ? 'tok replacement' : 'tok continuation'}>
										@for (const token of row.tokens; key token.key) {
											<tspan class={token.tone}>{token.text}</tspan>
										}
									</text>
								</g>
							}
						} @else {
							@for (const tok of art.code.tokens; key tok.key) {
								<text class={'tok ' + tok.tone} transform={tok.m}>{tok.text}</text>
							}
						}
					</g>

					<g class="marks">
						@if (!simple) {
							@for (const stop of art.scribbles.stops; key stop.key) {
								@for (const mark of stop.marks; key mark.key) {
									<use class="rub" href={INK + mark.d} style={'--l:' + mark.length + ';--d:' + mark.from + 'ms;--t:' + (mark.to - mark.from) + 'ms'} />
								}
							}
						}
						@for (const flag of scene.flags; key flag.key) {
							<g class="peel" style={flag.peel.style + ';--row:' + flag.key}>
								<use class="hatch deep" href={INK + flag.shadow} />
								<use class="tape" href={INK + flag.tape} />
								<use class="hatch light" href={INK + flag.tapeTone} />
								<use class="tab" href={INK + flag.tab} />
								<use class="ink" href={INK + flag.ink} />
								<text class="flag-text" transform={flag.m}>{flag.label}</text>
								@for (const row of flag.cost.lines; key row.key) {
									<text class="note" text-anchor={flag.cost.anchor} transform={row.m}>{row.text}</text>
								}
							</g>
						}
						@if (!simple) {
							<g class="peel" style={art.card.peel.style}>
								<use class="hatch deep" href={INK + art.card.shadow} />
								<use class="tab" href={INK + art.card.paper} />
								<use class="ink thin" href={INK + art.card.rule} />
								<use class="ink" href={INK + art.card.ink} />
								@for (const row of art.card.lines; key row.key) {
									<text class={row.key === 0 ? 'card-text small' : 'card-text'} transform={row.m}>{row.text}</text>
								}
								<use class="tape" href={INK + art.card.tape} />
								<use class="hatch light" href={INK + art.card.tapeTone} />
								<use class="ink thin" href={INK + art.card.tapeInk} />
							</g>
						}
						@if (!simple) {
							<g class="peel" style={art.sticky.peel.style}>
								<use class="hatch deep" href={INK + art.sticky.shadow} />
								<use class="tab" href={INK + art.sticky.paper} />
								<use class="hatch light" href={INK + art.sticky.curl} />
								<use class="ink" href={INK + art.sticky.ink} />
								<text class="flag-text deps" transform={art.sticky.m}>{art.sticky.text}</text>
								<g class="grow" style={art.sticky.cost.style}>
									@for (const row of art.sticky.cost.lines; key row.key) {
										<text class="note" text-anchor={art.sticky.cost.anchor} transform={row.m}>{row.text}</text>
									}
								</g>
							</g>
						}
						@if (!simple) {
							<g class="banner" style={'--d:' + art.banner.fade + 'ms'}>
								<g class="grow" style={art.banner.style}>
									@for (const row of art.banner.lines; key row.key) {
										<text class="banner-text" transform={row.m}>{row.text}</text>
									}
									<use class="red-line" href={INK + art.banner.doodle} />
								</g>
							</g>
						}
					</g>

					@if (scene.layout !== 'full') {
						<g class="name">
							<use class="mug after" href={asset(INK_MARKS) + '#markless-mug'} transform={scene.mug.m}
								x={-scene.mug.size / 2} y={-scene.mug.size / 2} width={scene.mug.size} height={scene.mug.size} style={'--w:' + scene.mug.delay + 'ms'} />
						</g>
					} @else {
						<g class="name">
							<g class="spot" style={'--w:' + art.name.washDelay + 'ms'}>
								<use class="wash yellow" href={INK + art.name.spot.wash} />
								<use class="wash yellow pool" href={INK + art.name.spot.pool} />
								<use class="wash-edge" href={INK + art.name.spot.edge} />
							</g>
							@for (const glyph of art.name.glyphs; key glyph.key) {
								<text class="marker write" transform={glyph.m} style={'--d:' + glyph.delay + 'ms'}>{glyph.ch}</text>
							}
							<g class="after" style={'--w:' + art.name.washDelay + 'ms'}>
								<g class="grow" style={art.banner.style}>
									<use class="green-line" href={INK + art.banner.clean.tick} />
									<text class="clean-text" transform={art.banner.clean.m}>{art.banner.clean.text}</text>
								</g>
							</g>
						</g>
					}

					@for (const crumb of scene.eraser.crumbs; key crumb.key) {
						<use class="crumb" href={INK + crumb.d} style={crumb.style} />
					}
					<g class="eraser" style={scene.eraser.style}>
						<use class="hatch deep" href={INK + scene.eraser.cast} />
						<use class="rubber" href={INK + scene.eraser.rubber} />
						<use class="hatch" href={INK + scene.eraser.side} />
						<use class="sleeve" href={INK + scene.eraser.sleeve} />
						<use class="hatch light" href={INK + scene.eraser.sleeveTone} />
						<use class="ink" href={INK + scene.eraser.ink} />
					</g>
				</svg>
				</>
			}
		</div>
		<p class="toggle-row">
			<button
				type="button"
				class="toggle"
				data-drawn={buttonArt ? 'yes' : undefined}
				onClick={(event) => {
					const next: Phase = phase === 'clean' ? 'marks' : 'clean';
					if (next === 'marks' && event.currentTarget instanceof Element) {
						const sheet = event.currentTarget.closest('figure[data-ink="6"]');
						for (const eraser of sheet?.querySelectorAll('.eraser') ?? []) {
							if (eraser.getAnimations()[0]?.playState !== 'running') continue;
							const from = getComputedStyle(eraser).transform;
							eraser.animate({ transform: [from, 'none'] }, { duration: 280, easing: 'ease-in-out' });
						}
					}
					phase = next;
					spoken = describe(next, simple);
				}}
			>
				@if (buttonArt) {
					<svg class="button-art" viewBox="0 0 220 60" aria-hidden="true">
						<use href={buttonArt} />
					</svg>
				}
				{simple ? phase === 'clean' ? 'Show the marks' : 'Erase the marks' : label}
			</button>
		</p>
		@if (simple) {
			<figcaption class="sr">
				The fictional angry-framework puts a dollar sign before status and .value after it.
				Erase the marks to see how Markless reads and updates status directly.
			</figcaption>
		} @else {
		<figcaption class="sr">
			A pen-and-ink drawing of a sheet of paper on a desk with five lines of plain order code: let status equals state of Brewing, a
			paragraph showing status, and a button whose click sets status to Ready for pickup. At first the sheet is covered in red
			corrections, headed in red: other tools, rules on top of your code. Sticky tabs read dollar sign, mark it; use, call it first;
			dot value, unwrap it; set, can't just assign. A taped rule card says call me first, a sticky note listing status says list
			what it reads, and red pencil circles and arrows ring the code. A pink eraser rubs out the pencil, the tabs peel away, and the
			barista writes {NAME} across the top of the clean sheet, with a green tick and just your code where the red heading was. The
			code underneath never changes.
		</figcaption>
		}
		<p class="sr" aria-live="polite">{spoken}</p>
		<style>
			.anatomy {
				margin: var(--space-m) 0;
			}

			.drawing {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				--sheet: color-mix(in oklch, var(--paper) 45%, white);
				--tab: color-mix(in oklch, var(--paper) 25%, white);
				--shade: color-mix(in oklch, var(--ink) 16%, transparent);
				--shade-ink: var(--ink);
				--c-kw: var(--syntax-kw);
				--c-fn: var(--syntax-fn);
				--c-str: var(--syntax-str);
				--c-tag: var(--syntax-tag);
				--rubber: color-mix(in oklch, var(--pink) 75%, white);
				--crumb: color-mix(in oklch, var(--pink) 55%, var(--ink));
				--red: oklch(from var(--pink) calc(l - 0.22) calc(c + 0.05) calc(h + 25));
				--red-tab: color-mix(in oklch, var(--red) 10%, var(--tab));
				--green: oklch(from var(--green-star) calc(l - 0.3) c h);
				--halo: var(--paper);
				--blend: multiply;

				html.dark & {
					--sheet: var(--figure-sheet);
					--tab: var(--slab);
					--shade: var(--figure-shade);
					--shade-ink: var(--figure-hatch);
					--rubber: color-mix(in oklch, var(--pink) 75%, white);
					--crumb: color-mix(in oklch, var(--pink) 70%, white);
					--red: oklch(from var(--pink) calc(l - 0.04) calc(c + 0.02) calc(h + 22));
					--red-tab: color-mix(in oklch, var(--red) 14%, var(--tab));
					--green: var(--green-star);
					--blend: normal;
				}
			}

			.sheet {
				fill: var(--sheet);
			}

			.tab {
				fill: var(--tab);
			}

			.tape {
				fill: var(--tab);
				opacity: 0.6;
			}

			.ink {
				fill: var(--ink);
			}

			.thin {
				opacity: 0.7;
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
			}

			.light {
				opacity: 0.5;
			}

			.faint {
				opacity: 0.3;
			}

			.deep {
				stroke: var(--shade-ink);
			}

			.shadow-wash {
				fill: var(--shade);
			}

			.tok,
			.file,
			.flag-text {
				font-family: var(--font-mono);
				font-variation-settings:
					'MONO' 1,
					'CASL' 1;
				font-weight: 600;
				white-space: pre;
				fill: var(--ink);
			}

			.tok {
				font-size: var(--code);
			}

			.file {
				font-size: 10px;
				opacity: 0.55;
			}

			.flag-text {
				font-size: var(--flag);
				font-weight: 700;
			}

			.deps {
				font-size: 13px;
			}

			.kw {
				fill: var(--c-kw);
			}

			.fn {
				fill: var(--c-fn);
			}

			.str {
				fill: var(--c-str);
			}

			.tag {
				fill: var(--c-tag);
			}

			.card-text,
			.marker {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				fill: var(--ink);
			}

			.card-text {
				font-size: 15px;
				font-weight: 800;
			}

			.small {
				font-size: 10px;
				font-weight: 700;
				letter-spacing: 0.08em;
				opacity: 0.75;
			}

			.marker {
				font-size: var(--name);
				font-weight: 800;
			}

			.marks .tab {
				fill: var(--red-tab);
			}

			.marks .ink {
				fill: var(--red);
			}

			.marks :is(.flag-text, .card-text) {
				fill: var(--red);
			}

			.note,
			.banner-text,
			.clean-text {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				fill: var(--red);
				stroke: var(--halo);
				stroke-width: 3px;
				stroke-linejoin: round;
				paint-order: stroke;
			}

			.note {
				font-size: var(--note);
			}

			.banner-text,
			.clean-text {
				font-size: var(--banner);
				font-weight: 800;
			}

			.clean-text {
				fill: var(--green);
			}

			.red-line,
			.green-line {
				fill: none;
				stroke: var(--red);
				stroke-width: 1.3;
				stroke-linecap: round;
				stroke-linejoin: round;
			}

			.green-line {
				stroke: var(--green);
				stroke-width: 2.2;
			}

			@media (max-width: 560px) {
				.grow {
					scale: 1.35;
				}
			}

			.rub {
				fill: none;
				stroke: color-mix(in oklch, var(--red) 85%, transparent);
				stroke-width: 1.1;
				stroke-linecap: round;
				stroke-linejoin: round;
				stroke-dasharray: var(--l);
			}

			.wash {
				stroke-width: 1.2;
				mix-blend-mode: var(--blend);
			}

			.yellow {
				fill: var(--yellow);
				stroke: var(--yellow);
				opacity: 0.85;

				/* The stroke is smaller than the word, so on the dark sheet it is a glow under light letters, not a block under dark ones. */
				html.dark & {
					opacity: 0.34;
				}
			}

			html.dark .marks {
				--red: oklch(from var(--pink) calc(l - 0.22) calc(c + 0.05) calc(h + 25));
				--red-tab: color-mix(in oklch, var(--red) 10%, color-mix(in oklch, var(--cream) 25%, white));
			}

			.pool {
				fill: var(--marker);
				stroke: none;
				opacity: 0.5;
			}

			.wash-edge {
				fill: none;
				stroke: var(--highlight);
				stroke-width: 1;
				opacity: 0.35;
				mix-blend-mode: var(--blend);
			}

			.rubber {
				fill: var(--rubber);
			}

			.sleeve {
				fill: var(--tab);
			}

			.crumb {
				fill: var(--crumb);
				opacity: 0;
				transform-box: fill-box;
				transform-origin: center;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.5;

				html.dark & {
					opacity: 0.32;
				}
			}

			.scene[data-phase='clean'] :is(.peel, .rub, .banner) {
				opacity: 0;
			}

			.scene:not([data-phase='clean']) .name {
				opacity: 0;
			}

			.write {
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-dasharray: 60;
			}

			.toggle-row {
				display: flex;
				justify-content: flex-end;
				margin: 0;
			}

			.toggle {
				padding: 2px 6px;
				border: 0;
				background: none;
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: var(--step--1);
				font-weight: 600;
				text-decoration: underline wavy color-mix(in oklch, var(--ink) 35%, transparent);
				text-underline-offset: 4px;
				cursor: pointer;
				border-radius: 6px;
			}

			.toggle:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
			}

			.anatomy[data-simple] {
				container: order-sheet / inline-size;
				margin-block: var(--space-xs);
			}

			.scene, .drawing {
				position: relative;
			}

			.backdrop {
				position: absolute;
				inset: 0;
				pointer-events: none;
			}

			.scene:not([data-phase='clean']) .replacement,
			.scene[data-phase='clean'] .original {
				opacity: 0;
			}

			.file.original, .file.replacement {
				opacity: 1;
				fill-opacity: .55;
			}

			.scene:not([data-phase='clean']) .file.replacement,
			.scene[data-phase='clean'] .file.original {
				opacity: 0;
			}

			@media (prefers-reduced-motion: no-preference) {
				[data-ink="2"] { --cut-at: 0ms; }
				[data-ink="3"] { --cut-at: 2100ms; }
				[data-ink="4"] { --cut-at: 2800ms; }
				[data-ink="5"] :is(.original, .replacement) { --cut-at: calc(var(--peel, 2700ms) + 180ms); }
				[data-ink="7"] { --from: 540px; }
				[data-ink="9"] { --pencil-mark: #d5593b; --pencil-width: 1.4px; --hold-mark: 100ms; }
				[data-ink="10"] { --hold-mark: 675ms; }

				:where(:not([data-ink="6"])) > .scene[data-phase='clean'] :is(.original, .replacement) {
					animation: cut-out 1ms var(--cut-at, var(--contact, 2100ms)) step-end both;
				}

				:where(:not([data-ink="6"])) > .scene[data-phase='clean'] .replacement {
					animation-name: cut-in;
				}

				:is([data-ink="7"],[data-ink="8"]) .scene[data-phase='clean'] .code :is(.original, .replacement) {
					--start: clamp(0px, var(--from, var(--mark-at)), var(--span));
					animation: sweep-out 240ms calc(var(--contact) - 120ms) linear both;
				}

				:is([data-ink="7"],[data-ink="8"]) .scene[data-phase='clean'] .code .replacement {
					animation-name: sweep-in;
				}

				[data-ink="6"] .scene[data-phase='clean'] .file {
					transition: opacity 0s var(--contact);
				}

				[data-ink="6"] .code > g {
					--start: calc(var(--contact) - 100ms);
					--out: var(--erase-time, 120ms);
					--in: var(--write-time, 195ms);
					--change: calc(var(--start) + var(--out) + 16ms);
				}

				[data-ink="6"] .code :is(.original, .replacement) {
					clip-path: inset(-3px);
					transition: clip-path var(--in) var(--change) var(--glide, ease-out),
						opacity var(--fade-in, 0ms) var(--change);
				}

				[data-ink="6"] .scene[data-phase='clean'] .code .original,
				[data-ink="6"] .scene:not([data-phase='clean']) .code .replacement {
					transition: clip-path var(--out) var(--start) ease-in-out,
						opacity var(--fade-out, 0ms) calc(var(--start) + var(--out) - var(--fade-out, 0ms));
				}

				[data-ink="6"] .scene[data-phase='clean'] .code .original {
					clip-path: inset(-3px -3px -3px calc(100% + 3px));
				}

				[data-ink="6"] .scene:not([data-phase='clean']) .code .replacement {
					clip-path: inset(-3px calc(100% + 3px) -3px -3px);
				}

				[data-ink="6"] .scene[data-phase='marks'] :is(.file, .tok, .rub, .peel) {
					--restore: calc(70ms + var(--row) * 145ms);
				}

				[data-ink="6"] .scene[data-phase='marks'] :is(.file, .code .tok) {
					transition: opacity 0s var(--restore);
				}

				[data-ink="6"] .scene[data-phase='marks'] .code .replacement {
					animation: hold-line var(--restore) step-end;
				}

				[data-ink="6"] .scene[data-phase='clean'] .swipes .rub {
					animation: none;
					stroke-dashoffset: calc(var(--l) * -1);
					transition: opacity var(--t) var(--d) linear, stroke-dashoffset var(--t) var(--d) linear;
				}

				[data-ink="6"] .scene[data-phase='marks'] .swipes .rub {
					transition: opacity 110ms var(--restore), stroke-dashoffset 185ms var(--restore) ease-out;
				}

				[data-ink="6"] .scene[data-phase='clean'] .marks .peel {
					animation: none;
					transform: translate(var(--px), var(--py)) rotate(var(--pr)) scale(1.08);
					transition: opacity 434ms calc(var(--d) + 186ms) cubic-bezier(.45,0,.6,1),
						transform 620ms var(--d) cubic-bezier(.55,0,.6,1);
				}

				[data-ink="6"] .scene[data-phase='marks'] .marks .peel {
					transition: opacity 180ms calc(var(--restore) + 35ms) ease-out,
						transform 260ms calc(var(--restore) + 35ms) cubic-bezier(.16,1,.3,1);
				}

				[data-ink="6"] .scene .name {
					opacity: 1;
				}

				[data-ink="6"] .scene .mug {
					opacity: 0;
					transition: opacity 135ms ease-out;
				}

				[data-ink="6"] .scene[data-phase='clean'] .mug {
					animation: none;
					opacity: 1;
					transition: opacity 520ms var(--w) ease-out;
				}

				@container order-sheet style(--letterwise: yes) {
					[data-ink="6"] .scene[data-phase='clean'] .code .replacement {
						--glide: steps(var(--columns), end);
					}
				}
			}

			@keyframes hold-line {
				from { clip-path: inset(-3px); }
			}

			@keyframes cut-out {
				from { opacity: 1; }
				to { opacity: 0; }
			}

			@keyframes cut-in {
				from { opacity: 0; }
				to { opacity: 1; }
			}

			@keyframes sweep-out {
				0% {
					opacity: 1;
					clip-path: polygon(-3px -24px, var(--span) -24px, var(--span) 24px, var(--start) 24px, var(--start) -24px, var(--start) -24px, var(--start) 24px, -3px 24px);
				}
				99.99% { opacity: 1; }
				100% {
					opacity: 0;
					clip-path: polygon(-3px -24px, var(--span) -24px, var(--span) 24px, var(--span) 24px, var(--span) -24px, -3px -24px, -3px 24px, -3px 24px);
				}
			}

			@keyframes sweep-in {
				0% {
					clip-path: polygon(var(--start) -24px, var(--start) -24px, var(--start) 24px, var(--start) 24px);
				}
				100% {
					clip-path: polygon(-3px -24px, var(--span) -24px, var(--span) 24px, -3px 24px);
				}
			}

			[data-layout="phone"] {
				display: none;
			}

			@container order-sheet (max-width: 42rem) {
				.backdrop {
					overflow-x: clip;
				}

				.scene {
					margin-inline: calc(var(--space-s-l) / -2);
				}

				[data-layout="wide"] {
					display: none;
				}

				[data-layout="phone"] {
					display: block;
					max-width: 29rem;
					margin-inline: auto;
				}

				.anatomy[data-simple] .toggle-row {
					justify-content: center;
					margin-top: var(--space-s);
				}

				.anatomy[data-simple] .toggle {
					font-size: 1rem;
				}
			}

			.anatomy[data-simple] .drawing,
			html.dark .anatomy[data-simple] .drawing {
				--sheet: var(--stock);
				--ink: var(--stock-ink);
				--tab: var(--sleeve);
				--rubber: var(--eraser);
				--crumb: var(--eraser);
				--shade-ink: var(--order-shadow, var(--stock-ink));
				--c-kw: var(--order-kw);
				--c-fn: var(--order-fn);
				--c-str: var(--order-str);
				--c-tag: var(--order-tag);
			}

			.anatomy[data-simple] :is(.code, .file, .mug) {
				--ink: var(--order-code-ink, var(--stock-ink));
			}

			.anatomy[data-simple] .marks {
				--red: var(--tab-ink);
				--red-tab: var(--tab-stock);
			}

			html.dark [data-simple] .drawing > .deep {
				stroke: #e5c6a5;
			}

			[data-simple] .note {
				fill: var(--lettering);
			}

			[data-simple] .tok {
				font-weight: 500;
			}

			.tok tspan {
				font: inherit;
				font-variation-settings: inherit;
			}

			.mug {
				color: var(--ink);
			}

			[data-simple] .swipes .rub {
				stroke: var(--pencil-mark, var(--wash-ink));
				stroke-width: var(--pencil-width, var(--code));
			}

			[data-simple] .toggle-row {
				position: relative;
				margin-top: -1%;
			}

			[data-simple] .toggle {
				font-size: clamp(0.8rem, 2vw, 1rem);
				text-decoration: none;
				min-height: 44px;
				padding: 0 0.75em;
				background: var(--tab-stock);
				color: var(--tab-ink);
				font-weight: 700;
				box-shadow: inset 0 0 0 1px var(--tab-ink), 0 2px 0 var(--on-accent);
			}

			[data-simple] .toggle:active {
				translate: 0 2px;
				box-shadow: inset 0 0 0 1px var(--tab-ink);
			}

			[data-simple] .toggle[data-drawn] {
				position: relative;
				isolation: isolate;
				box-sizing: border-box;
				width: var(--button-width);
				aspect-ratio: 220 / 60;
				padding: 0 0 var(--button-lift, 0) var(--button-offset, 0);
				font-size: clamp(0.85rem, 2.25vw, 1.05rem);
				white-space: nowrap;
				color: var(--button-lettering);
				background: none;
				box-shadow: none;
			}

			.button-art {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				z-index: -1;
				pointer-events: none;
			}

			@media (max-width: 30rem) {
				[data-simple] .toggle-row:has([data-drawn]) {
					margin-top: -1%;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.scene[data-phase='clean'] .rub {
					animation: rub-out var(--t) var(--d) linear both;
				}

				.scene[data-phase='clean'] .swipes .rub {
					animation-delay: calc(var(--d) + var(--hold-mark, 0ms));
				}

				.scene[data-phase='clean'] .crumb {
					animation: blow 1700ms var(--d) ease-out both;
				}

				.scene[data-phase='clean'] .eraser {
					animation: rub 2500ms 300ms ease-in-out both;
				}

				.scene[data-phase='clean'] .peel {
					animation: peel 620ms var(--d) cubic-bezier(0.45, 0, 0.6, 1) both;
				}

				.scene[data-phase='clean'] .banner {
					animation: fade-out 400ms var(--d) ease-in both;
				}

				.scene[data-phase='clean'] .after {
					animation: wash-in 520ms var(--w) ease-out both;
				}

				:where(:not([data-ink="6"])) > .scene[data-phase='marks'] :is(.peel, .rub, .banner) {
					animation: stick-on 320ms ease-out both;
				}

				.scene[data-phase='clean'] .write {
					animation: write-in 420ms var(--d) ease-out both;
				}

				.scene[data-phase='clean'] .spot {
					animation: wash-in 520ms var(--w) ease-out both;
				}
			}

			@keyframes rub {
				0%,
				4% {
					transform: translate(0, 0);
				}

				14% {
					transform: translate(var(--s0x), var(--s0y));
				}

				16% {
					transform: translate(calc(var(--s0x) + 7px), calc(var(--s0y) - 2px));
				}

				18% {
					transform: translate(calc(var(--s0x) - 6px), calc(var(--s0y) + 2px));
				}

				20% {
					transform: translate(calc(var(--s0x) + 6px), calc(var(--s0y) - 1px));
				}

				22% {
					transform: translate(calc(var(--s0x) - 5px), calc(var(--s0y) + 2px));
				}

				24% {
					transform: translate(var(--s0x), var(--s0y));
				}

				32% {
					transform: translate(var(--s1x), var(--s1y));
				}

				34% {
					transform: translate(calc(var(--s1x) + 8px), calc(var(--s1y) - 1px));
				}

				36% {
					transform: translate(calc(var(--s1x) - 7px), calc(var(--s1y) + 1px));
				}

				38% {
					transform: translate(calc(var(--s1x) + 7px), var(--s1y));
				}

				40% {
					transform: translate(var(--s1x), var(--s1y));
				}

				48% {
					transform: translate(var(--s2x), var(--s2y));
				}

				50% {
					transform: translate(calc(var(--s2x) + 6px), calc(var(--s2y) - 2px));
				}

				52% {
					transform: translate(calc(var(--s2x) - 6px), calc(var(--s2y) + 2px));
				}

				54% {
					transform: translate(calc(var(--s2x) + 5px), var(--s2y));
				}

				56% {
					transform: translate(var(--s2x), var(--s2y));
				}

				64% {
					transform: translate(var(--s3x), var(--s3y));
				}

				66% {
					transform: translate(calc(var(--s3x) + 6px), calc(var(--s3y) - 2px));
				}

				68% {
					transform: translate(calc(var(--s3x) - 6px), calc(var(--s3y) + 1px));
				}

				70% {
					transform: translate(calc(var(--s3x) + 5px), var(--s3y));
				}

				72% {
					transform: translate(var(--s3x), var(--s3y));
				}

				86%,
				100% {
					transform: translate(0, 0);
				}
			}

			@keyframes rub-out {
				from {
					opacity: 1;
					stroke-dashoffset: 0;
				}

				to {
					stroke-dashoffset: calc(var(--l) * -1);
					opacity: 0;
				}
			}

			@keyframes blow {
				0% {
					opacity: 0;
					transform: none;
				}

				12%,
				40% {
					opacity: 1;
					transform: none;
				}

				100% {
					opacity: 0;
					transform: translate(var(--bx), var(--by)) rotate(var(--br));
				}
			}

			@keyframes peel {
				0% {
					opacity: 1;
					transform: none;
				}

				30% {
					opacity: 1;
					transform: translate(calc(var(--px) * 0.06), -3px) rotate(calc(var(--pr) * 0.15)) scale(1.04);
				}

				100% {
					opacity: 0;
					transform: translate(var(--px), var(--py)) rotate(var(--pr)) scale(1.08);
				}
			}

			@keyframes stick-on {
				from {
					opacity: 0;
					transform: translateY(-4px) scale(1.03);
				}
			}

			@keyframes write-in {
				from {
					stroke-dashoffset: 60;
					fill-opacity: 0;
					stroke-opacity: 0;
				}

				12% {
					stroke-opacity: 1;
				}

				60% {
					fill-opacity: 0;
				}

				to {
					stroke-dashoffset: 0;
					fill-opacity: 1;
				}
			}

			@keyframes fade-out {
				from {
					opacity: 1;
				}

				to {
					opacity: 0;
				}
			}

			@keyframes wash-in {
				from {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
					animation: none !important;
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
