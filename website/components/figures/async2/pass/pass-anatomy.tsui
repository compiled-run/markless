// A kitchen pass: every order is a run of the real computed value below, and only the plate for the newest ticket reaches your table.
// The plates moving on the shelf are timed by the same COOK table the computed value waits on, so a late plate comes up exactly when its answer lands and is thrown away.
import { computed, state } from '@markless/core';
import { cook, describeBin, describeOrder, describeServe, next, ordered, overtaken, waiting, type Dish, type Order } from './model.ts';
import { art } from './pass.art.ts';

const PLACES = Object.entries(art.spots)
	.map(([name, [x, y]]) => `--${name}-x:${x}px;--${name}-y:${y}px`)
	.concat(`--hook-x:${art.hook.x}px;--hook-y:${art.hook.y}px;--hook-step:${art.hook.step}px`)
	.join(';');

export default function PassAnatomy() @{
	let dish = state<Dish>('bread');
	let ticket = state(1);
	const plate = computed(async () => cook(dish, ticket));
	let orders = state<Order[]>([]);
	let said = state('');

	function order(choice: Dish) {
		ticket++;
		dish = choice;
		const placed = ordered(ticket, choice);
		said = describeOrder(placed, orders);
		orders = [...orders.map(overtaken), placed];
	}
	function moved(event: AnimationEvent, number: number) {
		if (event.target !== event.currentTarget) return;
		const one = orders.find((each) => each.ticket === number);
		if (!one) return;
		const step = next(one, ticket);
		if (!step) {
			orders = orders.filter((each) => each.ticket !== number);
			return;
		}
		orders = orders.map((each) => (each.ticket === number ? step : each));
		if (step.phase === 'bin') said = describeBin(step, orders.find((each) => each.ticket === ticket));
		if (step.phase === 'served') said = describeServe(step);
	}

	<figure
		class="anatomy pass"
		style={PLACES}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			ticket++;
			dish = 'bread';
			said = 'The table is set back to the bread basket.';
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A restaurant kitchen's pass and your table">
			<g aria-hidden="true">
				<path class="paper" d={art.wall.paper} />
				<path class="rule" d={art.wall.tiles} />
				<path class="hatch" d={art.wall.tone} />
				<path class="hatch" d={art.wall.floor} />
				<path class="pencil" d={art.wall.pencil} />
				<path class="ink" d={art.wall.ink} />
				<path class="paper" d={art.lamps[0]?.fill} />
				<path class="paper" d={art.lamps[1]?.fill} />
				<path class="hatch" d={art.lamps[0]?.tone} />
				<path class="hatch" d={art.lamps[1]?.tone} />
				<path class="ink" d={art.lamps[0]?.ink} />
				<path class="ink" d={art.lamps[1]?.ink} />
				<path class="ink faint" d={art.lamps[0]?.glow} />
				<path class="ink faint" d={art.lamps[1]?.glow} />
				<path class="steel" d={art.rail.fill} />
				<path class="hatch" d={art.rail.tone} />
				<path class="ink" d={art.rail.ink} />
				<path class="paper" d={art.shelf.fill} />
				<path class="hatch" d={art.shelf.tone} />
				<path class="ink" d={art.shelf.ink} />
				<path class="ink faint" d={art.shelf.shine} />
				<path class="wash" d={art.table.wash} />
				<path class="paper" d={art.table.fill} />
				<path class="hatch" d={art.table.tone} />
				<path class="ink" d={art.table.ink} />
			</g>
			<g class="orders" aria-hidden="true">
				@for (const one of orders; key one.ticket) {
					<g class="order" data-phase={one.phase} data-dish={one.dish} style={'--slot:' + one.slot + ';--wait:' + one.wait + 'ms'}>
						<g class="ticket">
							<path class="paper" d={art.ticket.fill} />
							<path class="ink" d={art.ticket.ink} />
							<path class="dark" d={art.ticket.clip} />
							<text class="number" x={art.ticket.number[0]} y={art.ticket.number[1]}>{'#' + one.ticket}</text>
							<text class="dish" x={art.ticket.dish[0]} y={art.ticket.dish[1]}>{one.dish}</text>
						</g>
						<g class="plate" onAnimationEnd={(event) => moved(event, one.ticket)}>
							<path class="paper" d={art.dishes.plate.fill} />
							<path class="hatch" d={art.dishes.plate.tone} />
							<path class="ink" d={art.dishes.plate.ink} />
							<g class="steak">
								<path class="meat" d={art.dishes.steak.fill} />
								<path class="hatch" d={art.dishes.steak.tone} />
								<path class="ink" d={art.dishes.steak.ink} />
							</g>
							<g class="soup">
								<path class="paper" d={art.dishes.soup.fill} />
								<path class="broth" d={art.dishes.soup.food} />
								<path class="hatch" d={art.dishes.soup.tone} />
								<path class="ink" d={art.dishes.soup.ink} />
							</g>
							<path class="paper" d={art.dishes.stub.fill} />
							<path class="ink" d={art.dishes.stub.ink} />
							<text class="stub" x={art.dishes.stub.text[0]} y={art.dishes.stub.text[1]}>{'#' + one.ticket}</text>
						</g>
					</g>
				}
			</g>
			<g aria-hidden="true">
				<path class="paper" d={art.bin.fill} />
				<path class="hatch" d={art.bin.tone} />
				<path class="ink" d={art.bin.ink} />
			</g>
			@try {
				<g class="served" data-dish={plate.dish} aria-hidden="true">
					<path class="paper" d={art.dishes.plate.fill} />
					<path class="hatch" d={art.dishes.plate.tone} />
					<path class="ink" d={art.dishes.plate.ink} />
					<g class="bread">
						<path class="meat" d={art.dishes.bread.fill} />
						<path class="hatch" d={art.dishes.bread.tone} />
						<path class="ink" d={art.dishes.bread.ink} />
					</g>
					<g class="steak">
						<path class="meat" d={art.dishes.steak.fill} />
						<path class="hatch" d={art.dishes.steak.tone} />
						<path class="ink" d={art.dishes.steak.ink} />
					</g>
					<g class="soup">
						<path class="paper" d={art.dishes.soup.fill} />
						<path class="broth" d={art.dishes.soup.food} />
						<path class="hatch" d={art.dishes.soup.tone} />
						<path class="ink" d={art.dishes.soup.ink} />
					</g>
					<path class="paper" d={art.dishes.stub.fill} />
					<path class="ink" d={art.dishes.stub.ink} />
					<text class="stub" x={art.dishes.stub.text[0]} y={art.dishes.stub.text[1]}>{'#' + plate.ticket}</text>
				</g>
			} @pending {
				<g class="served" aria-hidden="true" />
			}
		</svg>
		<div class="menu">
			<button type="button" onClick={() => order('steak')}>
				{waiting(orders) ? 'Actually, the steak' : 'Order the steak'}
			</button>
			<button type="button" onClick={() => order('soup')}>
				{waiting(orders) ? 'Actually, the soup' : 'Order the soup'}
			</button>
		</div>
		<figcaption class="sr">
			An ink drawing of a restaurant kitchen seen from the dining room: a rail of paper order tickets, a steel shelf under two heat lamps where plates come up, a bin at the shelf's far end, and your
			table across the room with a bread basket on it. Order the steak, which takes 2.5 seconds, then change your mind to the soup, which takes 1 second. The soup comes up first and goes to your table.
			The steak comes up later and goes in the bin, because it was cooked for the order you changed.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.pass {
				margin: var(--space-m) 0;
				display: grid;
				gap: 0.75rem;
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

			.faint {
				opacity: 0.45;
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.steel {
				fill: var(--raised);
			}

			.dark {
				fill: var(--slab);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.25;
				opacity: 0.35;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.55;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 55%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.meat {
				fill: var(--figure-kraft);

				html.dark & {
					fill: color-mix(in oklch, var(--figure-kraft) 35%, var(--cream));
				}
			}

			.broth {
				fill: color-mix(in srgb, var(--green-soft) 80%, var(--cream));
			}

			html.dark :is(.steak, .bread) .ink,
			html.dark .soup .hatch {
				fill: var(--on-accent);
				stroke: var(--on-accent);
			}

			text {
				fill: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				text-anchor: middle;
			}

			.number {
				font-size: 15px;
			}

			.dish {
				font-size: 10.5px;
			}

			.stub {
				font-size: 8px;
			}

			.bread,
			.steak,
			.soup {
				display: none;
			}

			[data-dish='bread'] .bread,
			[data-dish='steak'] .steak,
			[data-dish='soup'] .soup {
				display: inline;
			}

			.served,
			.plate {
				scale: 1.3;
			}

			.served {
				translate: var(--table-x) var(--table-y);
			}

			.served[aria-busy='true'] {
				opacity: 0.6;
			}

			.ticket {
				translate: calc(var(--hook-x) + var(--slot) * var(--hook-step)) var(--hook-y);
			}

			.order:not([data-phase='cook']) .ticket {
				display: none;
			}

			.plate {
				translate: var(--rise-x) var(--rise-y);
				opacity: 0;
				animation-fill-mode: both;
				animation-timing-function: steps(1, end);
			}

			[data-phase='cook'] .plate {
				animation-name: pass-wait;
				animation-duration: var(--wait);
			}

			[data-phase='up'] .plate {
				animation-name: pass-up;
				animation-duration: 500ms;
			}

			[data-phase='serve'] .plate {
				animation-name: pass-serve;
				animation-duration: 200ms;
			}

			[data-phase='served'] .plate {
				animation-name: pass-hold;
				animation-duration: 250ms;
			}

			[data-phase='bin'] .plate {
				animation-name: pass-bin;
				animation-duration: 380ms;
			}

			@keyframes pass-wait {
				from,
				to {
					opacity: 0;
				}
			}

			@keyframes pass-up {
				0% {
					translate: var(--rise-x) calc(var(--rise-y) + 12px);
					opacity: 0;
				}
				40%,
				100% {
					translate: var(--rise-x) var(--rise-y);
					opacity: 1;
				}
			}

			@keyframes pass-serve {
				0% {
					translate: var(--rise-x) var(--rise-y);
					opacity: 1;
				}
				60% {
					translate: var(--right-x) var(--right-y);
					opacity: 1;
				}
				100% {
					translate: var(--table-x) var(--table-y);
					opacity: 1;
				}
			}

			@keyframes pass-hold {
				from,
				to {
					translate: var(--table-x) var(--table-y);
					opacity: 1;
				}
			}

			@keyframes pass-bin {
				0% {
					translate: var(--rise-x) var(--rise-y);
					rotate: 0deg;
					opacity: 1;
				}
				55% {
					translate: var(--left-x) var(--left-y);
					rotate: 0deg;
					opacity: 1;
				}
				80% {
					translate: var(--bin-x) var(--bin-y);
					rotate: -70deg;
					opacity: 1;
				}
				100% {
					translate: var(--bin-x) calc(var(--bin-y) + 4px);
					rotate: -80deg;
					opacity: 0;
				}
			}

			@keyframes pass-pin {
				from {
					translate: calc(var(--hook-x) + var(--slot) * var(--hook-step)) calc(var(--hook-y) - 10px);
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.plate {
					animation-timing-function: ease-out;
				}

				[data-phase='serve'] .plate {
					animation-timing-function: ease-in-out;
				}

				[data-phase='bin'] .plate {
					animation-timing-function: ease-in;
				}

				[data-phase='cook'] .ticket {
					animation: pass-pin 180ms ease-out;
				}
			}

			.menu {
				display: flex;
				flex-wrap: wrap;
				justify-content: center;
				gap: 0.6rem;
			}

			.menu button {
				min-height: 2.75rem;
				padding: 0.4rem 1rem;
				border: 2px solid var(--ink);
				border-radius: 999px;
				background: none;
				color: var(--ink);
				font: inherit;
				cursor: pointer;
				user-select: none;
				touch-action: manipulation;
			}

			.menu button:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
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
