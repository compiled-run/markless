// An editor page with one real line, `let cart = state(0)`, and a terminal under it: drag the line inside the component and the build runs; above it or into the handler and it stops.
import { computed, state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { describe, move, nearest, next, ORDER, RESET, START, step, verdictOf, type Place, type View } from './move-model.ts';
import { art } from './move.art.ts';

const L = art.spots;
const ROWS = { top: L.places.top.y, body: L.places.body.y, handler: L.places.handler.y };
const V = L.verdict;

export default function MoveAnatomy() @{
	let view = state<View>(START);
	let said = state('');
	let held = state(false);
	let dragY = state(0);
	let fromY = state(0);
	let fromAt = state(0);
	let scale = state(1);
	let moved = state(false);
	let play = state('tour');
	let hint = state('rest');
	const verdict = computed(() => verdictOf(view.place));
	const target = computed<Place>(() => (held ? nearest(dragY, ROWS) : view.place));
	const lineX = computed(() => L.places[target].x);
	const lineY = computed(() => (held ? dragY : L.places[view.place].y));
	const lineStyle = computed(() => 'transform: translate(' + lineX + 'px, ' + lineY + 'px)');
	const caretStyle = computed(() => 'transform: translate(' + L.places[target].x + 'px, ' + L.places[target].y + 'px)');
	const shown = computed(() => ORDER.indexOf(view.place));

	function drop(place: Place) {
		play = 'touched';
		const moved2 = move(view, place);
		if (moved2 === view) return;
		view = moved2;
		said = describe(moved2);
	}

	<figure
		class="anatomy move"
		onVisible={(event) => {
			const host = event.target as Element;
			if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
			let seen = true;
			const watcher = new IntersectionObserver((entries) => {
				seen = Boolean(entries.at(-1)?.isIntersecting);
			});
			watcher.observe(host);
			const timer = setInterval(() => {
				if (!seen || play !== 'tour') return;
				hint = hint === 'odd' ? 'even' : 'odd';
			}, 3600);
			return () => {
				clearInterval(timer);
				watcher.disconnect();
			};
		}}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			play = 'touched';
			held = false;
			view = START;
			said = RESET;
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + art.view.w + ' ' + art.view.h} data-beat={view.beat} data-verdict={verdict} data-past={view.past} data-held={held ? 'yes' : 'no'}>
			<path class="pencil" d={art.pencil} />
			<g class="editor">
				<path class="shade" d={art.editor.shadow} />
				<path class="hatch deep" d={art.editor.shadowHatch} />
				<path class="paper" d={art.editor.body} />
				<path class="hatch faint" d={art.editor.bar} />
				<path class="paper" d={art.editor.tab} />
				<path class="ink" d={art.editor.ink} />
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[0]}>1</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[1]}>2</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[2]}>3</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[3]}>4</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[4]}>5</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[5]}>6</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[6]}>7</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[7]}>8</text>
				<text class="code gutter" x={art.code.gutter.x} y={art.code.gutter.ys[8]}>9</text>
				<path class="zone" d={art.code.body} />
				<path class="ink guide" d={art.code.guides} />
				<path class="ink scrawl" d={art.code.scribbles} />
				<text class="code brace" x={art.code.braces[0].x} y={art.code.braces[0].y}>{art.code.braces[0].t}</text>
				<text class="code brace" x={art.code.braces[1].x} y={art.code.braces[1].y}>{art.code.braces[1].t}</text>
				<text class="code brace" x={art.code.braces[2].x} y={art.code.braces[2].y}>{art.code.braces[2].t}</text>
				<text class="code brace" x={art.code.braces[3].x} y={art.code.braces[3].y}>{art.code.braces[3].t}</text>
			</g>
			<g class="terminal">
				<path class="shade" d={art.terminal.shadow} />
				<path class="hatch deep" d={art.terminal.shadowHatch} />
				<path class="paper" d={art.terminal.body} />
				<path class="hatch faint" d={art.terminal.bar} />
				<path class="ink" d={art.terminal.ink} />
				<text class="code prompt" x={art.prompt.x} y={art.prompt.y}>$</text>
				<path class="ink scrawl" d={art.prompt.cmd} />
				<g transform={'translate(' + V.oldX + ' ' + V.oldY + ')'}>
					<g class="crossed" style={'--dx:' + (V.x - V.oldX) + 'px; --dy:' + (V.y - V.oldY) + 'px; --k:' + V.size / V.oldSize}>
						<g class="was was-stopped">
							<path class="error" d={art.small.cross} />
							<text class="code old" x={art.small.textX} y="0">build stopped</text>
							<path class="strike" d={art.small.strikeStopped.d} style={'--l:' + art.small.strikeStopped.length} />
						</g>
						<g class="was was-built">
							<text class="code old" x="0" y="0">built</text>
							<path class="ink" d={art.small.tick} transform={'translate(' + art.small.tickX + ' 0)'} />
							<path class="strike" d={art.small.strikeBuilt.d} style={'--l:' + art.small.strikeBuilt.length} />
						</g>
					</g>
				</g>
				<g class="spot">
					<path class="wash" d={art.wash.wash} />
					<path class="wash pool" d={art.wash.pool} />
					<path class="wash-edge" d={art.wash.edge} />
				</g>
				<g transform={'translate(' + V.x + ' ' + V.y + ')'}>
					<g class="now now-stopped">
						<path class="error mark" d={art.big.cross} />
						<text class="code verdict" x={art.big.textX} y="0">build stopped</text>
					</g>
					<g class="now now-built">
						<text class="code verdict" x="0" y="0">built</text>
						<path class="ink mark" d={art.big.tick} transform={'translate(' + art.big.tickX + ' 0)'} />
					</g>
				</g>
			</g>
			<g class="caret" style={caretStyle}>
				<path class="ink" d={art.line.caret} />
			</g>
			<g
				class="line"
				style={lineStyle}
				tabindex="0"
				role="slider"
				aria-label="let cart = state(0)"
				aria-valuemin="0"
				aria-valuemax="2"
				aria-valuenow={shown}
				aria-valuetext={view.place === 'body' ? 'inside the component' : view.place === 'top' ? 'above the component' : 'inside the handler'}
				onPointerDown={(event) => {
					capture(event);
					play = 'touched';
					const svg = (event.currentTarget as SVGGElement).ownerSVGElement;
					scale = svg ? art.view.w / svg.getBoundingClientRect().width : 1;
					moved = false;
					fromY = event.clientY;
					const where = view.place;
					fromAt = L.places[where].y;
					dragY = fromAt;
					held = true;
				}}
				onPointerMove={(event) => {
					if (!held) return;
					const dy = (event.clientY - fromY) * scale;
					if (Math.abs(dy) > 4) moved = true;
					dragY = Math.min(L.drag.max, Math.max(L.drag.min, fromAt + dy));
				}}
				onPointerUp={() => {
					if (!held) return;
					held = false;
					drop(moved ? nearest(dragY, ROWS) : next(view.place));
				}}
				onPointerCancel={() => {
					held = false;
				}}
				onTouchMove={(event) => event.preventDefault()}
				onKeyDown={(event) => {
					if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
						event.preventDefault();
						drop(step(view.place, 1));
					} else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
						event.preventDefault();
						drop(step(view.place, -1));
					} else if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						drop(next(view.place));
					}
				}}
			>
				<g class="nudge" data-hint={play === 'tour' ? hint : 'rest'}>
					<path class="grab" d={art.line.grab} />
					<path class="shade lift" d={art.line.lift.shade} />
					<path class="hatch deep lift" d={art.line.lift.hatch} />
					<path class="press-wash" d={art.line.wash.wash} />
					<path class="press-wash pool" d={art.line.wash.pool} />
					<path class="press-edge" d={art.line.wash.edge} />
					<text class="code line-text" x="0" y="0">let cart = state(0)</text>
					<path class="pencil-ink hint" d={art.line.hint} />
				</g>
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a code editor page and a terminal under it. Among lines of scribbled code, one real line reads let cart = state(0). It
			starts above the component's opening brace, and the terminal shows a red cross and the words build stopped. Drag the line, press it, or
			focus it and use the arrow keys: inside the component the red is struck through and built, with a tick, is written in; dropped into
			the handler at the bottom, or back above the component, the build stops again. Escape puts it back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.move {
				margin: var(--space-m) 0;
				-webkit-user-select: none;
				user-select: none;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				--sheet: var(--figure-sheet);
				--shade-ink: var(--ink);

				html.dark & {
					--shade-ink: var(--figure-hatch);
				}
			}

			.paper {
				fill: var(--sheet);
			}

			.shade {
				fill: var(--figure-shade);
			}

			.ink {
				fill: var(--ink);
			}

			.error {
				fill: var(--figure-error);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.8;
			}

			.deep {
				stroke: var(--shade-ink);
			}

			.faint {
				opacity: 0.45;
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

			.scrawl {
				opacity: 0.62;
			}

			.guide {
				opacity: 0.3;
			}

			.code {
				font-family: var(--font-mono);
				font-variation-settings: 'MONO' 1, 'CASL' 1;
				fill: var(--ink);
				white-space: pre;
			}

			.gutter {
				font-size: 11px;
				font-weight: 500;
				text-anchor: end;
				opacity: 0.35;
			}

			.brace {
				font-size: 19px;
				font-weight: 700;
			}

			.prompt {
				font-size: 15px;
				font-weight: 700;
				opacity: 0.6;
			}

			.verdict {
				font-size: 21px;
				font-weight: 800;
			}

			.old {
				font-size: 12px;
				font-weight: 600;
				opacity: 0.65;
			}

			.line-text {
				font-size: 20px;
				font-weight: 800;
				fill: var(--on-accent);
			}

			.zone {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 1;
				stroke-dasharray: 4 5;
				opacity: 0;
				transition: opacity 200ms ease;
			}

			.scene[data-held='yes'] .zone {
				opacity: 0.9;
			}

			.terminal {
				transition: transform 200ms ease;
			}

			.line {
				cursor: grab;
				outline: none;
				touch-action: none;
				transition: transform 260ms cubic-bezier(0.3, 0.7, 0.4, 1);
			}

			.scene[data-held='yes'] .line {
				cursor: grabbing;
				transition: none;
			}

			.grab {
				fill: transparent;
			}

			.lift {
				opacity: 0;
				transition: opacity 160ms ease;
			}

			.hatch.lift {
				stroke-width: 0.5;
			}

			.line:focus-visible .lift,
			.scene[data-held='yes'] .lift {
				opacity: 1;
			}

			.nudge > :not(.lift):not(.grab) {
				transition: transform 160ms ease;
			}

			.scene[data-held='yes'] .nudge > :not(.lift):not(.grab) {
				transform: translate(-2px, -3px);
			}

			.line:focus-visible .press-edge {
				fill: var(--ink);
				opacity: 1;
			}

			.press-wash {
				fill: var(--pink);
				stroke: var(--pink);
				stroke-width: 1.2;
				opacity: 0.75;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in oklch, var(--pink) 60%, var(--cream));
					stroke: color-mix(in oklch, var(--pink) 60%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.press-wash.pool {
				fill: var(--pink);
				stroke: none;
				opacity: 0.45;

				html.dark & {
					fill: var(--pink);
					opacity: 0.6;
				}
			}

			.press-edge {
				fill: var(--pink);
				opacity: 0.7;
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.hint {
				opacity: 0;
			}

			.nudge[data-hint='odd'] {
				animation: nudge-a 1400ms ease-in-out;
			}

			.nudge[data-hint='even'] {
				animation: nudge-b 1400ms ease-in-out;
			}

			.nudge[data-hint='odd'] .hint {
				animation: hint-a 1400ms ease-in-out;
			}

			.nudge[data-hint='even'] .hint {
				animation: hint-b 1400ms ease-in-out;
			}

			@keyframes nudge-a {
				35%,
				55% {
					transform: translateY(9px);
				}
			}

			@keyframes nudge-b {
				35%,
				55% {
					transform: translateY(9px);
				}
			}

			@keyframes hint-a {
				20%,
				70% {
					opacity: 1;
				}
			}

			@keyframes hint-b {
				20%,
				70% {
					opacity: 1;
				}
			}

			.caret {
				opacity: 0;
			}

			.scene[data-held='yes'] .caret {
				opacity: 1;
			}

			.strike {
				fill: none;
				stroke: var(--ink);
				stroke-width: 1.4;
				stroke-linecap: round;
				stroke-dasharray: var(--l);
			}

			.was,
			.now,
			.spot {
				opacity: 0;
			}

			.scene[data-past='stopped'] .was-stopped,
			.scene[data-past='built'] .was-built,
			.scene[data-verdict='stopped'] .now-stopped,
			.scene[data-verdict='built'] .now-built,
			.scene[data-verdict='built'] .spot {
				opacity: 1;
			}

			.now-built .verdict,
			.now-built .ink {
				fill: var(--on-accent);
			}

			.wash {
				fill: var(--yellow);
				stroke: var(--yellow);
				stroke-width: 1.2;
				opacity: 0.85;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in oklch, var(--yellow) 85%, var(--cream));
					stroke: color-mix(in oklch, var(--yellow) 85%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.wash.pool {
				fill: var(--marker);
				stroke: none;
				opacity: 0.5;

				html.dark & {
					fill: var(--marker);
					stroke: none;
					opacity: 0.5;
				}
			}

			.wash-edge {
				fill: var(--highlight);
				opacity: 0.6;
			}

			.crossed {
				transform-origin: 0 0;
			}

			.scene[data-beat='odd'] {
				--strike: strike-a;
				--slide: slide-a;
				--ink-in: ink-in-a;
				--wash-in: wash-in-a;
			}

			.scene[data-beat='even'] {
				--strike: strike-b;
				--slide: slide-b;
				--ink-in: ink-in-b;
				--wash-in: wash-in-b;
			}

			.scene:not([data-beat='rest']) .crossed .strike {
				animation: var(--strike) 220ms ease-out both;
			}

			.scene:not([data-beat='rest']) .crossed {
				animation: var(--slide) 300ms 220ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.scene:not([data-beat='rest']) .now {
				animation: var(--ink-in) 480ms 420ms ease-out both;
			}

			.scene:not([data-beat='rest']) .now .verdict {
				stroke: currentColor;
				stroke-width: 0.3;
				stroke-dasharray: 300;
			}

			.scene:not([data-beat='rest']) .spot {
				animation: var(--wash-in) 380ms 520ms ease-out both;
			}

			@keyframes strike-a {
				from {
					stroke-dashoffset: var(--l);
				}

				to {
					stroke-dashoffset: 0;
				}
			}

			@keyframes strike-b {
				from {
					stroke-dashoffset: var(--l);
				}

				to {
					stroke-dashoffset: 0;
				}
			}

			@keyframes slide-a {
				from {
					transform: translate(var(--dx), var(--dy)) scale(var(--k));
				}
			}

			@keyframes slide-b {
				from {
					transform: translate(var(--dx), var(--dy)) scale(var(--k));
				}
			}

			@keyframes ink-in-a {
				from {
					opacity: 0;
					clip-path: inset(0 100% 0 0);
				}

				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes ink-in-b {
				from {
					opacity: 0;
					clip-path: inset(0 100% 0 0);
				}

				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes wash-in-a {
				from {
					opacity: 0;
				}
			}

			@keyframes wash-in-b {
				from {
					opacity: 0;
				}
			}

			@media (hover: hover) {
				.line:hover .lift {
					opacity: 1;
				}

				.line:hover .nudge > :not(.lift):not(.grab) {
					transform: translate(-2px, -3px);
				}

				.editor:hover .zone {
					opacity: 0.9;
				}

				.editor:hover .guide {
					opacity: 0.6;
				}

				.terminal:hover {
					transform: translateY(-2px);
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
