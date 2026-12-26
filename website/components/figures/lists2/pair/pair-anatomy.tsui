// One list of five suspects shown by two real @for blocks, keyed by suspect.id above and by i below. The witness's sticker is each row's own checkbox, so it goes wherever the page takes that row.
import { element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeMove, landing, move, NONE, PICKED_SPOT, RESET, WITNESS, type Mark } from './model.ts';
import { settle } from './motion.ts';
import { art } from './pair.art.ts';

const START = art.suspects;
const COUNT = START.length;

export default function PairAnatomy() @{
	let line = state(START.slice());
	let from = state(NONE);
	let to = state(NONE);
	let dx = state(0);
	let said = state('');
	let held = state('');
	let grabX = state(0);
	let spotWidth = state(0);
	let origin = state(NONE);
	const scene = element<HTMLDivElement>();
	const idRows = element<HTMLLabelElement[]>();
	const spotRows = element<HTMLLabelElement[]>();

	function live(all: HTMLLabelElement[] | undefined): HTMLLabelElement[] {
		return (all ?? []).filter((row) => row.isConnected);
	}
	function rows(): HTMLLabelElement[] {
		return [...live(idRows), ...live(spotRows)];
	}
	function rowAt(target: EventTarget | null): HTMLLabelElement | undefined {
		if (!(target instanceof Node)) return undefined;
		return rows().find((row) => row.contains(target));
	}
	function accused(all: HTMLLabelElement[] | undefined): Mark {
		const row = live(all).find((one) => one.control instanceof HTMLInputElement && one.control.checked);
		return { id: row?.dataset.id ?? '', spot: Number(row?.dataset.spot ?? NONE) };
	}
	function spotOf(id: string): number {
		return line.findIndex((suspect) => suspect.id === id);
	}

	function shift(start: number, end: number, focusIn: HTMLLabelElement[] | undefined) {
		const id = line[start]?.id;
		if (!id || start === end) return letGo();
		settle(
			scene,
			rows,
			() => {
				letGo();
				line = move(line, start, end);
			},
			() => {
				const row = live(focusIn).find((one) => one.dataset.id === id);
				if (row?.control instanceof HTMLElement) row.control.focus();
				said = describeMove(id, end, accused(idRows), accused(spotRows));
			},
		);
	}

	function down(event: PointerEvent) {
		const row = rowAt(event.target);
		if (!row || event.button !== 0) return;
		const id = row.dataset.id ?? '';
		held = id;
		grabX = event.clientX;
		origin = spotOf(id);
		spotWidth = row.getBoundingClientRect().width;
	}
	function drag(event: PointerEvent) {
		if (!held) return;
		const moved = event.clientX - grabX;
		if (from === NONE && Math.abs(moved) < 6) return;
		if (from === NONE) capture(event);
		from = origin;
		to = landing(origin, moved, spotWidth, COUNT);
		dx = moved;
	}
	function letGo() {
		held = '';
		from = NONE;
		to = NONE;
		dx = 0;
	}
	function drop() {
		if (!held) return;
		if (from === NONE) return letGo();
		shift(from, to, undefined);
	}
	function still(event: MouseEvent) {
		event.preventDefault();
	}

	function keys(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
		const row = rowAt(event.target);
		if (!row) return;
		event.preventDefault();
		const start = spotOf(row.dataset.id ?? '');
		const end = start + (event.key === 'ArrowLeft' ? -1 : 1);
		const where = live(idRows).includes(row) ? idRows : spotRows;
		if (end >= 0 && end < COUNT) shift(start, end, where);
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		letGo();
		line = START.slice();
		said = RESET;
	}

	<figure
		class="anatomy pair"
		data-held={from === NONE ? 'no' : 'yes'}
		data-from={from}
		style={'--from:' + from + ';--to:' + to + ';--dx:' + dx + 'px'}
		onKeyDown={reset}
	>
		<div el={scene} class="scene" role="group" aria-label="The same police lineup shown twice">
			<div class="side">
				<p class="label">
					<span>Told apart by who he is</span>
					<code>key suspect.id</code>
				</p>
				<div class="stage">
					<svg class="wall" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
						<path class="paper" d={art.wall.paper} />
						<path class="hatch" d={art.wall.band} />
						<path class="pencil" d={art.wall.guides} />
						<path class="rule" d={art.wall.ruled} />
						<path class="rule thin" d={art.wall.ruledThin} />
						<path class="ink" d={art.wall.ink} />
						<path class="hatch" d={art.wall.floor} />
						<path class="ink" d={art.wall.tape} />
						<text class="spot" x={art.wall.numbers[0]} y={art.wall.numberY}>1</text>
						<text class="spot" x={art.wall.numbers[1]} y={art.wall.numberY}>2</text>
						<text class="spot" x={art.wall.numbers[2]} y={art.wall.numberY}>3</text>
						<text class="spot" x={art.wall.numbers[3]} y={art.wall.numberY}>4</text>
						<text class="spot" x={art.wall.numbers[4]} y={art.wall.numberY}>5</text>
					</svg>
					<form
						class="line"
						aria-label="Told apart by who he is"
						onPointerDown={down}
						onPointerMove={drag}
						onPointerUp={drop}
						onPointerCancel={letGo}
						onClick={still}
						onKeyDown={keys}
					>
						@for (const suspect of line; index i; key suspect.id) {
							<label el={idRows} class="suspect" data-id={suspect.id} data-spot={i} style={'--spot:' + i}>
								<input type="checkbox" checked={suspect.id === WITNESS} aria-label={suspect.who + ', spot ' + (i + 1)} />
								<svg class="person" viewBox={art.box} aria-hidden="true">
									<path class="shade" d={suspect.shadow} />
									<path class="paper" d={suspect.fill} />
									<path class="kraft" d={suspect.kraft} />
									<path class="hatch" d={suspect.tone} />
									<path class="ink" d={suspect.dark} />
									<path class="ink" d={suspect.ink} />
								</svg>
								<svg viewBox={art.box} aria-hidden="true">
									<g class="sticker" style={suspect.chest}>
										<path class="disc" d={art.sticker.disc} />
										<path class="on-disc" d={art.sticker.arrow} />
										<path class="on-disc" d={art.sticker.ink} />
									</g>
								</svg>
							</label>
						}
					</form>
				</div>
			</div>
			<div class="side">
				<p class="label">
					<span>Told apart by where he stands</span>
					<code>key i</code>
				</p>
				<div class="stage">
					<svg class="wall" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
						<path class="paper" d={art.wall.paper} />
						<path class="hatch" d={art.wall.band} />
						<path class="pencil" d={art.wall.guides} />
						<path class="rule" d={art.wall.ruled} />
						<path class="rule thin" d={art.wall.ruledThin} />
						<path class="ink" d={art.wall.ink} />
						<path class="hatch" d={art.wall.floor} />
						<path class="ink" d={art.wall.tape} />
						<text class="spot" x={art.wall.numbers[0]} y={art.wall.numberY}>1</text>
						<text class="spot" x={art.wall.numbers[1]} y={art.wall.numberY}>2</text>
						<text class="spot" x={art.wall.numbers[2]} y={art.wall.numberY}>3</text>
						<text class="spot" x={art.wall.numbers[3]} y={art.wall.numberY}>4</text>
						<text class="spot" x={art.wall.numbers[4]} y={art.wall.numberY}>5</text>
					</svg>
					<form
						class="line by-spot"
						aria-label="Told apart by where he stands"
						onPointerDown={down}
						onPointerMove={drag}
						onPointerUp={drop}
						onPointerCancel={letGo}
						onClick={still}
						onKeyDown={keys}
					>
						@for (const suspect of line; index i; key i) {
							<label el={spotRows} class="suspect" data-id={suspect.id} data-spot={i} style={'--spot:' + i}>
								<input type="checkbox" checked={i === PICKED_SPOT} aria-label={suspect.who + ', spot ' + (i + 1)} />
								<svg class="person" viewBox={art.box} aria-hidden="true">
									<path class="shade" d={suspect.shadow} />
									<path class="paper" d={suspect.fill} />
									<path class="kraft" d={suspect.kraft} />
									<path class="hatch" d={suspect.tone} />
									<path class="ink" d={suspect.dark} />
									<path class="ink" d={suspect.ink} />
								</svg>
								<svg viewBox={art.box} aria-hidden="true">
									<g class="sticker" style={suspect.chest}>
										<path class="disc" d={art.sticker.disc} />
										<path class="on-disc" d={art.sticker.arrow} />
										<path class="on-disc" d={art.sticker.ink} />
									</g>
								</svg>
							</label>
						}
					</form>
				</div>
			</div>
		</div>
		<figcaption class="sr">
			An ink drawing of the same police lineup twice, one above the other: a wall with height lines and the spot numbers 1 to 5 painted along the top, and the same five made-up suspects in the same
			order in front of each. The witness's sticker, a pink disc with an arrow pointing up at his face, is on the short man with the moustache on spot 2 in both lines. The top line tells the men apart
			by who he is, key suspect.id; the bottom line by where he stands, key i. Drag a man, or focus him and use the arrow keys, to move him to another spot: both lines make the same move. In the top
			line the sticker goes with its man. In the bottom line it stays on spot 2, and whoever stands there is accused. Escape puts everyone back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.pair {
				margin: var(--space-m) 0;
				container-type: inline-size;
			}

			.scene {
				display: grid;
				gap: var(--space-s, 0.6rem);
				user-select: none;
				-webkit-user-select: none;
			}

			.side {
				display: grid;
				grid-template-columns: 8.5rem minmax(0, 32rem);
				align-items: center;
				gap: 0.75rem;
			}

			.label {
				margin: 0;
				display: grid;
				gap: 0.25rem;
				color: var(--ink);
				font-size: 0.95rem;
				line-height: 1.3;
			}

			.label code {
				justify-self: start;
				font-size: 0.85rem;
			}

			@container (max-width: 520px) {
				.side {
					grid-template-columns: 1fr;
					gap: 0.2rem;
				}

				.label {
					display: flex;
					flex-wrap: wrap;
					align-items: baseline;
					gap: 0.2rem 0.5rem;
				}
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

			.spot {
				fill: var(--ink);
				font: 700 12px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.line {
				position: absolute;
				inset: 0;
				margin: 0;
			}

			.suspect {
				--after: calc(clamp(0, var(--spot) - var(--from), 1) * clamp(0, var(--to) - var(--spot) + 1, 1));
				--before: calc(clamp(0, var(--from) - var(--spot), 1) * clamp(0, var(--spot) - var(--to) + 1, 1));
				--held: calc(1 - clamp(0, var(--spot) - var(--from), 1) - clamp(0, var(--from) - var(--spot), 1));
				position: absolute;
				top: 11.765%;
				left: calc(var(--spot) * 20%);
				width: 20%;
				height: 88.235%;
				translate: calc((var(--before) - var(--after)) * 100% + var(--held) * var(--dx)) 0;
				cursor: grab;
				touch-action: pan-y;
			}

			/* key i rows never move; while dragging, only the man slides out from under the sticker */
			.by-spot .suspect {
				translate: none;
			}

			.by-spot .suspect .person {
				translate: calc((var(--before) - var(--after)) * 100% + var(--held) * var(--dx)) 0;
			}

			.suspect svg {
				position: absolute;
				inset: 0;
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
				pointer-events: none;
			}

			.suspect input {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				margin: 0;
				opacity: 0;
				cursor: inherit;
			}

			.suspect:has(:focus-visible) {
				outline: 1.5px dashed var(--ink);
				outline-offset: -2px;
				border-radius: 6px;
			}

			.pair[data-held='yes'] .suspect {
				cursor: grabbing;
			}

			.pair[data-from='0'] .suspect[data-spot='0'],
			.pair[data-from='1'] .suspect[data-spot='1'],
			.pair[data-from='2'] .suspect[data-spot='2'],
			.pair[data-from='3'] .suspect[data-spot='3'],
			.pair[data-from='4'] .suspect[data-spot='4'] {
				z-index: 1;
				transition: none;
				scale: 1.04;
			}

			.pair[data-from='0'] .by-spot .suspect[data-spot='0'] .person,
			.pair[data-from='1'] .by-spot .suspect[data-spot='1'] .person,
			.pair[data-from='2'] .by-spot .suspect[data-spot='2'] .person,
			.pair[data-from='3'] .by-spot .suspect[data-spot='3'] .person,
			.pair[data-from='4'] .by-spot .suspect[data-spot='4'] .person {
				transition: none;
			}

			.sticker {
				display: none;
				transform-box: fill-box;
				transform-origin: center;
			}

			.suspect:has(:checked) .sticker {
				display: inline;
			}

			.disc {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.on-disc {
				fill: var(--on-accent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.pair[data-held='yes'] .suspect,
				.pair[data-held='yes'] .by-spot .person {
					transition: translate 180ms ease-out;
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
