// A police lineup: five suspects in front of a wall whose spot numbers never move. Drag a man (or arrow keys) to another spot, press one to pin the witness's sticker on him.
// The same line is drawn by two real @for blocks, one keyed by suspect.id and one by i; the choice under the scene shows one. The sticker is the row's own checkbox, so it goes wherever the page takes that row.
import { element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeKey, describeMark, describeMove, landing, move, NONE, type Key, type Mark } from './model.ts';
import { pin, settle } from './motion.ts';
import KeyChoice from './key-choice.tsrx';
import { art } from './lineup.art.ts';

const START = art.suspects;
const COUNT = START.length;

export default function LineupAnatomy() @{
	let line = state(START.slice());
	let key = state<Key>('id');
	let from = state(NONE);
	let to = state(NONE);
	let dx = state(0);
	let said = state('');
	let held = state('');
	let grabX = state(0);
	let spotWidth = state(0);
	let origin = state(NONE);
	const byId = element<HTMLFormElement>();
	const bySpot = element<HTMLFormElement>();
	const idRows = element<HTMLLabelElement[]>();
	const spotRows = element<HTMLLabelElement[]>();

	function rows(): HTMLLabelElement[] {
		const all = key === 'id' ? idRows : spotRows;
		return (all ?? []).filter((row) => row.isConnected);
	}
	function rowAt(target: EventTarget | null): HTMLLabelElement | undefined {
		if (!(target instanceof Node)) return undefined;
		return rows().find((row) => row.contains(target));
	}
	function accused(): Mark[] {
		return rows()
			.filter((row) => row.control instanceof HTMLInputElement && row.control.checked)
			.map((row) => ({ id: row.dataset.id ?? '', spot: Number(row.dataset.spot) }))
			.sort((a, b) => a.spot - b.spot);
	}
	function spotOf(id: string): number {
		return line.findIndex((suspect) => suspect.id === id);
	}

	function shift(start: number, end: number, focus: boolean) {
		const id = line[start]?.id;
		if (!id || start === end) return letGo();
		const before = accused().map((mark) => mark.id);
		settle(
			key === 'id' ? byId : bySpot,
			rows,
			() => {
				letGo();
				line = move(line, start, end);
			},
			() => {
				const row = rows().find((one) => one.dataset.id === id);
				if (focus && row?.control instanceof HTMLElement) row.control.focus();
				said = describeMove(id, end, before, accused());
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
		shift(from, to, false);
	}

	function keys(event: KeyboardEvent) {
		if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Enter') return;
		const row = rowAt(event.target);
		if (!row) return;
		event.preventDefault();
		if (event.key === 'Enter') {
			row.control?.click();
			return;
		}
		const start = spotOf(row.dataset.id ?? '');
		const end = start + (event.key === 'ArrowLeft' ? -1 : 1);
		if (end >= 0 && end < COUNT) shift(start, end, true);
	}
	function marked(event: Event) {
		const box = event.target;
		const row = rowAt(box);
		if (!row || !(box instanceof HTMLInputElement)) return;
		if (box.checked) pin(row.querySelector('.sticker'));
		said = describeMark(row.dataset.id ?? '', box.checked);
	}
	function choose(next: Key): boolean {
		const named = byId;
		const placed = bySpot;
		key = next;
		named?.reset();
		placed?.reset();
		said = describeKey(key);
		return true;
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		line = START.slice();
		byId?.reset();
		bySpot?.reset();
		said = 'The lineup is back as it started, and nobody is accused.';
	}

	<figure
		class="anatomy lineup"
		data-key={key}
		data-held={from === NONE ? 'no' : 'yes'}
		data-from={from}
		style={'--from:' + from + ';--to:' + to + ';--dx:' + dx + 'px'}
		onKeyDown={reset}
	>
		<div class="scene" role="group" aria-label="A police lineup of five suspects">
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
				el={byId}
				class="line"
				hidden={key !== 'id'}
				onPointerDown={down}
				onPointerMove={drag}
				onPointerUp={drop}
				onPointerCancel={letGo}
				onKeyDown={keys}
				onChange={marked}
			>
				@for (const suspect of line; index i; key suspect.id) {
					<label el={idRows} class="suspect" data-id={suspect.id} data-spot={i} style={'--spot:' + i}>
						<input type="checkbox" aria-label={suspect.who + ', spot ' + (i + 1)} />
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
			<form
				el={bySpot}
				class="line"
				hidden={key !== 'i'}
				onPointerDown={down}
				onPointerMove={drag}
				onPointerUp={drop}
				onPointerCancel={letGo}
				onKeyDown={keys}
				onChange={marked}
			>
				@for (const suspect of line; index i; key i) {
					<label el={spotRows} class="suspect" data-id={suspect.id} data-spot={i} style={'--spot:' + i}>
						<input type="checkbox" aria-label={suspect.who + ', spot ' + (i + 1)} />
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
		<KeyChoice value={key} onChoose={choose} />
		<figcaption class="sr">
			An ink drawing of a police lineup: a wall with height lines and the spot numbers 1 to 5 painted along the top, and five made-up suspects standing in front of it. Press a suspect to pin the
			witness's sticker, a pink disc with an arrow pointing up at his face, on him; drag a suspect, or focus him and use the arrow keys, to move him to another spot while the others shuffle aside. Under the drawing you choose how the men are told
			apart: by who he is, key suspect.id, or by where he stands, key i. By who he is, the sticker goes with the man. By where he stands, the sticker stays on the spot, and whoever is moved into
			that spot is accused instead. Changing the choice takes every sticker off.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.lineup {
				margin: var(--space-m) 0;
				display: grid;
				justify-items: center;
				gap: var(--space-s, 0.6rem);
			}

			.scene {
				position: relative;
				width: 100%;
				user-select: none;
				-webkit-user-select: none;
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

			.lineup[data-held='yes'] .suspect {
				cursor: grabbing;
			}

			.lineup[data-from='0'] .suspect[data-spot='0'],
			.lineup[data-from='1'] .suspect[data-spot='1'],
			.lineup[data-from='2'] .suspect[data-spot='2'],
			.lineup[data-from='3'] .suspect[data-spot='3'],
			.lineup[data-from='4'] .suspect[data-spot='4'] {
				z-index: 1;
				transition: none;
				scale: 1.04;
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
				.lineup[data-held='yes'] .suspect {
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
