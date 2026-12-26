// An editor page with two real lines, each a mistake underlined in red, and a terminal counting them: press a line and the pen rewrites it to its fix, the squiggle is rubbed out and the count drops, until the build runs.
import { computed, state } from '@markless/core';
import { describe, left, poke, POKED, press, START, verdictOf, type View } from './squiggle-model.ts';
import { art } from './squiggle.art.ts';

const V = art.marks.verdict;

export default function SquiggleAnatomy() @{
	let view = state<View>(START);
	let said = state('');
	let play = state('tour');
	let hint = state('rest');
	const verdict = computed(() => verdictOf(view));
	const fixedA = computed(() => (view.fixed[0] ? 'yes' : 'no'));
	const fixedB = computed(() => (view.fixed[1] ? 'yes' : 'no'));
	const hitA = computed(() => (view.changed === 0 ? 'yes' : 'no'));
	const hitB = computed(() => (view.changed === 1 ? 'yes' : 'no'));

	function fix(i: 0 | 1) {
		play = 'touched';
		const next = press(view, i);
		view = next;
		said = describe(next);
	}

	function knock() {
		play = 'touched';
		const next = poke(view);
		if (next === view) return;
		view = next;
		said = POKED(next);
	}

	<figure
		class="anatomy squiggles"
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
			view = START;
			said = describe(START);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + art.view.w + ' ' + art.view.h} data-beat={view.beat} data-shake={view.shake} data-verdict={verdict} data-past={view.past} data-hint={play === 'tour' ? hint : 'rest'}>
			<path class="pencil" d={art.pencil} />
			<path class="shade" d={art.editor.shadow} />
			<path class="hatch deep" d={art.editor.shadowHatch} />
			<path class="paper" d={art.editor.body} />
			<path class="hatch faint" d={art.editor.bar} />
			<path class="paper" d={art.editor.tab} />
			<path class="ink" d={art.editor.ink} />
			<path class="ink guide" d={art.code.guide} />
			<path class="ink scrawl" d={art.code.scribbles} />
			<text class="code brace" x={art.code.braces[0].x} y={art.code.braces[0].y}>{art.code.braces[0].t}</text>
			<text class="code brace" x={art.code.braces[1].x} y={art.code.braces[1].y}>{art.code.braces[1].t}</text>
			<text class="code brace" x={art.code.braces[2].x} y={art.code.braces[2].y}>{art.code.braces[2].t}</text>
			<g
				class="mistake first"
				data-fixed={fixedA}
				data-hit={hitA}
				role="button"
				tabindex="0"
				aria-label={view.fixed[0] ? 'let n = state(0); press to put the mistake back' : 'let n = 0; marked as a mistake, press to fix'}
				onClick={() => fix(0)}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					fix(0);
				}}
			>
				<path class="grab" d={art.lines[0].grab} />
				<g class="hover">
					<path class="press-wash" d={art.lines[0].press.wash} />
					<path class="press-edge" d={art.lines[0].press.edge} />
				</g>
				<g class="fix-wash">
					<path class="wash" d={art.lines[0].fixWash.wash} />
					<path class="wash pool" d={art.lines[0].fixWash.pool} />
					<path class="wash-edge" d={art.lines[0].fixWash.edge} />
				</g>
				<text class="code src" x={art.lines[0].x} y={art.lines[0].y}>let n = </text>
				<text class="code src wrong" x={art.lines[0].tailX} y={art.lines[0].y}>0;</text>
				<text class="code src right" x={art.lines[0].tailX} y={art.lines[0].y}>state(0);</text>
				<path class="squig" d={art.lines[0].squiggle.d} style={'--l:' + art.lines[0].squiggle.length} />
				<path class="rub" d={art.lines[0].rub} />
			</g>
			<g
				class="mistake"
				data-fixed={fixedB}
				data-hit={hitB}
				role="button"
				tabindex="0"
				aria-label={view.fixed[1] ? 'let c = state({ bags: 0 }); press to put the mistake back' : 'let c = state(new Cart()); marked as a mistake, press to fix'}
				onClick={() => fix(1)}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					fix(1);
				}}
			>
				<path class="grab" d={art.lines[1].grab} />
				<g class="hover">
					<path class="press-wash" d={art.lines[1].press.wash} />
					<path class="press-edge" d={art.lines[1].press.edge} />
				</g>
				<g class="fix-wash">
					<path class="wash" d={art.lines[1].fixWash.wash} />
					<path class="wash pool" d={art.lines[1].fixWash.pool} />
					<path class="wash-edge" d={art.lines[1].fixWash.edge} />
				</g>
				<text class="code src" x={art.lines[1].x} y={art.lines[1].y}>let c = state(</text>
				<text class="code src wrong" x={art.lines[1].tailX} y={art.lines[1].y}>new Cart());</text>
				<text class="code src right" x={art.lines[1].tailX} y={art.lines[1].y}>{'{ bags: 0 });'}</text>
				<path class="squig" d={art.lines[1].squiggle.d} style={'--l:' + art.lines[1].squiggle.length} />
				<path class="rub" d={art.lines[1].rub} />
			</g>
			<g
				class="terminal"
				role="button"
				tabindex="0"
				aria-label={left(view) === 0 ? 'Terminal: built' : 'Terminal: build stopped'}
				onClick={knock}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					knock();
				}}
			>
				<g class="shaker">
					<path class="shade" d={art.terminal.shadow} />
					<path class="hatch deep" d={art.terminal.shadowHatch} />
					<path class="paper" d={art.terminal.body} />
					<path class="hatch faint" d={art.terminal.bar} />
					<path class="ink" d={art.terminal.ink} />
					<text class="code prompt" x={art.prompt.x} y={art.prompt.y}>$</text>
					<path class="ink scrawl" d={art.prompt.cmd} />
					<g transform={'translate(' + V.oldX + ' ' + V.oldY + ')'}>
						<g class="crossed" style={'--dx:' + (V.x - V.oldX) + 'px; --dy:' + (V.y - V.oldY) + 'px; --k:' + V.size / V.oldSize}>
							<g class="was was-two">
								<path class="error" d={art.small.cross} />
								<text class="code old" x={art.small.textX} y="0">2 mistakes</text>
								<path class="strike" d={art.small.strikes.two.d} style={'--l:' + art.small.strikes.two.length} />
							</g>
							<g class="was was-one">
								<path class="error" d={art.small.cross} />
								<text class="code old" x={art.small.textX} y="0">1 mistake</text>
								<path class="strike" d={art.small.strikes.one.d} style={'--l:' + art.small.strikes.one.length} />
							</g>
							<g class="was was-built">
								<text class="code old" x="0" y="0">built</text>
								<path class="ink" d={art.small.tick} transform={'translate(' + art.small.tickX + ' 0)'} />
								<path class="strike" d={art.small.strikes.built.d} style={'--l:' + art.small.strikes.built.length} />
							</g>
						</g>
					</g>
					<g class="spot">
						<path class="wash" d={art.wash.wash} />
						<path class="wash pool" d={art.wash.pool} />
						<path class="wash-edge" d={art.wash.edge} />
					</g>
					<g transform={'translate(' + V.x + ' ' + V.y + ')'}>
						<g class="now now-two">
							<path class="error" d={art.big.cross} />
							<text class="code verdict" x={art.big.textX} y="0">2 mistakes</text>
						</g>
						<g class="now now-one">
							<path class="error" d={art.big.cross} />
							<text class="code verdict" x={art.big.textX} y="0">1 mistake</text>
						</g>
						<g class="now now-built">
							<text class="code verdict" x="0" y="0">built</text>
							<path class="ink" d={art.big.tick} transform={'translate(' + art.big.tickX + ' 0)'} />
						</g>
					</g>
				</g>
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a code editor page and a terminal under it. Two real lines sit among scribbled code, each underlined with a red
			squiggle: let n = 0, which a handler below changes with n++, and let c = state(new Cart()). The terminal shows a red cross and 2
			mistakes. Press a marked line: the pen rewrites its end to the fix, let n = state(0) or let c = state({'{'} bags: 0 {'}'}), the
			squiggle is rubbed out, and the count drops; with none left the terminal reads built, with a tick. Press a fixed line to put its
			mistake back. Escape resets.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.squiggles {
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

			.brace,
			.src {
				font-size: 18px;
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

			.mistake {
				cursor: pointer;
				outline: none;
			}

			.grab {
				fill: transparent;
			}

			.hover {
				opacity: 0;
				transition: opacity 160ms ease;
			}

			.mistake:focus-visible .hover {
				opacity: 1;
			}

			@media (hover: hover) {
				.mistake:hover .hover {
					opacity: 1;
				}

				.mistake:hover .src {
					fill: var(--on-accent);
				}

				.terminal:hover .shaker {
					transform: translateY(-2px);
				}
			}

			.mistake:focus-visible .press-edge {
				fill: var(--ink);
				opacity: 1;
			}

			.mistake:focus-visible .src {
				fill: var(--on-accent);
			}

			.mistake:active .src {
				transform: translateY(1px);
			}

			.scene[data-hint='odd'] .first .hover {
				animation: hint-a 1400ms ease-in-out;
			}

			.scene[data-hint='even'] .first .hover {
				animation: hint-b 1400ms ease-in-out;
			}

			@keyframes hint-a {
				30%,
				60% {
					opacity: 0.7;
				}
			}

			@keyframes hint-b {
				30%,
				60% {
					opacity: 0.7;
				}
			}

			.press-wash {
				fill: var(--pink);
				stroke: var(--pink);
				stroke-width: 1.2;
				opacity: 0.6;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in oklch, var(--pink) 60%, var(--cream));
					stroke: color-mix(in oklch, var(--pink) 60%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.press-edge {
				fill: var(--pink);
				opacity: 0.7;
			}

			.squig {
				fill: none;
				stroke: var(--figure-error);
				stroke-width: 1.5;
				stroke-linecap: round;
				stroke-dasharray: var(--l);
				stroke-dashoffset: 0;
			}

			.rub {
				fill: color-mix(in oklch, var(--ink) 30%, transparent);
				opacity: 0;
			}

			.right,
			.fix-wash {
				opacity: 0;
			}

			.mistake[data-fixed='yes'] .wrong {
				opacity: 0;
			}

			.mistake[data-fixed='yes'] .right,
			.mistake[data-fixed='yes'] .fix-wash {
				opacity: 1;
			}

			.mistake[data-fixed='yes'] .squig {
				stroke-dashoffset: var(--l);
			}

			.mistake[data-fixed='yes'] .right {
				fill: var(--on-accent);
			}

			.terminal {
				cursor: pointer;
				outline: none;
			}

			.shaker {
				transition: transform 200ms ease;
			}

			.terminal:focus-visible .paper {
				stroke: var(--ink);
				stroke-width: 1.2;
				stroke-dasharray: 4 4;
			}

			.scene[data-shake='odd'] .shaker {
				animation: shake-a 420ms ease-in-out;
			}

			.scene[data-shake='even'] .shaker {
				animation: shake-b 420ms ease-in-out;
			}

			.scene[data-shake='odd'] .mistake[data-fixed='no'] .squig {
				animation: flash-a 700ms ease-in-out;
			}

			.scene[data-shake='even'] .mistake[data-fixed='no'] .squig {
				animation: flash-b 700ms ease-in-out;
			}

			@keyframes shake-a {
				25% {
					transform: translateX(-6px);
				}

				55% {
					transform: translateX(5px);
				}
			}

			@keyframes shake-b {
				25% {
					transform: translateX(-6px);
				}

				55% {
					transform: translateX(5px);
				}
			}

			@keyframes flash-a {
				40% {
					stroke-width: 3.2;
				}
			}

			@keyframes flash-b {
				40% {
					stroke-width: 3.2;
				}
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

			.scene[data-past='two'] .was-two,
			.scene[data-past='one'] .was-one,
			.scene[data-past='built'] .was-built,
			.scene[data-verdict='two'] .now-two,
			.scene[data-verdict='one'] .now-one,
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
				--ink-out: ink-out-a;
				--wash-in: wash-in-a;
				--erase: erase-a;
				--redraw: redraw-a;
				--rub: rub-a;
			}

			.scene[data-beat='even'] {
				--strike: strike-b;
				--slide: slide-b;
				--ink-in: ink-in-b;
				--ink-out: ink-out-b;
				--wash-in: wash-in-b;
				--erase: erase-b;
				--redraw: redraw-b;
				--rub: rub-b;
			}

			.mistake[data-hit='yes'][data-fixed='yes'] .wrong,
			.mistake[data-hit='yes'][data-fixed='no'] .right {
				animation: var(--ink-out) 260ms ease-in both;
			}

			.mistake[data-hit='yes'][data-fixed='yes'] .right,
			.mistake[data-hit='yes'][data-fixed='no'] .wrong {
				animation: var(--ink-in) 460ms 240ms ease-out both;
			}

			.mistake[data-hit='yes'][data-fixed='yes'] .fix-wash {
				animation: var(--wash-in) 360ms 520ms ease-out both;
			}

			.mistake[data-hit='yes'][data-fixed='yes'] .squig {
				animation: var(--erase) 420ms 80ms ease-in-out both;
			}

			.mistake[data-hit='yes'][data-fixed='yes'] .rub {
				animation: var(--rub) 600ms 40ms ease-out both;
			}

			.mistake[data-hit='yes'][data-fixed='no'] .squig {
				animation: var(--redraw) 380ms 560ms ease-out both;
			}

			.scene:not([data-beat='rest']) .crossed .strike {
				animation: var(--strike) 220ms 520ms ease-out both;
			}

			.scene:not([data-beat='rest']) .crossed {
				animation: var(--slide) 300ms 740ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.scene:not([data-beat='rest']) .now {
				animation: var(--ink-in) 480ms 900ms ease-out both;
			}

			.scene:not([data-beat='rest']) .spot {
				animation: var(--wash-in) 380ms 1000ms ease-out both;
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

			@keyframes erase-a {
				from {
					stroke-dashoffset: 0;
				}

				to {
					stroke-dashoffset: var(--l);
				}
			}

			@keyframes erase-b {
				from {
					stroke-dashoffset: 0;
				}

				to {
					stroke-dashoffset: var(--l);
				}
			}

			@keyframes redraw-a {
				from {
					stroke-dashoffset: var(--l);
				}

				to {
					stroke-dashoffset: 0;
				}
			}

			@keyframes redraw-b {
				from {
					stroke-dashoffset: var(--l);
				}

				to {
					stroke-dashoffset: 0;
				}
			}

			@keyframes rub-a {
				30% {
					opacity: 0.55;
				}
			}

			@keyframes rub-b {
				30% {
					opacity: 0.55;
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

			@keyframes ink-out-a {
				from {
					opacity: 1;
				}
			}

			@keyframes ink-out-b {
				from {
					opacity: 1;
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
