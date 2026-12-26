// Packed lunch: the lunch in the lunchbox was cooked at home before school, from the recipe card on the fridge. Hold your plate out at the canteen counter and the same card comes to the counter, where your seconds cook while you wait.
import { state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeCooking, describeServed, heldOut, reach, RESET, type Step } from './model.ts';
import { art } from './lunchbox.art.ts';

export default function LunchboxAnatomy() @{
	let step = state<Step>('packed');

	let helping = state(1);

	let held = state(false);

	let dx = state(0);

	let dy = state(0);

	let fromX = state(0);

	let fromY = state(0);

	let scale = state(1);

	let said = state('');

	function holdOut() {
		if (step === 'cooking') return;
		helping++;
		step = 'cooking';
		said = describeCooking(helping);
	}

	function cooked() {
		if (step !== 'cooking') return;
		step = 'served';
		said = describeServed(helping);
	}

	function grab(event: PointerEvent) {
		if (event.button !== 0 || step === 'cooking') return;
		capture(event);
		const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
		scale = box && box.width > 0 ? art.width / box.width : 1;
		fromX = event.clientX;
		fromY = event.clientY;
		held = true;
	}

	function drag(event: PointerEvent) {
		if (!held) return;
		const to = reach((event.clientX - fromX) * scale, (event.clientY - fromY) * scale);
		dx = to.x;
		dy = to.y;
	}

	function letGo() {
		if (!held) return;
		const out = heldOut(dx, dy);
		held = false;
		dx = 0;
		dy = 0;
		if (out) holdOut();
	}

	function cancel() {
		held = false;
		dx = 0;
		dy = 0;
	}

	function press(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowUp') return;
		event.preventDefault();
		holdOut();
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		step = 'packed';
		helping = 1;
		said = RESET;
	}

	<figure class="anatomy lunch" data-step={step} data-held={held ? 'yes' : 'no'} onKeyDown={reset}>
		<svg viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A kitchen at home and a school canteen">
			<g aria-hidden="true">
				<path class="hatch" d={art.ground.hatch} />
				<path class="ink" d={art.ground.ink} />
				<path class="sheet" d={art.kitchen.wall} />
				<path class="ink" d={art.kitchen.wallInk} />
				<path class="sheet" d={art.kitchen.window} />
				<path class="ink" d={art.kitchen.windowInk} />
				<path class="shade" d={art.kitchen.shadow} />
				<path class="raised" d={art.kitchen.fridge} />
				<path class="hatch" d={art.kitchen.fridgeTone} />
				<path class="ink" d={art.kitchen.fridgeInk} />
				<path class="sheet" d={art.canteen.wall} />
				<path class="rule" d={art.canteen.tiles} />
				<path class="ink" d={art.canteen.wallInk} />
				<path class="ink" d={art.canteen.rail} />
				<path class="pencil" d={art.route} />
				<path class="raised" d={art.canteen.fryer} />
				<path class="hatch" d={art.canteen.fryerTone} />
				<path class="kraft" d={art.canteen.oil} />
				<path class="ink" d={art.canteen.oilInk} />
				<path class="ink" d={art.canteen.fryerInk} />
				<g class="cooking">
					<path class="ink bubbles" d={art.canteen.bubbles} />
					<path class="ink steam" d={art.canteen.steam} />
				</g>
				<path class="raised" d={art.canteen.counter} />
				<path class="hatch" d={art.canteen.counterTone} />
				<path class="ink" d={art.canteen.counterInk} />
				<path class="raised" d={art.canteen.table.fill} />
				<path class="hatch" d={art.canteen.table.tone} />
				<path class="ink" d={art.canteen.table.ink} />
				<path class="raised" d={art.lunchbox.lid} />
				<path class="hatch" d={art.lunchbox.lidTone} />
				<path class="ink" d={art.lunchbox.lidInk} />
				<g class="packed">
					<path class="golden" d={art.lunchbox.packed} />
					<path class="hatch on-golden" d={art.lunchbox.packedTone} />
					<path class="ink on-golden" d={art.lunchbox.packedInk} />
				</g>
				<g class="eaten">
					<path class="ink" d={art.lunchbox.crumbs} />
					<path class="sheet" d={art.lunchbox.core} />
					<path class="ink" d={art.lunchbox.coreInk} />
				</g>
				<path class="raised" d={art.lunchbox.base} />
				<path class="hatch" d={art.lunchbox.baseTone} />
				<path class="ink" d={art.lunchbox.baseInk} />
				<path class="sheet" d={art.canteen.clip} />
				<path class="ink" d={art.canteen.clipInk} />
			</g>

			<g class="where" style={step === 'packed' ? art.card.fridge : art.card.rail} aria-hidden="true">
				<g class="card">
					<path class="sheet" d={art.card.card} />
					<path class="pencil" d={art.card.ruled} />
					<path class="golden" d={art.card.fill} />
					<path class="ink" d={art.card.ink} />
					<text class="title" x={art.card.title[0]} y={art.card.title[1]}>lunch</text>
				</g>
			</g>

			<g aria-hidden="true">
				<path class="sheet" d={art.kitchen.magnet} />
				<path class="ink" d={art.kitchen.magnetInk} />
			</g>

			<g class="spot" style={step === 'cooking' ? art.plate.counter : art.plate.table}>
				<g
					class="plate"
					style={'translate: ' + dx + 'px ' + dy + 'px'}
					tabindex="0"
					role="button"
					aria-label="Your plate. Lift it up to the counter for seconds, or press Enter"
					onPointerDown={grab}
					onPointerMove={drag}
					onPointerUp={letGo}
					onPointerCancel={cancel}
					onKeyDown={press}
				>
					<path class="hit" d={art.plate.hit} />
					<path class="pink" d={art.plate.rim} />
					<path class="hatch on-pink" d={art.plate.tone} />
					<path class="ink on-pink" d={art.plate.ink} />
					<g class="helping">
						<path class="wash" d={art.plate.helpingWash} />
						<path class="golden" d={art.plate.helping} />
						<path class="hatch on-golden" d={art.plate.helpingTone} />
						<path class="ink on-golden" d={art.plate.helpingInk} />
					</g>
				</g>
			</g>
		</svg>
		<span class="clock" onAnimationEnd={cooked} />
		<figcaption class="sr">
			An ink drawing of two places. On the left, a kitchen at home at sunrise, with the recipe card, labelled lunch, held on the fridge by a magnet. On the right, a school canteen with a counter, a fryer and an empty clip on the
			ticket rail; on the table in front, the open lunchbox from home with the lunch already in it, and your empty plate. Lift the plate up to the counter, or focus it and press Enter: the recipe card goes to the canteen's rail, the
			fryer bubbles for a moment, and the plate comes back with seconds. You can go back for more. Escape goes back to lunchtime.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.lunch {
				margin: var(--space-m) 0;
				position: relative;
			}

			.lunch svg {
				display: block;
				width: 100%;
				height: auto;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.raised {
				fill: var(--raised);
			}

			.kraft {
				fill: var(--figure-kraft);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.2;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.2;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.25;
				stroke-dasharray: 1 1.2;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.2;
				opacity: 0.3;
			}

			.pink {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.golden {
				fill: color-mix(in srgb, var(--marker) 55%, var(--cream));
			}

			html.dark :is(.on-pink, .on-golden) {
				fill: var(--on-accent);
			}

			html.dark .hatch:is(.on-pink, .on-golden) {
				fill: none;
				stroke: var(--on-accent);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.75;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.title {
				fill: var(--ink);
				font: 700 7px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.hit {
				fill: transparent;
			}

			.plate {
				cursor: grab;
				outline: none;
				touch-action: none;
			}

			.lunch[data-held='yes'] .plate {
				cursor: grabbing;
			}

			.lunch[data-step='cooking'] .plate {
				cursor: default;
			}

			.plate:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.6;
				stroke-dasharray: 1.5 1.5;
			}

			.lunch:not([data-step='packed']) .packed,
			.lunch[data-step='packed'] .eaten,
			.lunch:not([data-step='served']) .helping,
			.lunch:not([data-step='cooking']) .cooking {
				display: none;
			}

			.clock {
				position: absolute;
				width: 0;
				height: 0;
				opacity: 0;
				pointer-events: none;
			}

			.lunch[data-step='cooking'] .clock {
				animation: lunch-wait 1500ms linear both;
			}

			@keyframes lunch-wait {
				to {
					opacity: 0.01;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.where,
				.lunch[data-held='no'] .spot {
					transition: transform 280ms cubic-bezier(0.3, 1.2, 0.5, 1);
				}

				.lunch[data-held='no'] .plate {
					transition: translate 180ms ease-out;
				}

				.bubbles {
					animation: lunch-bubble 500ms ease-in-out infinite alternate;
				}

				.steam {
					animation: lunch-steam 900ms ease-in-out infinite alternate;
				}

				.lunch[data-step='served'] .helping {
					transform-box: fill-box;
					transform-origin: 50% 100%;
					animation: lunch-land 240ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
				}
			}

			@keyframes lunch-bubble {
				to {
					translate: 0 -1px;
					opacity: 0.5;
				}
			}

			@keyframes lunch-steam {
				to {
					translate: 1px -2px;
					opacity: 0.4;
				}
			}

			@keyframes lunch-land {
				from {
					translate: 0 -6px;
					opacity: 0;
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
