// A card with a window cut like a pair of braces, over a pile of sheets: each sheet's result shows through the same braces. The motion prop picks how the sheet changes.
// Every sheet is a slot drawn at a fixed depth in the paint order; a move hands a sheet from a slot below the pile to one above it only where nothing overlaps.
import { computed, state } from '@markless/core';
import { behind, describe, DURATION, gapOf, leaving, type Motion, moveOf, REFUSE, START, step, type View, WORD, written } from './model.ts';
import { art } from './stencil.art.ts';
import { THINGS } from '../../docs/sound.ts';

export default function StencilAnatomy({
	motion,
}: {
	/** How the sheet under the braces changes: the reading page uses the stack; the others are variants to compare. */
	readonly motion?: Motion;
}) @{
	const kind: Motion = motion ?? 'stack';
	let view = state<View>(START);
	let said = state('');
	const move = computed(() => moveOf(view));
	const topSheet = computed(() => art.sheets[view.top]!);
	const leavingSheet = computed(() => art.sheets[leaving(view)]!);
	const depth1 = computed(() => art.sheets[behind(view, 1)]!);
	const depth2 = computed(() => art.sheets[behind(view, 2)]!);
	const depth3 = computed(() => art.sheets[behind(view, 3)]!);
	const top = kind === 'fan' ? art.fan.top : art.top;
	const box = '0 ' + top + ' ' + art.width + ' ' + (art.height + art.top - top);
	const nextLabel = computed(() => 'Next sheet. The braces show ' + art.sheets[view.top]!.result + ', the result of ' + written(view.top) + '.');
	function go(by: 1 | -1) {
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const moved = step(view, by, performance.now(), calm ? 0 : gapOf(kind));
		if (moved === view) return;
		view = moved;
		said = describe(view);
	}
	function refuse() {
		said = REFUSE;
	}
	function keys(event: KeyboardEvent, by: 1 | -1) {
		if (event.key === 'Escape') {
			view = START;
			said = describe(START);
			return;
		}
		const turn = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'Enter' || event.key === ' ' ? by : 0;
		if (turn === 0) return;
		event.preventDefault();
		go(turn);
	}

	<figure class="anatomy stencil">
		<svg
			class="scene"
			data-motion={kind}
			data-move={move}
			style={'--move: ' + DURATION[kind] + 'ms; --rise: ' + art.fan.rise + 'px'}
			viewBox={box}
			role="group"
			aria-label="a card with a window cut like a pair of braces, over a pile of sheets"
		>
			<path class="pencil" d={art.pencil} />
			<g class="slot under" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={leavingSheet.lines[0].x} y={leavingSheet.lines[0].y}>{leavingSheet.lines[0].text}</text>
					<text class="written" x={leavingSheet.lines[1].x} y={leavingSheet.lines[1].y}>{leavingSheet.lines[1].text}</text>
					<path class="wash" d={leavingSheet.wash} />
					<path class="wash pool" d={leavingSheet.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{leavingSheet.result}</text>
				</g>
			</g>
			<g class="slot rise" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={topSheet.lines[0].x} y={topSheet.lines[0].y}>{topSheet.lines[0].text}</text>
					<text class="written" x={topSheet.lines[1].x} y={topSheet.lines[1].y}>{topSheet.lines[1].text}</text>
					<path class="wash" d={topSheet.wash} />
					<path class="wash pool" d={topSheet.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{topSheet.result}</text>
				</g>
			</g>
			<g class="slot d3" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="hatch" d={art.paper.shadowHatch} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={depth3.lines[0].x} y={depth3.lines[0].y}>{depth3.lines[0].text}</text>
					<text class="written" x={depth3.lines[1].x} y={depth3.lines[1].y}>{depth3.lines[1].text}</text>
					<path class="wash" d={depth3.wash} />
					<path class="wash pool" d={depth3.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{depth3.result}</text>
				</g>
			</g>
			<g class="slot d2" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={depth2.lines[0].x} y={depth2.lines[0].y}>{depth2.lines[0].text}</text>
					<text class="written" x={depth2.lines[1].x} y={depth2.lines[1].y}>{depth2.lines[1].text}</text>
					<path class="wash" d={depth2.wash} />
					<path class="wash pool" d={depth2.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{depth2.result}</text>
				</g>
			</g>
			<g class="slot d1" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={depth1.lines[0].x} y={depth1.lines[0].y}>{depth1.lines[0].text}</text>
					<text class="written" x={depth1.lines[1].x} y={depth1.lines[1].y}>{depth1.lines[1].text}</text>
					<path class="wash" d={depth1.wash} />
					<path class="wash pool" d={depth1.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{depth1.result}</text>
				</g>
			</g>
			<g class="slot second" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={leavingSheet.lines[0].x} y={leavingSheet.lines[0].y}>{leavingSheet.lines[0].text}</text>
					<text class="written" x={leavingSheet.lines[1].x} y={leavingSheet.lines[1].y}>{leavingSheet.lines[1].text}</text>
					<path class="wash" d={leavingSheet.wash} />
					<path class="wash pool" d={leavingSheet.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{leavingSheet.result}</text>
				</g>
			</g>
			<g class="slot top" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={topSheet.lines[0].x} y={topSheet.lines[0].y}>{topSheet.lines[0].text}</text>
					<text class="written" x={topSheet.lines[1].x} y={topSheet.lines[1].y}>{topSheet.lines[1].text}</text>
					<path class="wash" d={topSheet.wash} />
					<path class="wash pool" d={topSheet.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{topSheet.result}</text>
				</g>
			</g>
			<g class="slot over" aria-hidden="true">
				<path class="shadow" d={art.paper.shadow} />
				<path class="paper" d={art.paper.paper} />
				<path class="rule" d={art.paper.rules} />
				<path class="ink" d={art.paper.ink} />
				<g class="content">
					<text class="written" x={leavingSheet.lines[0].x} y={leavingSheet.lines[0].y}>{leavingSheet.lines[0].text}</text>
					<text class="written" x={leavingSheet.lines[1].x} y={leavingSheet.lines[1].y}>{leavingSheet.lines[1].text}</text>
					<path class="wash" d={leavingSheet.wash} />
					<path class="wash pool" d={leavingSheet.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{leavingSheet.result}</text>
				</g>
			</g>
			<g class="old" aria-hidden="true">
				<g class="struck">
					<text class="written" x={leavingSheet.lines[0].x} y={leavingSheet.lines[0].y}>{leavingSheet.lines[0].text}</text>
					<text class="written" x={leavingSheet.lines[1].x} y={leavingSheet.lines[1].y}>{leavingSheet.lines[1].text}</text>
					<path class="wash" d={leavingSheet.wash} />
					<path class="wash pool" d={leavingSheet.washPool} />
					<text class="result" x={art.centre.x} y={art.centre.y}>{leavingSheet.result}</text>
				</g>
				<path class="strike" d={leavingSheet.strike.d} style={'--strike: ' + leavingSheet.strike.length} />
			</g>
			<path class="ink rings" d={art.rings} />
			<rect
				class="peek"
				x={art.peek.x}
				y={kind === 'fan' ? art.fan.top : art.peek.y}
				width={art.peek.w}
				height={kind === 'fan' ? art.peek.h + art.peek.y - art.fan.top : art.peek.h}
				tabindex="0"
				role="button"
				aria-label={nextLabel}
				onClick={() => go(1)}
				onKeyDown={(event) => keys(event, 1)}
			/>
			<g class="cast" aria-hidden="true">
				<path class="shadow" d={art.card.shadow} />
				<path class="hatch" d={art.card.shadowHatch} />
			</g>
			<g class="card" role="img" aria-label="the card: Result, and a window shaped like a pair of braces" onClick={refuse}>
				<path class="board" d={art.card.paper} />
				<path class="hatch tone" d={art.card.tone} />
				<path class="ink" d={art.card.ink} />
				<path class="ink" d={art.card.cut} />
				<path class="ink braces" d={art.card.braces} />
				<text class="word" x={art.card.word.x} y={art.card.word.y}>{WORD}</text>
			</g>
			<g
				class="control prev"
				data-sound={THINGS.paperTap}
				tabindex="0"
				role="button"
				aria-label="Previous sheet"
				onClick={() => go(-1)}
				onKeyDown={(event) => keys(event, -1)}
			>
				<rect class="hit" x={art.prev.hit.x} y={art.prev.hit.y} width={art.prev.hit.size} height={art.prev.hit.size} rx="14" />
				<g class="arrow">
					<path class="ink" d={art.prev.ink} />
				</g>
			</g>
			<g
				class="control next"
				data-sound={THINGS.paperTap}
				tabindex="0"
				role="button"
				aria-label="Next sheet"
				onClick={() => go(1)}
				onKeyDown={(event) => keys(event, 1)}
			>
				<rect class="hit" x={art.next.hit.x} y={art.next.hit.y} width={art.next.hit.size} height={art.next.hit.size} rx="14" />
				<g class="arrow">
					<path class="ink" d={art.next.ink} />
				</g>
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a card printed with the word Result, followed by a window cut in the shape of a pair of curly braces. Under the card
			is a pile of four sheets. The top sheet says at its top what was written, and the window shows its result: name shows Ada,
			guests.length shows 2, name.toUpperCase() shows ADA, and name + '!' shows Ada!. The next arrow, or pressing the
			pile, sends the top sheet to the back; the previous arrow brings the back sheet to the top. The card and its braces never move.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.stencil {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: hidden;
				user-select: none;
				-webkit-user-select: none;
				--shade: color-mix(in oklch, var(--ink) 18%, transparent);
				--sheet: var(--figure-sheet);
				--card: var(--figure-kraft);
				--mark: var(--yellow);

				html.dark & {
					--shade: var(--figure-shade);
					--sheet: color-mix(in oklch, var(--figure-sheet) 82%, var(--ink));
					--card: var(--slab);
					--mark: color-mix(in oklch, var(--yellow) 80%, var(--cream));
				}
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.6;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shadow {
				fill: var(--shade);
				fill-rule: evenodd;
			}

			.hatch {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.65;
				stroke-linecap: round;
				opacity: 0.4;
			}

			.pencil,
			.cast,
			.slot {
				pointer-events: none;
			}

			.ink {
				fill: var(--ink);
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				opacity: 0.25;
			}

			.paper {
				fill: var(--sheet);
			}

			.board {
				fill: var(--card);
				fill-rule: evenodd;
			}

			.tone {
				stroke: var(--ink);
				opacity: 0.35;
			}

			.wash {
				fill: var(--mark);
				mix-blend-mode: multiply;
				opacity: 0.75;

				html.dark & {
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.wash.pool {
				opacity: 0.35;

				html.dark & {
					opacity: 0;
				}
			}

			.result,
			.word {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				fill: var(--ink);
			}

			.result {
				font-size: 50px;
				font-weight: 800;
				text-anchor: middle;

				html.dark & {
					fill: var(--on-accent);
				}
			}

			.written {
				font-family: var(--font-mono, ui-monospace, monospace);
				font-size: 20px;
				font-weight: 600;
				fill: var(--ink);
			}

			.word {
				font-size: 44px;
				font-weight: 700;
			}


			.slot {
				transform-box: view-box;
				transform-origin: 430px 162px;
				transform: var(--p0);
			}

			.scene {
				--p0: translate(0px, 0px) rotate(-0.8deg);
				--p1: translate(6px, -6px) rotate(0.9deg);
				--p2: translate(12px, -11px) rotate(-1.5deg);
				--p3: translate(17px, -16px) rotate(0.5deg);
			}

			.scene[data-motion='fan'] {
				--p0: translate(0px, 0px) rotate(-0.8deg);
				--p1: translate(6px, calc(-1 * var(--rise))) rotate(0.6deg);
				--p2: translate(12px, calc(-2 * var(--rise))) rotate(-0.9deg);
				--p3: translate(18px, calc(-3 * var(--rise))) rotate(0.5deg);
			}

			.scene[data-motion='flip'] .slot {
				transform-origin: 430px 16px;
			}

			.d1 {
				transform: var(--p1);
			}

			.d2 {
				transform: var(--p2);
			}

			.d3 {
				transform: var(--p3);
			}

			.slot.under,
			.slot.rise,
			.slot.second,
			.slot.over,
			.old,
			.rings,
			.scene[data-motion='rewrite'] :is(.d1, .d2, .d3) {
				visibility: hidden;
			}

			.scene[data-motion='flip'] .rings {
				visibility: visible;
			}

			.scene:not([data-motion='fan']) :is(.d1, .d2, .d3) .content {
				display: none;
			}

			.struck .wash {
				opacity: 0.4;
			}

			.strike {
				fill: none;
				stroke: var(--ink);
				stroke-width: 3;
				stroke-linecap: round;
				stroke-dasharray: var(--strike) 100000;
			}

			.scene[data-motion='stack'][data-move='next-odd'] .slot.top {
				animation: stack-top-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='next-even'] .slot.top {
				animation: stack-top-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='next-odd'] .slot.under {
				animation: stack-under-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='next-even'] .slot.under {
				animation: stack-under-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='prev-odd'] .slot.top {
				animation: stack-top-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='prev-even'] .slot.top {
				animation: stack-top-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='prev-odd'] .slot.second {
				animation: stack-second-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='stack'][data-move='prev-even'] .slot.second {
				animation: stack-second-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='next-odd'] .slot.top {
				animation: flip-top-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='next-even'] .slot.top {
				animation: flip-top-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='next-odd'] .slot.over {
				animation: flip-over-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='next-even'] .slot.over {
				animation: flip-over-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='next-odd'] .slot.under {
				animation: flip-under-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='next-even'] .slot.under {
				animation: flip-under-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='prev-odd'] .slot.rise {
				animation: flip-rise-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='prev-even'] .slot.rise {
				animation: flip-rise-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='prev-odd'] .slot.top {
				animation: flip-top-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='prev-even'] .slot.top {
				animation: flip-top-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='prev-odd'] .slot.second {
				animation: flip-second-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='flip'][data-move='prev-even'] .slot.second {
				animation: flip-second-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='next-odd'] .slot.over {
				animation: pull-over-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='next-even'] .slot.over {
				animation: pull-over-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='next-odd'] .slot.under {
				animation: pull-under-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='next-even'] .slot.under {
				animation: pull-under-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='next-odd'] .slot.top {
				animation: pull-top-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='next-even'] .slot.top {
				animation: pull-top-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='prev-odd'] .slot.rise {
				animation: pull-rise-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='prev-even'] .slot.rise {
				animation: pull-rise-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='prev-odd'] .slot.top {
				animation: pull-top-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='prev-even'] .slot.top {
				animation: pull-top-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='prev-odd'] .slot.second {
				animation: pull-second-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='pull'][data-move='prev-even'] .slot.second {
				animation: pull-second-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-odd'] .slot.over {
				animation: fan-over-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-even'] .slot.over {
				animation: fan-over-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-odd'] .slot.under {
				animation: fan-under-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-even'] .slot.under {
				animation: fan-under-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-odd'] .slot.top {
				animation: fan-top-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-even'] .slot.top {
				animation: fan-top-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-odd'] .d1 {
				animation: fan-d1-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-even'] .d1 {
				animation: fan-d1-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-odd'] .d2 {
				animation: fan-d2-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-even'] .d2 {
				animation: fan-d2-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-odd'] .d3 {
				animation: fan-d3-next-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='next-even'] .d3 {
				animation: fan-d3-next-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-odd'] .slot.rise {
				animation: fan-rise-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-even'] .slot.rise {
				animation: fan-rise-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-odd'] .slot.top {
				animation: fan-top-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-even'] .slot.top {
				animation: fan-top-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-odd'] .d1 {
				animation: fan-d1-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-even'] .d1 {
				animation: fan-d1-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-odd'] .d2 {
				animation: fan-d2-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-even'] .d2 {
				animation: fan-d2-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-odd'] .d3 {
				animation: fan-d3-prev-a var(--move) ease-in-out;
			}

			.scene[data-motion='fan'][data-move='prev-even'] .d3 {
				animation: fan-d3-prev-b var(--move) ease-in-out;
			}

			.scene[data-motion='rewrite'][data-move='next-odd'] .old {
				animation: rewrite-old-next-a var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='next-odd'] .strike {
				animation: rewrite-strike-next-a var(--move) ease-out;
			}

			.scene[data-motion='rewrite'][data-move='next-odd'] .slot.top .content {
				animation: rewrite-new-next-a var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='next-even'] .old {
				animation: rewrite-old-next-b var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='next-even'] .strike {
				animation: rewrite-strike-next-b var(--move) ease-out;
			}

			.scene[data-motion='rewrite'][data-move='next-even'] .slot.top .content {
				animation: rewrite-new-next-b var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='prev-odd'] .old {
				animation: rewrite-old-prev-a var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='prev-odd'] .strike {
				animation: rewrite-strike-prev-a var(--move) ease-out;
			}

			.scene[data-motion='rewrite'][data-move='prev-odd'] .slot.top .content {
				animation: rewrite-new-prev-a var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='prev-even'] .old {
				animation: rewrite-old-prev-b var(--move) linear;
			}

			.scene[data-motion='rewrite'][data-move='prev-even'] .strike {
				animation: rewrite-strike-prev-b var(--move) ease-out;
			}

			.scene[data-motion='rewrite'][data-move='prev-even'] .slot.top .content {
				animation: rewrite-new-prev-b var(--move) linear;
			}

			@keyframes stack-top-next-a {
				0% {
					transform: var(--p1);
				}
			}

			@keyframes stack-top-next-b {
				0% {
					transform: var(--p1);
				}
			}

			@keyframes stack-under-next-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				50% {
					transform: translate(26px, 42px) rotate(2.4deg);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes stack-under-next-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				50% {
					transform: translate(26px, 42px) rotate(2.4deg);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes stack-top-prev-a {
				0% {
					transform: var(--p3);
				}

				50% {
					transform: translate(26px, 42px) rotate(2.4deg);
				}
			}

			@keyframes stack-top-prev-b {
				0% {
					transform: var(--p3);
				}

				50% {
					transform: translate(26px, 42px) rotate(2.4deg);
				}
			}

			@keyframes stack-second-prev-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				100% {
					visibility: visible;
					transform: var(--p1);
				}
			}

			@keyframes stack-second-prev-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				100% {
					visibility: visible;
					transform: var(--p1);
				}
			}

			@keyframes flip-top-next-a {
				0% {
					transform: var(--p1);
				}
			}

			@keyframes flip-top-next-b {
				0% {
					transform: var(--p1);
				}
			}

			@keyframes flip-over-next-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				54% {
					visibility: visible;
					transform: var(--p0) scaleY(0.02);
				}

				55% {
					visibility: hidden;
				}
			}

			@keyframes flip-over-next-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				54% {
					visibility: visible;
					transform: var(--p0) scaleY(0.02);
				}

				55% {
					visibility: hidden;
				}
			}

			@keyframes flip-under-next-a {
				0% {
					visibility: hidden;
				}

				54% {
					visibility: hidden;
					transform: var(--p3) scaleY(0.02);
				}

				55% {
					visibility: visible;
					transform: var(--p3) scaleY(0.02);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes flip-under-next-b {
				0% {
					visibility: hidden;
				}

				54% {
					visibility: hidden;
					transform: var(--p3) scaleY(0.02);
				}

				55% {
					visibility: visible;
					transform: var(--p3) scaleY(0.02);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes flip-rise-prev-a {
				0% {
					visibility: visible;
					transform: var(--p3);
				}

				44% {
					visibility: visible;
					transform: var(--p3) scaleY(0.02);
				}

				45% {
					visibility: hidden;
				}
			}

			@keyframes flip-rise-prev-b {
				0% {
					visibility: visible;
					transform: var(--p3);
				}

				44% {
					visibility: visible;
					transform: var(--p3) scaleY(0.02);
				}

				45% {
					visibility: hidden;
				}
			}

			@keyframes flip-top-prev-a {
				0% {
					visibility: hidden;
					transform: var(--p0) scaleY(0.02);
				}

				45% {
					visibility: hidden;
					transform: var(--p0) scaleY(0.02);
				}

				46% {
					visibility: visible;
					transform: var(--p0) scaleY(0.02);
				}
			}

			@keyframes flip-top-prev-b {
				0% {
					visibility: hidden;
					transform: var(--p0) scaleY(0.02);
				}

				45% {
					visibility: hidden;
					transform: var(--p0) scaleY(0.02);
				}

				46% {
					visibility: visible;
					transform: var(--p0) scaleY(0.02);
				}
			}

			@keyframes flip-second-prev-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				45% {
					visibility: visible;
					transform: var(--p0);
				}

				100% {
					visibility: visible;
					transform: var(--p1);
				}
			}

			@keyframes flip-second-prev-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				45% {
					visibility: visible;
					transform: var(--p0);
				}

				100% {
					visibility: visible;
					transform: var(--p1);
				}
			}

			@keyframes pull-over-next-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				49% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: hidden;
				}
			}

			@keyframes pull-over-next-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				49% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: hidden;
				}
			}

			@keyframes pull-under-next-a {
				0% {
					visibility: hidden;
				}

				49% {
					visibility: hidden;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes pull-under-next-b {
				0% {
					visibility: hidden;
				}

				49% {
					visibility: hidden;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes pull-top-next-a {
				0% {
					transform: translate(0px, 40px) rotate(-0.8deg);
				}
			}

			@keyframes pull-top-next-b {
				0% {
					transform: translate(0px, 40px) rotate(-0.8deg);
				}
			}

			@keyframes pull-rise-prev-a {
				0% {
					visibility: visible;
					transform: var(--p3);
				}

				49% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: hidden;
				}
			}

			@keyframes pull-rise-prev-b {
				0% {
					visibility: visible;
					transform: var(--p3);
				}

				49% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: hidden;
				}
			}

			@keyframes pull-top-prev-a {
				0% {
					visibility: hidden;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				49% {
					visibility: hidden;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}
			}

			@keyframes pull-top-prev-b {
				0% {
					visibility: hidden;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				49% {
					visibility: hidden;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}

				50% {
					visibility: visible;
					transform: translate(0px, -34px) rotate(-0.8deg);
				}
			}

			@keyframes pull-second-prev-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				100% {
					visibility: visible;
					transform: var(--p1);
				}
			}

			@keyframes pull-second-prev-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				100% {
					visibility: visible;
					transform: var(--p1);
				}
			}

			@keyframes fan-over-next-a {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				44% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: hidden;
				}
			}

			@keyframes fan-over-next-b {
				0% {
					visibility: visible;
					transform: var(--p0);
				}

				44% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: hidden;
				}
			}

			@keyframes fan-under-next-a {
				0% {
					visibility: hidden;
				}

				44% {
					visibility: hidden;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes fan-under-next-b {
				0% {
					visibility: hidden;
				}

				44% {
					visibility: hidden;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				100% {
					visibility: visible;
					transform: var(--p3);
				}
			}

			@keyframes fan-top-next-a {
				0% {
					transform: var(--p1);
				}

				40% {
					transform: var(--p1);
				}
			}

			@keyframes fan-top-next-b {
				0% {
					transform: var(--p1);
				}

				40% {
					transform: var(--p1);
				}
			}

			@keyframes fan-d1-next-a {
				0% {
					transform: var(--p2);
				}

				40% {
					transform: var(--p2);
				}
			}

			@keyframes fan-d1-next-b {
				0% {
					transform: var(--p2);
				}

				40% {
					transform: var(--p2);
				}
			}

			@keyframes fan-d2-next-a {
				0% {
					transform: var(--p3);
				}

				40% {
					transform: var(--p3);
				}
			}

			@keyframes fan-d2-next-b {
				0% {
					transform: var(--p3);
				}

				40% {
					transform: var(--p3);
				}
			}

			@keyframes fan-d3-next-a {
				0% {
					visibility: hidden;
				}

				100% {
					visibility: hidden;
				}
			}

			@keyframes fan-d3-next-b {
				0% {
					visibility: hidden;
				}

				100% {
					visibility: hidden;
				}
			}

			@keyframes fan-rise-prev-a {
				0% {
					visibility: visible;
					transform: var(--p3);
				}

				44% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: hidden;
				}
			}

			@keyframes fan-rise-prev-b {
				0% {
					visibility: visible;
					transform: var(--p3);
				}

				44% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: hidden;
				}
			}

			@keyframes fan-top-prev-a {
				0% {
					visibility: hidden;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				44% {
					visibility: hidden;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}
			}

			@keyframes fan-top-prev-b {
				0% {
					visibility: hidden;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				44% {
					visibility: hidden;
					transform: translate(-284px, 0px) rotate(-1deg);
				}

				45% {
					visibility: visible;
					transform: translate(-284px, 0px) rotate(-1deg);
				}
			}

			@keyframes fan-d1-prev-a {
				0% {
					transform: var(--p0);
				}

				45% {
					transform: var(--p0);
				}
			}

			@keyframes fan-d1-prev-b {
				0% {
					transform: var(--p0);
				}

				45% {
					transform: var(--p0);
				}
			}

			@keyframes fan-d2-prev-a {
				0% {
					transform: var(--p1);
				}

				45% {
					transform: var(--p1);
				}
			}

			@keyframes fan-d2-prev-b {
				0% {
					transform: var(--p1);
				}

				45% {
					transform: var(--p1);
				}
			}

			@keyframes fan-d3-prev-a {
				0% {
					transform: var(--p2);
				}

				45% {
					transform: var(--p2);
				}
			}

			@keyframes fan-d3-prev-b {
				0% {
					transform: var(--p2);
				}

				45% {
					transform: var(--p2);
				}
			}

			@keyframes rewrite-old-next-a {
				0% {
					visibility: visible;
					opacity: 1;
				}

				45% {
					visibility: visible;
					opacity: 1;
				}

				62% {
					visibility: visible;
					opacity: 0;
				}

				100% {
					visibility: hidden;
					opacity: 0;
				}
			}

			@keyframes rewrite-strike-next-a {
				0% {
					stroke-dashoffset: var(--strike);
				}

				40% {
					stroke-dashoffset: 0;
				}
			}

			@keyframes rewrite-new-next-a {
				0% {
					clip-path: inset(0 100% 0 0);
				}

				55% {
					clip-path: inset(0 100% 0 0);
				}

				100% {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes rewrite-old-next-b {
				0% {
					visibility: visible;
					opacity: 1;
				}

				45% {
					visibility: visible;
					opacity: 1;
				}

				62% {
					visibility: visible;
					opacity: 0;
				}

				100% {
					visibility: hidden;
					opacity: 0;
				}
			}

			@keyframes rewrite-strike-next-b {
				0% {
					stroke-dashoffset: var(--strike);
				}

				40% {
					stroke-dashoffset: 0;
				}
			}

			@keyframes rewrite-new-next-b {
				0% {
					clip-path: inset(0 100% 0 0);
				}

				55% {
					clip-path: inset(0 100% 0 0);
				}

				100% {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes rewrite-old-prev-a {
				0% {
					visibility: visible;
					opacity: 1;
				}

				45% {
					visibility: visible;
					opacity: 1;
				}

				62% {
					visibility: visible;
					opacity: 0;
				}

				100% {
					visibility: hidden;
					opacity: 0;
				}
			}

			@keyframes rewrite-strike-prev-a {
				0% {
					stroke-dashoffset: var(--strike);
				}

				40% {
					stroke-dashoffset: 0;
				}
			}

			@keyframes rewrite-new-prev-a {
				0% {
					clip-path: inset(0 100% 0 0);
				}

				55% {
					clip-path: inset(0 100% 0 0);
				}

				100% {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes rewrite-old-prev-b {
				0% {
					visibility: visible;
					opacity: 1;
				}

				45% {
					visibility: visible;
					opacity: 1;
				}

				62% {
					visibility: visible;
					opacity: 0;
				}

				100% {
					visibility: hidden;
					opacity: 0;
				}
			}

			@keyframes rewrite-strike-prev-b {
				0% {
					stroke-dashoffset: var(--strike);
				}

				40% {
					stroke-dashoffset: 0;
				}
			}

			@keyframes rewrite-new-prev-b {
				0% {
					clip-path: inset(0 100% 0 0);
				}

				55% {
					clip-path: inset(0 100% 0 0);
				}

				100% {
					clip-path: inset(0 0 0 0);
				}
			}

			.peek {
				fill: transparent;
				outline: none;
				cursor: pointer;
			}

			.peek:focus-visible,
			.control:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 1.6;
				stroke-dasharray: 5 5;
			}

			.card {
				cursor: default;
			}

			.control {
				outline: none;
				cursor: pointer;
			}

			.hit {
				fill: transparent;
			}

			.arrow {
				transition: translate 140ms ease;
			}

			.control:active .arrow {
				translate: 0 2px;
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
