// Two cards called .card from two files and one pot of paint from left.tsrx: drag the brush onto a card; it takes on the left one and runs off the right one, and the class Markless added to each file shows.
import { computed, element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { cardAt, classOf, describeStroke, ruleOf } from './model.ts';
import type { Aim, Card } from './model.ts';
import { art } from './paint-pot.art.ts';

const [left, right] = art.cards;

export default function PaintPotAnatomy() @{
	let wet = state(false);
	let runs = state(0);
	let lift = state<Aim>('none');
	let over = state<Aim>('none');
	let drag = state<'off' | 'pressed' | 'moving'>('off');
	let dx = state(0);
	let dy = state(0);
	let fromX = state(0);
	let fromY = state(0);
	let scale = state(1);
	let said = state('');
	const scene = element<SVGSVGElement>();
	const leftClass = computed(() => classOf('left', art.scopes, wet));
	const rightClass = computed(() => classOf('right', art.scopes, runs > 0));
	const rule = computed(() => ruleOf(art.scopes, wet || runs > 0));
	const beat = computed(() => (runs % 2 ? 'odd' : 'even'));
	const offset = computed(() => (lift === 'none' ? [0, 0] : art.brush.aims[lift]));
	const place = computed(() => 'transform: translate(' + ((offset[0] ?? 0) + dx) + 'px, ' + ((offset[1] ?? 0) + dy) + 'px)');

	function rest() {
		lift = 'none';
		over = 'none';
		drag = 'off';
		dx = 0;
		dy = 0;
	}
	function brush(card: Card) {
		rest();
		if (card === 'left') wet = true;
		else runs = runs + 1;
		said = describeStroke(card, art.scopes);
	}
	function tipOver(): Aim {
		return cardAt(art.faces, art.brush.tip[0] + (offset[0] ?? 0) + dx, art.brush.tip[1] + (offset[1] ?? 0) + dy);
	}
	function press(event: PointerEvent) {
		if (event.button !== 0) return;
		capture(event);
		const box = scene?.getBoundingClientRect();
		scale = box && box.width > 0 ? art.width / box.width : 1;
		fromX = event.clientX;
		fromY = event.clientY;
		drag = 'pressed';
	}
	function move(event: PointerEvent) {
		if (drag === 'off') return;
		const mx = (event.clientX - fromX) * scale;
		const my = (event.clientY - fromY) * scale;
		if (drag === 'pressed' && Math.hypot(mx, my) < 3) return;
		drag = 'moving';
		dx = mx;
		dy = my;
		over = tipOver();
	}
	function release() {
		if (drag === 'pressed') {
			drag = 'off';
			if (lift === 'none') return pickUp('left');
			return brush(lift);
		}
		if (drag !== 'moving') return;
		const card = tipOver();
		if (card === 'none') return rest();
		brush(card);
	}
	function pickUp(card: Card) {
		lift = card;
		said = 'The brush is over the ' + card + ' card. Press it to paint, or the arrow keys to pick the other card.';
	}
	function aimed(event: MouseEvent) {
		if (lift === 'none' || drag !== 'off') return;
		const box = scene?.getBoundingClientRect();
		if (!box || box.width === 0) return;
		const s = art.width / box.width;
		const card = cardAt(art.faces, (event.clientX - box.left) * s, (event.clientY - box.top) * s);
		if (card === 'none') return rest();
		brush(card);
	}
	function keys(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		event.preventDefault();
		if (event.key === 'ArrowLeft') return pickUp('left');
		if (event.key === 'ArrowRight') return pickUp('right');
		if (lift === 'none') return pickUp('left');
		brush(lift);
	}
	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		if (lift !== 'none') return rest();
		wet = false;
		runs = 0;
		said = 'Both cards are clean again and the brush is back in the pot.';
	}

	<figure
		class="anatomy paint-pot"
		data-wet={wet ? 'yes' : 'no'}
		data-runs={runs > 0 ? 'yes' : 'no'}
		data-beat={beat}
		data-lift={lift}
		data-over={over}
		data-drag={drag}
		onKeyDown={escape}
	>
		<svg
			el={scene}
			class="scene"
			viewBox={'0 0 ' + art.width + ' ' + art.height}
			role="group"
			aria-label="Two cards called .card, and a pot of paint from left.tsrx with a brush in it"
			onClick={aimed}
		>
			<g aria-hidden="true">
				<path class="paper" d={art.wall.wall} />
				<path class="pencil" d={art.wall.guides} />
				<path class="hatch" d={art.wall.table} />
				<path class="shade" d={art.wall.under} />
				<path class="wood" d={art.wall.ledge} />
				<path class="hatch" d={art.wall.grain} />
				<path class="ink" d={art.wall.ink} />
			</g>
			<g class="card left" aria-hidden="true">
				<path class="shade" d={left.shadow} />
				<path class="tab" d={left.tab} />
				<path class="face" d={left.face} />
				<path class="wash" d={left.wash} />
				<path class="wash pool" d={left.pool} />
				<path class="hatch" d={left.tone} />
				<path class="label" d={left.label} />
				<path class="ink on-wash" d={left.doodle} />
				<path class="ink" d={left.ink} />
				<path class="target" d={left.face} />
				<text class="file" x={left.tabText[0]} y={left.tabText[1]}>left.tsrx</text>
				<text class="class" x={left.labelText[0]} y={left.labelText[1]}>{leftClass}</text>
			</g>
			<g class="card right" aria-hidden="true">
				<path class="shade" d={right.shadow} />
				<path class="tab" d={right.tab} />
				<path class="face" d={right.face} />
				<path class="hatch" d={right.tone} />
				<path class="label" d={right.label} />
				<path class="ink" d={right.doodle} />
				<path class="ink" d={right.ink} />
				<path class="wash puddle" d={right.puddle} />
				<path class="ink on-wash puddle" d={right.puddleInk} />
				<g class="beads">
					<path class="wash" d={right.beads.fill} />
					<path class="ink on-wash" d={right.beads.ink} />
				</g>
				<path class="target" d={right.face} />
				<text class="file" x={right.tabText[0]} y={right.tabText[1]}>right.tsrx</text>
				<text class="class" x={right.labelText[0]} y={right.labelText[1]}>{rightClass}</text>
			</g>
			<g class="pot" aria-hidden="true">
				<path class="shade" d={art.pot.shadow} />
				<path class="tin" d={art.pot.body} />
				<path class="hatch" d={art.pot.tone} />
				<path class="label" d={art.pot.label} />
				<path class="wash" d={art.pot.drips} />
				<path class="wash" d={art.pot.paint} />
				<path class="wash pool" d={art.pot.paintWash} />
				<path class="ink" d={art.pot.ink} />
				<text class="file small" x={art.pot.tabText[0]} y={art.pot.tabText[1]}>left.tsrx</text>
				<text class="rule" x={art.pot.ruleText[0]} y={art.pot.ruleText[1]}>{rule}</text>
			</g>
			<g
				class="brush"
				style={place}
				tabindex="0"
				role="button"
				aria-label="The brush. Press it, then use the arrow keys to pick a card and press again to paint"
				onPointerDown={press}
				onPointerMove={move}
				onPointerUp={release}
				onPointerCancel={rest}
				onClick={(event) => event.stopPropagation()}
				onKeyDown={keys}
			>
				<path class="hit" d={art.brush.hit} />
				<path class="handle" d={art.brush.handle} />
				<path class="ferrule" d={art.brush.ferrule} />
				<path class="bristles" d={art.brush.bristles} />
				<path class="wash" d={art.brush.dipped} />
				<path class="hatch" d={art.brush.tone} />
				<path class="ink" d={art.brush.ink} />
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of two identical cards standing on a picture ledge. The left card has the file tab left.tsrx, the right card right.tsrx, and both carry the class card. Below them a pot of yellow
			paint has the file tab left.tsrx and the rule .card on its label, with a brush standing in it. Drag the brush onto a card, or press it and use the arrow keys: the paint takes on the left card
			and runs off the right one, and each card shows the class Markless added for its file.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.paint-pot {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.paper,
			.face,
			.tab,
			.label {
				fill: var(--figure-sheet);
			}

			.face {
				fill: color-mix(in oklch, var(--figure-sheet) 70%, white);
			}

			.wood,
			.tin {
				fill: var(--figure-kraft);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.7;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.wash {
				fill: var(--yellow);
				mix-blend-mode: multiply;
			}

			.pool {
				opacity: 0.45;
			}

			.file,
			.class,
			.rule {
				fill: var(--ink);
				font-family: var(--font-mono);
				text-anchor: middle;
			}

			.file {
				font-size: 6.4px;
				font-weight: 600;
			}

			.file.small {
				font-size: 5px;
			}

			.class {
				font-size: 6.4px;
				font-weight: 700;
			}

			.rule {
				font-size: 5.6px;
				font-weight: 700;
			}

			.card.left .wash,
			.puddle,
			.beads {
				visibility: hidden;
			}

			.paint-pot[data-wet='yes'] .card.left .wash,
			.paint-pot[data-runs='yes'] .puddle {
				visibility: visible;
			}

			.target {
				fill: none;
				stroke: none;
				stroke-width: 1.2;
				stroke-dasharray: 3 2.4;
			}

			.paint-pot[data-over='left'] .card.left .target,
			.paint-pot[data-over='right'] .card.right .target,
			.paint-pot[data-lift='left'] .card.left .target,
			.paint-pot[data-lift='right'] .card.right .target {
				stroke: var(--ink);
			}

			.brush {
				cursor: grab;
				touch-action: none;
				outline: none;
			}

			.paint-pot[data-drag='moving'] .brush {
				cursor: grabbing;
			}

			.hit {
				fill: transparent;
			}

			.brush:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.8;
				stroke-dasharray: 2 2;
			}

			.handle {
				fill: color-mix(in oklch, var(--pink) 75%, var(--cream));
			}

			.ferrule {
				fill: var(--figure-sheet);
			}

			.bristles {
				fill: var(--figure-kraft);
			}

			.paint-pot[data-lift='left'] .scene,
			.paint-pot[data-lift='right'] .scene {
				cursor: pointer;
			}

			html.dark .face {
				fill: var(--raised);
			}

			html.dark .wash {
				fill: color-mix(in oklch, var(--yellow) 80%, var(--cream));
				mix-blend-mode: normal;
			}

			html.dark .pool {
				opacity: 0;
			}

			html.dark .paint-pot[data-wet='yes'] .card.left .on-wash,
			html.dark .beads .on-wash,
			html.dark .puddle.on-wash {
				fill: var(--on-accent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.brush {
					transition: transform 200ms ease-out;
				}

				.paint-pot[data-drag='moving'] .brush {
					transition: none;
				}

				.paint-pot[data-wet='yes'] .card.left .wash {
					animation: paint-pot-sweep 220ms ease-out;
				}

				.paint-pot[data-runs='yes'][data-beat='odd'] .beads {
					animation: paint-pot-run-a 520ms ease-in both;
				}

				.paint-pot[data-runs='yes'][data-beat='even'] .beads {
					animation: paint-pot-run-b 520ms ease-in both;
				}

				.paint-pot[data-runs='yes'] .card.right .class,
				.paint-pot[data-wet='yes'] .card.left .class,
				.paint-pot[data-runs='yes'] .rule,
				.paint-pot[data-wet='yes'] .rule {
					animation: paint-pot-ink 200ms ease-out;
				}
			}

			@keyframes paint-pot-sweep {
				from {
					clip-path: inset(0 100% 0 0);
				}
				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes paint-pot-run-a {
				0% {
					visibility: visible;
					opacity: 1;
					translate: 0 0;
				}
				35% {
					opacity: 1;
					translate: 0 2px;
				}
				100% {
					visibility: visible;
					opacity: 0;
					translate: 0 40px;
				}
			}

			@keyframes paint-pot-run-b {
				0% {
					visibility: visible;
					opacity: 1;
					translate: 0 0;
				}
				35% {
					opacity: 1;
					translate: 0 2px;
				}
				100% {
					visibility: visible;
					opacity: 0;
					translate: 0 40px;
				}
			}

			@keyframes paint-pot-ink {
				from {
					opacity: 0;
				}
				to {
					opacity: 1;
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
