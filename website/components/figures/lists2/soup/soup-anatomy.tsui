// One café table over one list, shown twice by two real @for blocks: keyed by i (the seat) and by diner.id (the person). Each dish is its row's own hidden checkbox, set once when the waiter serves, so it stays wherever the page keeps that row.
import { element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { DISHES, describeSwap, landing, RESET, swap, wrong, type Plate } from './model.ts';
import { inOrder, settle } from './motion.ts';
import { art } from './soup.art.ts';

const START = art.diners;
const COUNT = START.length;
const NONE = -1;

export default function SoupAnatomy() @{
	let table = state(START.slice());
	let seatWrong = state('');
	let personWrong = state('');
	let said = state('');
	let held = state('');
	let grabX = state(0);
	let width = state(0);
	let origin = state(NONE);
	let target = state(NONE);
	let dragging = state(false);
	const figure = element<HTMLElement>();
	const scene = element<HTMLDivElement>();
	const bySeat = element<HTMLDivElement[]>();
	const byPerson = element<HTMLDivElement[]>();

	function rows(): HTMLElement[] {
		return [...inOrder(bySeat), ...inOrder(byPerson)];
	}
	function layerOf(row: HTMLElement): HTMLDivElement[] {
		return row.dataset.layer === 'seat' ? inOrder(bySeat) : inOrder(byPerson);
	}
	function dishOf(row: Element): string {
		const box = [...row.querySelectorAll('.dish')].find((one) => one instanceof HTMLInputElement && one.checked);
		return box instanceof HTMLElement ? (box.dataset.dish ?? '') : '';
	}
	// The waiter served before the reader arrived: each row at each table holds the dish for its seat.
	function serve() {
		for (const layer of [inOrder(bySeat), inOrder(byPerson)]) {
			if (layer.some((row) => dishOf(row))) continue;
			layer.forEach((row, k) => {
				const box = row.querySelector(`.dish[data-dish='${DISHES[k] ?? ''}']`);
				if (box instanceof HTMLInputElement) box.checked = true;
			});
		}
	}
	function plates(layer: HTMLDivElement[]): Plate[] {
		return layer.map((row) => ({ id: row.dataset.id ?? '', dish: dishOf(row) }));
	}
	function rowOf(target: EventTarget | null): HTMLDivElement | undefined {
		if (!(target instanceof Node)) return undefined;
		return [...inOrder(bySeat), ...inOrder(byPerson)].find((row) => row.contains(target));
	}
	// Snapping back with no transition lets the slide in motion.ts start from where the reader let go.
	function still(snap: boolean) {
		for (const row of rows()) {
			const person = row.querySelector<HTMLElement>('.person');
			row.style.zIndex = '';
			for (const one of person ? [row, person] : [row]) {
				one.style.transition = snap ? 'none' : '';
				one.style.translate = '';
			}
		}
	}

	function trade(a: number, b: number, focusIn: string) {
		const first = table[a]?.id ?? '';
		const second = table[b]?.id ?? '';
		serve();
		settle(
			scene,
			rows,
			() => {
				still(true);
				table = swap(table, a, b);
			},
			() => {
				still(false);
				const seat = plates(inOrder(bySeat));
				const person = plates(inOrder(byPerson));
				seatWrong = wrong(seat);
				personWrong = wrong(person);
				said = describeSwap(first, second, person, seat);
				const again = (focusIn === 'seat' ? inOrder(bySeat) : inOrder(byPerson)).find((one) => one.dataset.id === first);
				const grip = focusIn ? again?.querySelector('button') : figure;
				grip?.focus({ preventScroll: true });
			},
		);
	}

	function down(event: PointerEvent) {
		const row = rowOf(event.target);
		if (!row || event.button !== 0) return;
		serve();
		held = row.dataset.layer ?? '';
		grabX = event.clientX;
		origin = layerOf(row).indexOf(row);
		width = row.getBoundingClientRect().width;
	}
	function drag(event: PointerEvent) {
		if (!held) return;
		const dx = event.clientX - grabX;
		if (!dragging && Math.abs(dx) < 6) return;
		if (!dragging) capture(event);
		dragging = true;
		target = landing(origin, dx, width, COUNT);
		for (const layer of [inOrder(bySeat), inOrder(byPerson)]) {
			layer.forEach((row, k) => {
				const mine = k === origin;
				const shift = mine ? dx : k === target ? (origin - target) * width : 0;
				const moving = layer[0]?.dataset.layer === 'seat' ? row.querySelector<HTMLElement>('.person') : row;
				row.style.zIndex = mine ? '2' : '';
				if (!moving) return;
				moving.style.transition = mine ? 'none' : '';
				moving.style.translate = shift ? shift + 'px 0' : '';
			});
		}
	}
	function letGo() {
		const from = origin;
		const to = target;
		const moved = dragging && from !== NONE && to !== NONE && from !== to;
		held = '';
		dragging = false;
		origin = NONE;
		target = NONE;
		if (moved) trade(from, to, '');
		else still(false);
	}
	function cancel() {
		held = '';
		dragging = false;
		origin = NONE;
		target = NONE;
		still(false);
	}

	function keys(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const row = rowOf(event.target);
		if (!row) return;
		event.preventDefault();
		const from = layerOf(row).indexOf(row);
		const to = from + (event.key === 'ArrowLeft' ? -1 : 1);
		if (to >= 0 && to < COUNT) trade(from, to, row.dataset.layer ?? '');
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		cancel();
		settle(
			scene,
			rows,
			() => {
				table = START.slice();
			},
			() => {
				seatWrong = wrong(plates(inOrder(bySeat)));
				personWrong = wrong(plates(inOrder(byPerson)));
				said = RESET;
			},
		);
	}

	<figure el={figure} class="anatomy soup" tabindex="-1" data-held={dragging ? 'yes' : 'no'} onKeyDown={reset}>
		<div el={scene} class="scene">
			<div class="pad">
				<svg viewBox={art.pad.box} preserveAspectRatio="none" aria-hidden="true">
					<path class="paper" d={art.pad.paper} />
					<path class="ink" d={art.pad.ink} />
				</svg>

				<div class="columns">
					<p>
						<b>by seat</b>
						<span>seat 1 soup</span>
						<span>seat 2 salad</span>
						<span>seat 3 burger</span>
						<span>seat 4 sundae</span>
					</p>

					<p>
						<b>by name</b>
						<span>Gus soup</span>
						<span>Ana salad</span>
						<span>Ben burger</span>
						<span>Dot sundae</span>
					</p>
				</div>
			</div>

			<p class="label">
				<span>Waiter remembers the seat</span>
				<code>key i</code>
			</p>

			<div class="table">
				<svg class="furniture" viewBox={art.view} aria-hidden="true">
					<path class="shade" d={art.table.chairs} />
					<path class="hatch" d={art.table.chairTone} />
					<path class="ink" d={art.table.chairInk} />
					<path class="wood" d={art.table.top} />
					<path class="wood" d={art.table.face} />
					<path class="hatch" d={art.table.tone} />
					<path class="ink" d={art.table.ink} />
					<text class="seat" x={art.table.seats[0]} y={art.table.seatY}>1</text>
					<text class="seat" x={art.table.seats[1]} y={art.table.seatY}>2</text>
					<text class="seat" x={art.table.seats[2]} y={art.table.seatY}>3</text>
					<text class="seat" x={art.table.seats[3]} y={art.table.seatY}>4</text>
				</svg>

				<div
					class="diners"
					data-wrong={seatWrong}
					role="group"
					aria-label="Waiter remembers the seat: seats 1 to 4 from left to right"
					onPointerDown={down}
					onPointerMove={drag}
					onPointerUp={letGo}
					onPointerCancel={cancel}
					onKeyDown={keys}
				>
					@for (const diner of table; index i; key i) {
						<div el={bySeat} class="row" data-layer="seat" data-id={diner.id}>
							<input class="dish" data-dish="soup" type="checkbox" tabindex="-1" hidden />
							<input class="dish" data-dish="salad" type="checkbox" tabindex="-1" hidden />
							<input class="dish" data-dish="burger" type="checkbox" tabindex="-1" hidden />
							<input class="dish" data-dish="sundae" type="checkbox" tabindex="-1" hidden />

							<svg class="person" viewBox={art.box} aria-hidden="true">
								<path class="huh wash" d={diner.huh.wash} />
								<path class="paper" d={diner.fill} />
								<path class="hatch" d={diner.tone} />
								<path class="ink" d={diner.dark} />
								<path class="ink" d={diner.ink} />
								<path class="ink calm" d={diner.calm} />
								<path class="ink huh" d={diner.huh.ink} />
							</svg>

							<svg class="plate" viewBox={art.box} aria-hidden="true">
								<g class="soup-dish">
									<path class="paper" d={art.dishes.soup.paper} />
									<path class="food" d={art.dishes.soup.food} />
									<path class="hatch" d={art.dishes.soup.tone} />
									<path class="ink" d={art.dishes.soup.ink} />
								</g>
								<g class="salad">
									<path class="paper" d={art.dishes.salad.paper} />
									<path class="leaf" d={art.dishes.salad.food} />
									<path class="hatch" d={art.dishes.salad.tone} />
									<path class="ink" d={art.dishes.salad.ink} />
								</g>
								<g class="burger">
									<path class="paper" d={art.dishes.burger.paper} />
									<path class="food" d={art.dishes.burger.food} />
									<path class="hatch" d={art.dishes.burger.tone} />
									<path class="ink" d={art.dishes.burger.ink} />
								</g>
								<g class="sundae">
									<path class="paper" d={art.dishes.sundae.paper} />
									<path class="scoop" d={art.dishes.sundae.food} />
									<path class="hatch" d={art.dishes.sundae.tone} />
									<path class="ink" d={art.dishes.sundae.ink} />
								</g>
							</svg>

							<button class="grip" type="button" aria-label={diner.label}></button>
						</div>
					}
				</div>
			</div>

			<p class="label">
				<span>Waiter remembers the person</span>
				<code>key diner.id</code>
			</p>

			<div class="table">
				<svg class="furniture" viewBox={art.view} aria-hidden="true">
					<path class="shade" d={art.table.chairs} />
					<path class="hatch" d={art.table.chairTone} />
					<path class="ink" d={art.table.chairInk} />
					<path class="wood" d={art.table.top} />
					<path class="wood" d={art.table.face} />
					<path class="hatch" d={art.table.tone} />
					<path class="ink" d={art.table.ink} />
					<text class="seat" x={art.table.seats[0]} y={art.table.seatY}>1</text>
					<text class="seat" x={art.table.seats[1]} y={art.table.seatY}>2</text>
					<text class="seat" x={art.table.seats[2]} y={art.table.seatY}>3</text>
					<text class="seat" x={art.table.seats[3]} y={art.table.seatY}>4</text>
				</svg>

				<div
					class="diners"
					data-wrong={personWrong}
					role="group"
					aria-label="Waiter remembers the person: seats 1 to 4 from left to right"
					onPointerDown={down}
					onPointerMove={drag}
					onPointerUp={letGo}
					onPointerCancel={cancel}
					onKeyDown={keys}
				>
					@for (const diner of table; key diner.id) {
						<div el={byPerson} class="row" data-layer="person" data-id={diner.id}>
							<input class="dish" data-dish="soup" type="checkbox" tabindex="-1" hidden />
							<input class="dish" data-dish="salad" type="checkbox" tabindex="-1" hidden />
							<input class="dish" data-dish="burger" type="checkbox" tabindex="-1" hidden />
							<input class="dish" data-dish="sundae" type="checkbox" tabindex="-1" hidden />

							<svg class="person" viewBox={art.box} aria-hidden="true">
								<path class="huh wash" d={diner.huh.wash} />
								<path class="paper" d={diner.fill} />
								<path class="hatch" d={diner.tone} />
								<path class="ink" d={diner.dark} />
								<path class="ink" d={diner.ink} />
								<path class="ink calm" d={diner.calm} />
								<path class="ink huh" d={diner.huh.ink} />
							</svg>

							<svg class="plate" viewBox={art.box} aria-hidden="true">
								<g class="soup-dish">
									<path class="paper" d={art.dishes.soup.paper} />
									<path class="food" d={art.dishes.soup.food} />
									<path class="hatch" d={art.dishes.soup.tone} />
									<path class="ink" d={art.dishes.soup.ink} />
								</g>
								<g class="salad">
									<path class="paper" d={art.dishes.salad.paper} />
									<path class="leaf" d={art.dishes.salad.food} />
									<path class="hatch" d={art.dishes.salad.tone} />
									<path class="ink" d={art.dishes.salad.ink} />
								</g>
								<g class="burger">
									<path class="paper" d={art.dishes.burger.paper} />
									<path class="food" d={art.dishes.burger.food} />
									<path class="hatch" d={art.dishes.burger.tone} />
									<path class="ink" d={art.dishes.burger.ink} />
								</g>
								<g class="sundae">
									<path class="paper" d={art.dishes.sundae.paper} />
									<path class="scoop" d={art.dishes.sundae.food} />
									<path class="hatch" d={art.dishes.sundae.tone} />
									<path class="ink" d={art.dishes.sundae.ink} />
								</g>
							</svg>

							<button class="grip" type="button" aria-label={diner.label}></button>
						</div>
					}
				</div>
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of a café table for four, drawn twice, one above the other. Seats 1 to 4 are numbered under the table. Gus, an old man with glasses, has soup on seat 1; Ana has a salad
			on seat 2; Ben has a burger on seat 3; Dot, a little girl, has a huge ice-cream sundae on seat 4. Above the tables, the waiter's notepad has the same order written two ways: by seat
			and by name. The top table is labelled Waiter remembers the seat, key i; the bottom table Waiter remembers the person, key diner.id. Drag a diner onto another seat, or focus a diner
			and press the left or right arrow key, and the two swap seats at both tables. At the bottom table each dish goes with its diner. At the top table the dishes stay on the seats, so the
			two diners now have each other's food. Escape puts everyone back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.soup {
				margin: var(--space-m) 0;
			}

			.soup:focus {
				outline: none;
			}

			.scene {
				max-width: 30rem;
				margin: 0 auto;
				user-select: none;
				-webkit-user-select: none;
			}

			.pad {
				position: relative;
				width: min(100%, 19rem);
				margin: 0 auto var(--space-s, 0.6rem);
				aspect-ratio: 2.4 / 1;
				container-type: inline-size;
			}

			.pad svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
			}

			.columns {
				position: relative;
				margin: 0;
				display: grid;
				grid-template-columns: 1fr 1fr;
				height: 100%;
				padding: 7.5cqi 4cqi 0;
				box-sizing: border-box;
			}

			.columns p {
				margin: 0;
				display: grid;
				align-content: start;
				justify-items: start;
				padding-left: 3cqi;
				color: var(--ink);
				font: 500 clamp(0.75rem, 4.6cqi, 0.95rem) / 1.4 'Shantell Sans', system-ui, sans-serif;
			}

			.columns b {
				font-weight: 800;
			}

			.label {
				margin: var(--space-s, 0.6rem) 0 0.2rem;
				display: flex;
				flex-wrap: wrap;
				align-items: baseline;
				gap: 0.2rem 0.5rem;
				color: var(--ink);
				font-size: 0.95rem;
			}

			.label code {
				font-size: 0.85rem;
			}

			.table {
				position: relative;
			}

			.furniture {
				display: block;
				width: 100%;
				height: auto;
			}

			.diners {
				position: absolute;
				inset: 0;
				display: grid;
				grid-template-columns: repeat(4, 1fr);
			}

			.row {
				position: relative;
				cursor: grab;
				touch-action: pan-y;
			}

			.soup[data-held='yes'] .row {
				cursor: grabbing;
			}

			.row svg {
				position: absolute;
				inset: 0;
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
				pointer-events: none;
			}

			.grip {
				position: absolute;
				inset: 0;
				margin: 0;
				padding: 0;
				border: 0;
				background: none;
				cursor: inherit;
				touch-action: pan-y;
			}

			.grip:focus-visible {
				outline: 1.5px dashed var(--ink);
				outline-offset: -2px;
				border-radius: 6px;
			}

			.ink {
				fill: var(--ink);
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.wood {
				fill: var(--figure-kraft);
			}

			.food {
				fill: var(--figure-kraft);
			}

			.leaf {
				fill: var(--green-soft);
			}

			.scoop {
				fill: var(--figure-kraft);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				fill: var(--figure-shade);
			}

			.seat {
				fill: var(--ink);
				font: 700 11px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.6;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 75%, var(--cream));
					opacity: 1;
					mix-blend-mode: normal;
				}
			}

			.soup g,
			.huh {
				display: none;
			}

			.diners:not(:has(.dish:checked)) > .row:nth-child(1) .soup-dish,
			.diners:not(:has(.dish:checked)) > .row:nth-child(2) .salad,
			.diners:not(:has(.dish:checked)) > .row:nth-child(3) .burger,
			.diners:not(:has(.dish:checked)) > .row:nth-child(4) .sundae,
			.row:has([data-dish='soup']:checked) .soup-dish,
			.row:has([data-dish='salad']:checked) .salad,
			.row:has([data-dish='burger']:checked) .burger,
			.row:has([data-dish='sundae']:checked) .sundae {
				display: inline;
			}

			.diners[data-wrong~='gus'] .row[data-id='gus'] .huh,
			.diners[data-wrong~='ana'] .row[data-id='ana'] .huh,
			.diners[data-wrong~='ben'] .row[data-id='ben'] .huh,
			.diners[data-wrong~='dot'] .row[data-id='dot'] .huh {
				display: inline;
			}

			.diners[data-wrong~='ana'] .row[data-id='ana'] .calm,
			.diners[data-wrong~='dot'] .row[data-id='dot'] .calm {
				display: none;
			}

			.soup[data-held='yes'] .diners[data-wrong] .row[data-id] .huh {
				display: none;
			}

			@media (prefers-reduced-motion: no-preference) {
				.diners .row,
				.diners .person {
					transition: translate 160ms ease-out;
				}

				.huh {
					animation: soup-huh 200ms ease-out;
				}
			}

			@keyframes soup-huh {
				from {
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
