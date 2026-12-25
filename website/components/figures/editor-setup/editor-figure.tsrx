// A VS Code-style window with profile.tsrx: press Install and the code turns to color; hover name for its type, click {name} for a red line.
import { computed, state } from '@markless/core';
import Part from './part.tsrx';
import { art } from './editor.art.ts';
import { HINTS } from './editor.ts';

export default function EditorFigure() @{
	let installed = state(false);
	let typo = state(false);
	let pin = state(0);
	let over = state(0);
	let seen = state(false);
	let said = state('');
	const stage = computed(() => (!installed ? 'install' : !seen ? 'hover' : !typo ? 'typo' : 'done'));
	const dials = computed(() => '--inst:' + (installed ? 1 : 0) + ';--typo:' + (typo ? 1 : 0));
	const searchAt = 'left:' + ((art.hits.search.x / art.width) * 100) + '%;top:' + ((art.hits.search.y / art.height) * 100) + '%;width:' + ((art.hits.search.w / art.width) * 100) + '%;height:' + ((art.hits.search.h / art.height) * 100) + '%';
	const shown = computed(() => {
		const at = over || pin;
		if (!installed || !at) return '';
		return at === 2 && typo ? art.messages.typo : art.messages.name;
	});
	const lineClass = computed(() => (shown ? 'hover-line on' : stage === 'done' ? 'hover-line' : 'hover-line hint'));
	const lineText = computed(() => shown || (stage === 'done' ? '' : HINTS[stage as keyof typeof HINTS]));
	const which = (event: Event) => {
		const what = (event.target as Element).closest('[data-hit]')?.getAttribute('data-hit');
		return what === 'decl' ? 1 : what === 'use' ? 2 : 0;
	};

	const install = () => {
		installed = !installed;
		pin = 0;
		said = installed ? 'TSRX Syntax for VS Code is installed. profile.tsrx is in color, and hovers and red lines work.' : 'Uninstalled. profile.tsrx is plain text again: no colors, no hovers, no red lines.';
	};
	const misspell = () => {
		typo = !typo;
		pin = typo && installed ? 2 : 0;
		if (!installed) said = typo ? 'Line 7 now reads {nmae}. Nothing marks it: the extension is not installed.' : 'Line 7 reads {name} again.';
		else said = typo ? "Line 7 now reads {nmae}. A red line: Cannot find name 'nmae'." : 'Line 7 reads {name} again, and the red line is gone.';
	};
	const hover = (n: number) => {
		pin = pin === n ? 0 : n;
		if (installed && n === 1) seen = true;
		if (pin && !installed) said = 'No hover: the extension is not installed.';
		else if (pin === 1 || (pin === 2 && !typo)) said = 'let name: string';
		else if (pin === 2) said = "Cannot find name 'nmae'. ts(2304)";
	};

	<figure
		class="anatomy toy"
		tabindex={0}
		aria-label="A code editor with profile.tsrx and the Extensions sidebar, which lists the TSRX extension. Enter installs or uninstalls it; H shows the hover on name, T misspells name on line 7, Escape resets."
		onKeyDown={(event) => {
			const key = event.key.toLowerCase();
			if (event.key === 'Escape') {
				installed = false;
				typo = false;
				pin = 0;
				seen = false;
				said = 'Back to the start: the extension is not installed.';
				return;
			}
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				install();
				return;
			}
			if (key === 'h') hover(typo ? 2 : 1);
			if (key === 't') misspell();
		}}
	>
		<div class="frame">
		<svg
			class="scene"
			viewBox={art.view}
			data-stage={stage}
			data-installed={installed ? 'yes' : 'no'}
			data-typo={typo ? 'yes' : 'no'}
			style={dials}
			aria-hidden="true"
			onPointerMove={(event) => {
				over = which(event);
				if (over === 1 && installed) seen = true;
			}}
			onPointerLeave={() => {
				over = 0;
			}}
			onPointerDown={(event) => {
				if (event.button !== 0) return;
				const what = (event.target as Element).closest('[data-hit]')?.getAttribute('data-hit');
				if (what === 'install') install();
				else if (what === 'use') misspell();
				else if (what === 'decl') hover(1);
			}}
		>
			<Part art={art.base} />
			<g class="plain">
				<Part art={art.plain} />
				<g class="right">
					<Part art={art.heading.plainRight} />
				</g>
				<g class="typo">
					<Part art={art.heading.plainTypo} />
				</g>
			</g>
			<g class="colour">
				<Part art={art.colour} />
				<g class="right">
					<Part art={art.heading.colourRight} />
				</g>
				<g class="typo">
					<Part art={art.heading.colourTypo} />
				</g>
			</g>
			<g class="mark">
				<Part art={art.squiggle} />
			</g>
			<g class="listing">
				<Part art={art.listing} />
			</g>
			<g class="ring r-install">
				<Part art={art.rings.install} />
			</g>
			<g class="ring r-hover">
				<Part art={art.rings.hover} />
			</g>
			<g class="ring r-typo">
				<Part art={art.rings.typo} />
			</g>
			<g class="btn-install">
				<Part art={art.install} />
			</g>
			<g class="btn-uninstall">
				<Part art={art.uninstall} />
			</g>
			<g class="tokens">
				<rect class="hit entry" x={art.hits.entry.x} y={art.hits.entry.y} width={art.hits.entry.w} height={art.hits.entry.h} rx="4" />
				<rect class="hit press" data-hit="install" x={art.hits.install.x} y={art.hits.install.y} width={art.hits.install.w} height={art.hits.install.h} rx="5" />
				<rect class="hit decl" data-hit="decl" x={art.hits.decl.x} y={art.hits.decl.y} width={art.hits.decl.w} height={art.hits.decl.h} rx="3" />
				<rect class="hit use" data-hit="use" x={art.hits.use.x} y={art.hits.use.y} width={art.hits.use.w} height={art.hits.use.h} rx="3" />
			</g>
		</svg>
		<span class="search" style={searchAt} aria-hidden="true">tsrx</span>
		</div>
		<p class={lineClass} aria-live="off">{lineText}</p>
		<figcaption class="sr">
			A pen-and-ink drawing of a code editor. The Extensions sidebar lists TSRX Syntax for VS Code by TSRX with an Install button, and profile.tsrx is open: let name = state('Ada'), and a section with an h2 that shows name. Before the install the code is plain gray. After it, the code is in color, hovering name shows let name: string, and misspelling name as nmae draws a red line with the message Cannot find name 'nmae'.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.anatomy {
				margin: var(--space-m) 0;
				border-radius: 12px;

				@media (max-width: 600px) {
					margin-inline: calc(50% - 50vw + 0.4rem);
				}
			}

			.toy:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 4px;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				--sheet: color-mix(in oklch, var(--paper) 50%, white);
				--sheet-ink: var(--ink);
				--shade: color-mix(in oklch, var(--ink) 24%, transparent);
				--shade-ink: var(--ink);
				--c-kw: var(--syntax-kw);
				--c-fn: var(--syntax-fn);
				--c-str: var(--syntax-str);
				--c-tag: var(--syntax-tag);
				--c-num: var(--syntax-num);
				--c-err: var(--figure-error);

				html.dark & {
					--sheet: var(--figure-sheet);
					--shade: var(--figure-shade);
					--shade-ink: var(--figure-hatch);
				}
			}

			.plain,
			.colour,
			.right,
			.typo,
			.mark,
			.btn-install,
			.btn-uninstall {
				transition: opacity 320ms ease;
			}

			.plain {
				opacity: calc(1 - var(--inst));
			}

			.colour {
				opacity: var(--inst);
			}

			.right {
				opacity: calc(1 - var(--typo));
			}

			.typo {
				opacity: var(--typo);
			}

			.mark {
				opacity: calc(var(--inst) * var(--typo));
			}

			.btn-install {
				opacity: calc(1 - var(--inst));
			}

			.ring {
				opacity: 0;
				pointer-events: none;
			}

			.scene[data-stage='install'] .r-install,
			.scene[data-stage='hover'] .r-hover,
			.scene[data-stage='typo'] .r-typo {
				opacity: 1;
			}

			.frame {
				position: relative;
				container-type: inline-size;
			}

			html.dark :is(.btn-install, .btn-uninstall) {
				--ink: var(--on-accent);
				--sheet-ink: var(--on-accent);
			}

			.search {
				position: absolute;
				display: flex;
				align-items: center;
				box-sizing: border-box;
				padding: 0 0.4em;
				font: 500 1.5cqw / 1 var(--font-mono);
				color: var(--ink);
				user-select: none;
				pointer-events: none;
			}

			.btn-uninstall {
				opacity: var(--inst);
			}

			.hit {
				fill: transparent;
				cursor: help;
			}

			.press,
			.use {
				cursor: pointer;
			}

			.entry {
				pointer-events: none;
			}

			@media (hover: hover) {
				.tokens:has(.press:hover) .entry,
				.use:hover {
					fill: color-mix(in oklch, var(--yellow) 30%, transparent);

					html.dark & {
						fill: color-mix(in oklch, var(--ink) 10%, transparent);
					}
				}
			}

			.hover-line {
				box-sizing: border-box;
				min-height: 2.3em;
				margin: 0.2rem auto 0;
				padding: 0.35em 0.8em;
				width: fit-content;
				max-width: 100%;
				border: 1.5px solid transparent;
				border-radius: 6px 9px 7px 8px;
				font: 500 0.88rem/1.4 var(--font-mono);
				color: var(--ink);
				transition: border-color 160ms ease;
			}

			.hover-line.hint {
				font: 400 1rem/1.4 'Joy Elia', system-ui, sans-serif;
				letter-spacing: 0.05em;
				color: color-mix(in oklch, var(--ink) 70%, transparent);
			}

			.hover-line.on {
				border-color: var(--ink);
				background: color-mix(in oklch, var(--paper) 50%, white);

				html.dark & {
					background: color-mix(in oklch, var(--ink) 10%, var(--paper));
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
