// One line, `let cart = state(0)`, and two visitors' phones: inside the component each phone keeps its own cart; lift the line above it and the build stops, while the phones show in pencil the one shared cart that would have shipped.
import { computed, state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { add, describe, nearest, other, place, shared, START, verdictOf, type Place, type View } from './visitors-model.ts';
import { art } from './visitors.art.ts';

const S = art.seats;
const ROWS = { top: S.places.top.y, body: S.places.body.y };
const C = S.count;

export default function VisitorsAnatomy() @{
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
	const lineX = computed(() => S.places[target].x);
	const lineY = computed(() => (held ? dragY : S.places[view.place].y));
	const lineStyle = computed(() => 'transform: translate(' + lineX + 'px, ' + lineY + 'px)');
	const countA = computed(() => view.carts[0]);
	const countB = computed(() => view.carts[1]);
	const oldA = computed(() => view.olds[0]);
	const oldB = computed(() => view.olds[1]);
	const markA = computed(() => (oldA === '' ? 'none' : 'set'));
	const markB = computed(() => (oldB === '' ? 'none' : 'set'));
	const hitA = computed(() => (view.changed === 'a' ? 'yes' : 'no'));
	const hitB = computed(() => (view.changed === 'b' ? 'yes' : 'no'));
	const ghost = computed(() => shared(view));

	function settle(to: Place) {
		play = 'touched';
		const next = place(view, to);
		if (next === view) return;
		view = next;
		said = describe(next);
	}

	function bag(who: 0 | 1) {
		play = 'touched';
		const next = add(view, who);
		if (next === view) return;
		view = next;
		said = describe(next);
	}

	<figure
		class="anatomy visitors"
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
			said = describe(START);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + art.view.w + ' ' + art.view.h} data-beat={view.beat} data-verdict={verdict} data-place={view.place} data-changed={view.changed} data-held={held ? 'yes' : 'no'}>
			<path class="pencil" d={art.pencil} />
			<g class="editor">
				<path class="shade" d={art.editor.shadow} />
				<path class="hatch deep" d={art.editor.shadowHatch} />
				<path class="paper" d={art.editor.body} />
				<path class="hatch faint" d={art.editor.bar} />
				<path class="paper" d={art.editor.tab} />
				<path class="ink" d={art.editor.ink} />
				<path class="zone" d={art.code.zone} />
				<path class="ink guide" d={art.code.guide} />
				<path class="ink scrawl" d={art.code.scribbles} />
				<text class="code brace" x={art.code.braces[0].x} y={art.code.braces[0].y}>{art.code.braces[0].t}</text>
				<text class="code brace" x={art.code.braces[1].x} y={art.code.braces[1].y}>{art.code.braces[1].t}</text>
				<path class="hatch faint" d={art.code.foot} />
				<g class="spot">
					<path class="wash" d={art.wash.wash} />
					<path class="wash pool" d={art.wash.pool} />
					<path class="wash-edge" d={art.wash.edge} />
				</g>
				<g transform={'translate(' + S.foot.x + ' ' + S.foot.y + ')'}>
					<g class="now now-stopped">
						<path class="error" d={art.big.cross} />
						<text class="code verdict" x={art.big.textX} y="0">build stopped</text>
					</g>
					<g class="now now-built">
						<text class="code verdict" x="0" y="0">built</text>
						<path class="ink" d={art.big.tick} transform={'translate(' + art.big.tickX + ' 0)'} />
					</g>
				</g>
			</g>
			<g
				class="phone"
				data-hit={hitA}
				role="button"
				tabindex="0"
				aria-label="Add a bag on the first visitor's phone"
				onClick={() => bag(0)}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					bag(0);
				}}
			>
				<path class="shade" d={art.phones[0].shadow} />
				<path class="hatch deep" d={art.phones[0].shadowHatch} />
				<path class="paper" d={art.phones[0].body} />
				<path class="glass" d={art.phones[0].screen} />
				<path class="hatch" d={art.phones[0].rim} />
				<path class="ink" d={art.phones[0].ink} />
				<path class="ink cart" d={art.phones[0].cart} />
				<g class="real" data-mark={markA}>
					<g class="count-wash">
						<path class="wash" d={art.phones[0].wash.wash} />
						<path class="wash pool" d={art.phones[0].wash.pool} />
						<path class="wash-edge" d={art.phones[0].wash.edge} />
					</g>
					<g transform={'translate(' + (S.phones[0] + C.oldDx) + ' ' + C.oldY + ')'}>
						<g class="crossed" style={'--dx:' + -C.oldDx + 'px; --dy:' + (C.y - C.oldY) + 'px; --k:' + C.size / C.oldSize}>
							<text class="count old">{oldA}</text>
							<path class="strike" d={art.phones[0].strike.d} style={'--l:' + art.phones[0].strike.length} />
						</g>
					</g>
					<text class="count now-count" x={S.phones[0]} y={C.y}>{countA}</text>
				</g>
				<text class="count ghost" x={S.phones[0]} y={C.y}>{ghost}</text>
				<g transform={'translate(' + art.phones[0].tab.x + ' ' + art.phones[0].tab.y + ')'}><g class="tab">
					<path class="tab-side" d={art.phones[0].tab.side} />
					<path class="tab-face" d={art.phones[0].tab.face} />
					<path class="tab-wash" d={art.phones[0].tab.wash} />
					<path class="tab-ink" d={art.phones[0].tab.ink} />
					<text class="plus" x={art.phones[0].tab.width / 2} y="22">+</text>
				</g></g>
			</g>
			<g
				class="phone"
				data-hit={hitB}
				role="button"
				tabindex="0"
				aria-label="Add a bag on the second visitor's phone"
				onClick={() => bag(1)}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					bag(1);
				}}
			>
				<path class="shade" d={art.phones[1].shadow} />
				<path class="hatch deep" d={art.phones[1].shadowHatch} />
				<path class="paper" d={art.phones[1].body} />
				<path class="glass" d={art.phones[1].screen} />
				<path class="hatch" d={art.phones[1].rim} />
				<path class="ink" d={art.phones[1].ink} />
				<path class="ink cart" d={art.phones[1].cart} />
				<g class="real" data-mark={markB}>
					<g class="count-wash">
						<path class="wash" d={art.phones[1].wash.wash} />
						<path class="wash pool" d={art.phones[1].wash.pool} />
						<path class="wash-edge" d={art.phones[1].wash.edge} />
					</g>
					<g transform={'translate(' + (S.phones[1] + C.oldDx) + ' ' + C.oldY + ')'}>
						<g class="crossed" style={'--dx:' + -C.oldDx + 'px; --dy:' + (C.y - C.oldY) + 'px; --k:' + C.size / C.oldSize}>
							<text class="count old">{oldB}</text>
							<path class="strike" d={art.phones[1].strike.d} style={'--l:' + art.phones[1].strike.length} />
						</g>
					</g>
					<text class="count now-count" x={S.phones[1]} y={C.y}>{countB}</text>
				</g>
				<text class="count ghost" x={S.phones[1]} y={C.y}>{ghost}</text>
				<g transform={'translate(' + art.phones[1].tab.x + ' ' + art.phones[1].tab.y + ')'}><g class="tab">
					<path class="tab-side" d={art.phones[1].tab.side} />
					<path class="tab-face" d={art.phones[1].tab.face} />
					<path class="tab-wash" d={art.phones[1].tab.wash} />
					<path class="tab-ink" d={art.phones[1].tab.ink} />
					<text class="plus" x={art.phones[1].tab.width / 2} y="22">+</text>
				</g></g>
			</g>
			<path class="tie" d={art.tie} />
			<g
				class="line"
				style={lineStyle}
				tabindex="0"
				role="slider"
				aria-label="let cart = state(0)"
				aria-valuemin="0"
				aria-valuemax="1"
				aria-valuenow={view.place === 'top' ? 0 : 1}
				aria-valuetext={view.place === 'top' ? 'above the component' : 'inside the component'}
				onPointerDown={(event) => {
					capture(event);
					play = 'touched';
					const svg = (event.currentTarget as SVGGElement).ownerSVGElement;
					scale = svg ? art.view.w / svg.getBoundingClientRect().width : 1;
					moved = false;
					fromY = event.clientY;
					const where = view.place;
					fromAt = S.places[where].y;
					dragY = fromAt;
					held = true;
				}}
				onPointerMove={(event) => {
					if (!held) return;
					const dy = (event.clientY - fromY) * scale;
					if (Math.abs(dy) > 4) moved = true;
					dragY = Math.min(S.drag.max, Math.max(S.drag.min, fromAt + dy));
				}}
				onPointerUp={() => {
					if (!held) return;
					held = false;
					const where = view.place;
					settle(moved ? nearest(dragY, ROWS) : other(where));
				}}
				onPointerCancel={() => {
					held = false;
				}}
				onTouchMove={(event) => event.preventDefault()}
				onKeyDown={(event) => {
					const where = view.place;
					if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
						event.preventDefault();
						settle('top');
					} else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
						event.preventDefault();
						settle('body');
					} else if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						settle(other(where));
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
			An ink drawing of a small code editor and two phones, one per visitor. The editor holds one real line, let cart = state(0), inside the
			component, and its footer says built. Each phone shows its own cart count with a plus button: press one and only that phone's count
			goes up. Drag or press the line up above the component: the footer shows a red cross and build stopped, and both phones show in
			pencil the one cart they would have shared, so a press on either phone moves both. Escape puts everything back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.visitors {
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
				--graphite: color-mix(in oklch, var(--ink) 55%, transparent);

				html.dark & {
					--shade-ink: var(--figure-hatch);
				}
			}

			.paper {
				fill: var(--sheet);
			}

			.glass {
				fill: color-mix(in oklch, var(--sheet) 70%, white);

				html.dark & {
					fill: var(--raised);
				}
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

			.brace {
				font-size: 15px;
				font-weight: 700;
			}

			.verdict {
				font-size: 17px;
				font-weight: 800;
			}

			.line-text {
				font-size: 15px;
				font-weight: 800;
				fill: var(--on-accent);
			}

			.count {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				fill: var(--ink);
			}

			.now-count {
				font-size: 46px;
				font-weight: 800;
			}

			.real[data-mark='set'] .now-count {
				fill: var(--on-accent);
			}

			.old {
				font-size: 17px;
				font-weight: 600;
				opacity: 0.6;
			}

			.ghost {
				font-size: 46px;
				font-weight: 500;
				stroke: var(--graphite);
				stroke-width: 1.7;
				stroke-dasharray: 5 2.5;
				fill: color-mix(in oklch, var(--ink) 10%, transparent);
				opacity: 0;
			}

			.tie {
				fill: none;
				stroke: var(--graphite);
				stroke-width: 0.8;
				stroke-linecap: round;
				stroke-dasharray: 900;
				stroke-dashoffset: 900;
				opacity: 0;
			}

			.scene[data-place='top'] .tie {
				opacity: 1;
				stroke-dashoffset: 0;
			}

			.scene[data-place='top'] .ghost {
				opacity: 1;
			}

			.scene[data-place='top'] .real {
				opacity: 0;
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

			.phone {
				cursor: pointer;
				outline: none;
				transform-box: fill-box;
				transform-origin: 50% 100%;
				transition: transform 220ms ease;
			}

			.phone:focus-visible .glass {
				stroke: var(--ink);
				stroke-width: 1.2;
				stroke-dasharray: 4 4;
			}

			.phone:active .tab {
				transform: translateY(2px);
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
					transform: translateY(-9px);
				}
			}

			@keyframes nudge-b {
				35%,
				55% {
					transform: translateY(-9px);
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

			.tab-face {
				fill: color-mix(in oklch, var(--pink) 55%, var(--cream));
			}

			.tab-wash {
				fill: var(--pink);
				opacity: 0.7;

				html.dark & {
					opacity: 1;
				}
			}

			.tab-side {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				stroke-linecap: round;
				opacity: 0.8;
			}

			.tab-ink {
				fill: var(--ink);
			}

			.plus {
				font: 800 22px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				fill: var(--on-accent);
			}

			.strike {
				fill: none;
				stroke: var(--ink);
				stroke-width: 1.4;
				stroke-linecap: round;
				stroke-dasharray: var(--l);
			}

			.now,
			.spot,
			.count-wash {
				opacity: 0;
			}

			.real[data-mark='none'] .crossed {
				display: none;
			}

			.scene[data-verdict='stopped'] .now-stopped,
			.scene[data-verdict='built'] .now-built,
			.scene[data-verdict='built'] .spot,
			.real[data-mark='set'] .count-wash {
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
				--draw: draw-a;
				--sink: sink-a;
			}

			.scene[data-beat='even'] {
				--strike: strike-b;
				--slide: slide-b;
				--ink-in: ink-in-b;
				--wash-in: wash-in-b;
				--draw: draw-b;
				--sink: sink-b;
			}

			.scene[data-changed='line'] .now {
				animation: var(--ink-in) 480ms 120ms ease-out both;
			}

			.scene[data-changed='line'] .spot {
				animation: var(--wash-in) 380ms 300ms ease-out both;
			}

			.scene[data-changed='line'][data-place='top'] .tie {
				animation: var(--draw) 700ms 300ms ease-out both;
			}

			.scene[data-changed='line'][data-place='top'] .ghost,
			.scene[data-place='top']:is([data-changed='a'], [data-changed='b']) .ghost {
				animation: var(--ink-in) 520ms 160ms ease-out both;
			}

			.scene[data-place='top']:is([data-changed='a'], [data-changed='b']) .phone:not([data-hit='yes']) .ghost {
				animation-delay: 380ms;
			}

			.scene[data-place='body'] .phone[data-hit='yes'] .strike {
				animation: var(--strike) 200ms ease-out both;
			}

			.scene[data-place='body'] .phone[data-hit='yes'] .crossed {
				animation: var(--slide) 280ms 200ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.scene[data-place='body'] .phone[data-hit='yes'] .now-count {
				animation: var(--ink-in) 460ms 380ms ease-out both;
			}

			.scene[data-place='body'] .phone[data-hit='yes'] .count-wash {
				animation: var(--wash-in) 360ms 440ms ease-out both;
			}

			.phone[data-hit='yes'] .tab {
				animation: var(--sink) 260ms ease-out;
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

			@keyframes draw-a {
				from {
					stroke-dashoffset: 900;
				}
			}

			@keyframes draw-b {
				from {
					stroke-dashoffset: 900;
				}
			}

			@keyframes sink-a {
				40% {
					transform: translateY(3px);
				}
			}

			@keyframes sink-b {
				40% {
					transform: translateY(3px);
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

				.phone:hover {
					transform: rotate(-1.5deg) translateY(-2px);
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
