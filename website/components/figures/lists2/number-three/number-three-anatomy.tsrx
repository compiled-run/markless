// One lineup over one list, shown by two real @for blocks: the men keyed by suspect.id, and five floor spots keyed by i. Each slip's arrow is a row's own hidden checkbox, so it points wherever the page keeps that row.
import { computed, element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeSwap, landing, NAMED, NONE, NUMBER, RESET, swap } from './model.ts';
import { inkIn, inOrder, settle } from './motion.ts';
import { art } from './number-three.art.ts';

const START = art.suspects;
const COUNT = START.length;

export default function NumberThreeAnatomy() @{
	let line = state(START.slice());
	let namedSpot = state(NUMBER);
	let numbered = state<string>(NAMED);
	let named = state<string>(NAMED);
	let held = state('');
	let said = state('');
	let grabX = state(0);
	let width = state(0);
	let origin = state(NONE);
	let target = state(NONE);
	let dragging = state(false);
	const figure = element<HTMLElement>();
	const scene = element<HTMLDivElement>();
	const men = element<HTMLDivElement[]>();
	const spots = element<HTMLSpanElement[]>();
	const nameArrow = element<SVGPathElement>();

	const numberPath = computed(() => art.arrows.number[NUMBER] ?? '');
	const namePath = computed(() => art.arrows.name[namedSpot] ?? '');
	const alarmed = computed(() => (numbered === named ? '' : numbered));

	function rows(): HTMLElement[] {
		return [...inOrder(men), ...inOrder(spots)];
	}
	function mark(row: Element | undefined): HTMLInputElement | undefined {
		const box = row?.querySelector('.mark');
		return box instanceof HTMLInputElement ? box : undefined;
	}
	// The witness wrote both slips before the reader arrived: each layer's row on spot 3 holds one arrow.
	function arm() {
		const all = [inOrder(men), inOrder(spots)];
		if (all.some((layer) => layer.some((row) => mark(row)?.checked))) return;
		for (const layer of all) {
			const box = mark(layer[NUMBER]);
			if (box) box.checked = true;
		}
	}
	function marked(layer: HTMLElement[]): number {
		return layer.findIndex((row) => mark(row)?.checked);
	}
	function rowOf(target: EventTarget | null): HTMLDivElement | undefined {
		if (!(target instanceof Node)) return undefined;
		return inOrder(men).find((row) => row.contains(target));
	}

	function look() {
		const people = inOrder(men);
		const floor = inOrder(spots);
		const at = marked(people);
		const was = namedSpot;
		namedSpot = at === NONE ? NUMBER : at;
		named = people[at]?.dataset.id ?? NAMED;
		numbered = floor[marked(floor)]?.dataset.id ?? '';
		if (namedSpot !== was) inkIn(nameArrow);
	}
	// The drag offsets stay until the rows have moved, so nobody jumps back before the slide.
	function still(snap: boolean) {
		for (const row of inOrder(men)) {
			row.style.zIndex = '';
			row.style.transition = snap ? 'none' : '';
			row.style.translate = '';
		}
		if (snap) void scene?.offsetWidth;
	}

	function trade(a: number, b: number, byKey: boolean) {
		const first = line[a]?.id ?? '';
		const second = line[b]?.id ?? '';
		arm();
		settle(
			scene,
			rows,
			() => {
				line = swap(line, a, b);
			},
			() => {
				still(false);
				look();
				said = describeSwap(first, second, named, namedSpot, numbered);
				const row = inOrder(men).find((one) => one.dataset.id === first);
				const grip = byKey ? row?.querySelector('button') : figure;
				grip?.focus({ preventScroll: true });
			},
			() => still(true),
		);
	}

	function down(event: PointerEvent) {
		const row = rowOf(event.target);
		if (!row || event.button !== 0) return;
		arm();
		held = row.dataset.id ?? '';
		grabX = event.clientX;
		origin = inOrder(men).indexOf(row);
		width = row.getBoundingClientRect().width;
	}
	function drag(event: PointerEvent) {
		if (!held) return;
		const dx = event.clientX - grabX;
		if (!dragging && Math.abs(dx) < 6) return;
		if (!dragging) capture(event);
		dragging = true;
		target = landing(origin, dx, width, COUNT);
		inOrder(men).forEach((row, k) => {
			const mine = k === origin;
			row.style.zIndex = mine ? '2' : '';
			row.style.transition = mine ? 'none' : '';
			row.style.translate = mine ? dx + 'px 0' : k === target ? (origin - target) * width + 'px 0' : '';
		});
	}
	function letGo() {
		const from = origin;
		const to = target;
		const moved = dragging && from !== NONE && to !== NONE && from !== to;
		held = '';
		dragging = false;
		origin = NONE;
		target = NONE;
		if (moved) trade(from, to, false);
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
		const from = inOrder(men).indexOf(row);
		const to = from + (event.key === 'ArrowLeft' ? -1 : 1);
		if (to >= 0 && to < COUNT) trade(from, to, true);
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		cancel();
		settle(
			scene,
			rows,
			() => {
				line = START.slice();
			},
			() => {
				look();
				said = RESET;
			},
		);
	}

	<figure el={figure} class="anatomy number-three" tabindex="-1" data-alarmed={alarmed} data-held={dragging ? 'yes' : 'no'} onKeyDown={reset}>
		<div el={scene} class="scene">
			<div class="stage">
				<svg class="wall" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
					<path class="hatch" d={art.wall.band} />
					<path class="pencil" d={art.wall.guides} />
					<path class="rule" d={art.wall.ruled} />
					<path class="rule thin" d={art.wall.ruledThin} />
					<path class="ink" d={art.wall.ink} />
					<path class="hatch" d={art.wall.floor} />
					<path class="ink" d={art.wall.tape} />
					<text class="number" x={art.wall.numbers[0]} y={art.wall.numberY}>1</text>
					<text class="number" x={art.wall.numbers[1]} y={art.wall.numberY}>2</text>
					<text class="number" x={art.wall.numbers[2]} y={art.wall.numberY}>3</text>
					<text class="number" x={art.wall.numbers[3]} y={art.wall.numberY}>4</text>
					<text class="number" x={art.wall.numbers[4]} y={art.wall.numberY}>5</text>
					<path class="ink" d={numberPath} />
					<path el={nameArrow} class="ink" d={namePath} />
				</svg>

				<div class="floor" style={art.rows} aria-hidden="true">
					@for (const suspect of line; index i; key i) {
						<span el={spots} class="spot" data-layer="spots" data-id={suspect.id}>
							<input class="mark" type="checkbox" tabindex="-1" hidden />
						</span>
					}
				</div>

				<div
					class="men"
					style={art.rows}
					role="group"
					aria-label="The lineup, spots 1 to 5 from left to right"
					onPointerDown={down}
					onPointerMove={drag}
					onPointerUp={letGo}
					onPointerCancel={cancel}
					onKeyDown={keys}
				>
					@for (const suspect of line; key suspect.id) {
						<div el={men} class="man" data-layer="people" data-id={suspect.id}>
							<input class="mark" type="checkbox" tabindex="-1" hidden />

							<svg class="person" viewBox={art.box} aria-hidden="true">
								<path class="alarm wash" d={suspect.alarm.wash} />
								<path class="shade" d={suspect.shadow} />
								<path class="paper" d={suspect.fill} />
								<path class="kraft" d={suspect.kraft} />
								<path class="hatch" d={suspect.tone} />
								<path class="ink" d={suspect.dark} />
								<path class="ink" d={suspect.ink} />
								<path class="ink calm" d={suspect.calm} />
								<path class="card" d={suspect.held.paper} />
								<path class="paper" d={suspect.held.hands} />
								<path class="ink" d={suspect.held.ink} />
								<text class="name" x={suspect.held.nameX} y={suspect.held.nameY}>{suspect.name}</text>
								<g class="alarm">
									<path class="paper" d={suspect.alarm.mouth} />
									<path class="drop" d={suspect.alarm.drop} />
									<path class="ink" d={suspect.alarm.ink} />
								</g>
							</svg>

							<button class="grip" type="button" aria-label={suspect.label}></button>
						</div>
					}
				</div>
			</div>

			<div class="slips">
				<div class="slip">
					<svg viewBox={art.slip.box} preserveAspectRatio="none" aria-hidden="true">
						<path class="paper" d={art.slip.paper} />
						<path class="ink" d={art.slip.ink} />
					</svg>
					<p>It was number 3.</p>
					<code>key i</code>
				</div>

				<div class="slip">
					<svg viewBox={art.slip.box} preserveAspectRatio="none" aria-hidden="true">
						<path class="paper" d={art.slip.paper} />
						<path class="ink" d={art.slip.ink} />
					</svg>
					<p>It was Mr Moss.</p>
					<code>key suspect.id</code>
				</div>
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of a police lineup. The numbers 1 to 5 are painted on the wall, and five made-up men stand in front of it, each holding a card with his own name. Under the lineup are
			the witness's two slips of paper. The left one says "It was number 3." and its arrow points at spot 3, labelled key i. The right one says "It was Mr Moss." and its arrow points at
			Mr Moss, labelled key suspect.id. At the start Mr Moss stands on spot 3, so both arrows point at him. Drag a man onto another spot, or focus him and press the left or right arrow
			key, and the two men swap places. The name slip's arrow goes with Mr Moss. The number slip's arrow stays on spot 3 and points at whoever stands there now. Escape puts everyone
			back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.number-three {
				margin: var(--space-m) 0;
			}

			.number-three:focus {
				outline: none;
			}

			.scene {
				max-width: 36rem;
				margin: 0 auto;
				user-select: none;
				-webkit-user-select: none;
			}

			.stage {
				position: relative;
			}

			.wall {
				display: block;
				width: 100%;
				height: auto;
			}

			.ink {
				fill: var(--ink);
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.kraft {
				fill: var(--figure-kraft);

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 45%, var(--pink));
					opacity: 0.55;
				}
			}

			.card {
				fill: color-mix(in oklch, var(--paper) 50%, white);

				html.dark & {
					fill: var(--raised);
				}
			}

			.drop {
				fill: color-mix(in srgb, var(--purple) 40%, var(--cream));
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.55;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 75%, var(--cream));
					opacity: 1;
					mix-blend-mode: normal;
				}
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

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				opacity: 0.8;
			}

			.rule.thin {
				stroke-width: 0.3;
				opacity: 0.6;
			}

			.number {
				fill: var(--ink);
				font: 700 12px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.name {
				fill: var(--ink);
				font: 800 5.4px 'Shantell Sans', system-ui, sans-serif;
				letter-spacing: 0.2px;
				text-anchor: middle;
			}

			.floor,
			.men {
				position: absolute;
				left: 0;
				right: 0;
				display: grid;
				grid-template-columns: repeat(5, 1fr);
			}

			.floor {
				visibility: hidden;
			}

			.man {
				position: relative;
				cursor: grab;
				touch-action: pan-y;
			}

			.number-three[data-held='yes'] .man {
				cursor: grabbing;
			}

			.person {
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
				width: 100%;
				height: 100%;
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

			.alarm {
				display: none;
			}

			.number-three[data-alarmed='hat'] .man[data-id='hat'] .alarm,
			.number-three[data-alarmed='stripes'] .man[data-id='stripes'] .alarm,
			.number-three[data-alarmed='moustache'] .man[data-id='moustache'] .alarm,
			.number-three[data-alarmed='curls'] .man[data-id='curls'] .alarm,
			.number-three[data-alarmed='bowler'] .man[data-id='bowler'] .alarm {
				display: inline;
			}

			.number-three[data-held='yes'][data-alarmed] .man[data-id] .alarm {
				display: none;
			}

			.number-three[data-alarmed='hat'] .man[data-id='hat'] .calm,
			.number-three[data-alarmed='stripes'] .man[data-id='stripes'] .calm,
			.number-three[data-alarmed='curls'] .man[data-id='curls'] .calm,
			.number-three[data-alarmed='bowler'] .man[data-id='bowler'] .calm {
				display: none;
			}

			.slips {
				display: grid;
				grid-template-columns: 1fr 1fr;
			}

			.slip {
				position: relative;
				justify-self: center;
				width: 84%;
				display: grid;
				justify-items: center;
				container-type: inline-size;
			}

			.slip svg {
				position: absolute;
				inset: 0 0 auto;
				width: 100%;
				aspect-ratio: 3 / 1;
				height: auto;
			}

			.slip p {
				position: relative;
				margin: 0;
				aspect-ratio: 3 / 1;
				width: 100%;
				display: grid;
				place-items: center;
				color: var(--ink);
				font: 600 clamp(0.8rem, 8cqi, 1.2rem) / 1.2 'Shantell Sans', system-ui, sans-serif;
				text-align: center;
			}

			.slip code {
				margin-top: 0.35rem;
				font-size: 0.85rem;
			}

			@media (prefers-reduced-motion: no-preference) {
				.man {
					transition: translate 160ms ease-out;
				}

				.number-three .alarm {
					animation: number-three-alarm 200ms ease-out;
				}
			}

			@keyframes number-three-alarm {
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
