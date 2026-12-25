// One more suspect: four men in a lineup, painted numbers that call one forward, and a door that brings a fifth man in at the front.
// The same line is drawn by two real @for blocks, keyed by suspect.id and by i; standing forward is each row's own checkbox, so it stays with whatever the page keeps that row for.
import { computed, element, state } from '@markless/core';
import { describeDoor, describeKey, describeStep, door, NEWCOMER, relievedOf, type Key, type Mark } from './model.ts';
import { settle, shake, sigh, swing } from './motion.ts';
import KeyChoice from '../lineup/key-choice.tsrx';
import { art } from './newcomer.art.ts';

const START = art.start;

export default function NewcomerAnatomy() @{
	let line = state(START.slice());
	let key = state<Key>('id');
	let said = state('');
	const byId = element<HTMLOListElement>();
	const bySpot = element<HTMLOListElement>();
	const idRows = element<HTMLLIElement[]>();
	const spotRows = element<HTMLLIElement[]>();
	const boxes = element<HTMLInputElement[]>();
	const sighs = element<SVGGElement[]>();
	const plates = element<HTMLButtonElement[]>();
	const ghosts = element<HTMLDivElement>();
	const doorway = element<HTMLButtonElement>();
	const leaf = element<SVGGElement>();

	const full = computed(() => line.some((one) => one.id === NEWCOMER));
	const doorLabel = computed(() => (full ? 'Send the new suspect back out of the door' : 'Open the door and bring in one more suspect'));

	function rows(): HTMLLIElement[] {
		const all = key === 'id' ? idRows : spotRows;
		return (all ?? []).filter((row) => row.isConnected).sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
	}
	function boxOf(row: HTMLLIElement): HTMLInputElement | undefined {
		return (boxes ?? []).find((box) => row.contains(box));
	}
	function forward(): Mark[] {
		return rows().flatMap((row, k) => (boxOf(row)?.checked ? [{ id: row.dataset.id ?? '', spot: k + 1 }] : []));
	}
	function standBack() {
		for (const box of boxes ?? []) box.checked = false;
	}

	function call(spot: number) {
		const row = rows()[spot - 1];
		const box = row ? boxOf(row) : undefined;
		if (!row || !box) {
			shake(plates?.[spot - 1]);
			said = describeStep(spot, undefined, true);
			return;
		}
		box.checked = !box.checked;
		said = describeStep(spot, row.dataset.id, box.checked);
	}

	function knock() {
		const came = !full;
		const before = forward();
		swing(leaf);
		settle(
			{ root: key === 'id' ? byId : bySpot, ghosts, door: doorway, rows, newcomer: NEWCOMER },
			() => {
				line = door(line, art.newcomer);
			},
			() => {
				const after = forward();
				const ids = line.map((one) => one.id);
				for (const id of relievedOf(before, after, ids)) {
					const row = rows().find((one) => one.dataset.id === id);
					sigh((sighs ?? []).find((face) => row?.contains(face)));
				}
				said = describeDoor(came, key, before, after, ids);
			},
		);
	}

	function choose(next: Key): boolean {
		key = next;
		standBack();
		said = describeKey(key);
		return true;
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		line = START.slice();
		standBack();
		said = 'The line is back to four men, and nobody is standing forward.';
	}

	<figure class="anatomy newcomer" data-key={key} data-count={line.length} style={art.layout} onKeyDown={reset}>
		<div class="scene" role="group" aria-label="A police lineup with a door on its left">
			<svg class="wall" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
				<path class="paper" d={art.wall.paper} />
				<path class="hatch" d={art.wall.band} />
				<path class="pencil" d={art.wall.guides} />
				<path class="rule" d={art.wall.ruled} />
				<path class="rule thin" d={art.wall.ruledThin} />
				<path class="ink" d={art.wall.ink} />
				<path class="hatch" d={art.wall.floor} />
				<path class="ink" d={art.wall.tape} />
			</svg>

			<button el={doorway} class="door" type="button" aria-label={doorLabel} onClick={knock}>
				<svg viewBox={art.door.view} aria-hidden="true">
					<path class="ink-hatch" d={art.door.opening} />
					<path class="hatch" d={art.door.jamb} />
					<g el={leaf} class="leaf">
						<path class="plate" d={art.door.leaf} />
						<path class="pane" d={art.door.pane} />
						<path class="glare" d={art.door.glare} />
						<path class="on-plate" d={art.door.leafInk} />
						<path class="on-plate" d={art.door.knob} />
					</g>
					<path class="ink" d={art.door.frame} />
				</svg>
			</button>

			<ol el={byId} class="line" hidden={key !== 'id'} aria-label="The line, from the door">
				@for (const suspect of line; key suspect.id) {
					<li el={idRows} class="suspect" data-id={suspect.id}>
						<input el={boxes} type="checkbox" tabindex="-1" hidden />
						<svg viewBox={suspect.view} aria-hidden="true">
							<path class="lit" d={suspect.lit} />
							<path class="shade" d={suspect.shadow} />
							<path class="paper" d={suspect.fill} />
							<path class="kraft" d={suspect.kraft} />
							<path class="hatch" d={suspect.tone} />
							<path class="ink" d={suspect.dark} />
							<path class="ink" d={suspect.ink} />
							<g el={sighs} class="sigh">
								<path class="sweat" d={suspect.sweat} />
								<path class="ink" d={suspect.sigh} />
							</g>
						</svg>
						<span class="sr">{suspect.who}</span>
					</li>
				}
			</ol>

			<ol el={bySpot} class="line" hidden={key !== 'i'} aria-label="The line, from the door">
				@for (const suspect of line; index i; key i) {
					<li el={spotRows} class="suspect" data-id={suspect.id}>
						<input el={boxes} type="checkbox" tabindex="-1" hidden />
						<svg viewBox={suspect.view} aria-hidden="true">
							<path class="lit" d={suspect.lit} />
							<path class="shade" d={suspect.shadow} />
							<path class="paper" d={suspect.fill} />
							<path class="kraft" d={suspect.kraft} />
							<path class="hatch" d={suspect.tone} />
							<path class="ink" d={suspect.dark} />
							<path class="ink" d={suspect.ink} />
							<g el={sighs} class="sigh">
								<path class="sweat" d={suspect.sweat} />
								<path class="ink" d={suspect.sigh} />
							</g>
						</svg>
						<span class="sr">{suspect.who}</span>
					</li>
				}
			</ol>

			<div el={ghosts} class="line ghosts" aria-hidden="true" />

			<p class="plates">
				<button el={plates} class="number" type="button" aria-label="Number 1, step forward" onClick={() => call(1)}>
					<svg viewBox={art.plate.view} aria-hidden="true">
						<path class="plate" d={art.plate.fill} />
						<path class="on-plate" d={art.plate.ink} />
						<text x={art.plate.x} y={art.plate.y}>1</text>
					</svg>
				</button>
				<button el={plates} class="number" type="button" aria-label="Number 2, step forward" onClick={() => call(2)}>
					<svg viewBox={art.plate.view} aria-hidden="true">
						<path class="plate" d={art.plate.fill} />
						<path class="on-plate" d={art.plate.ink} />
						<text x={art.plate.x} y={art.plate.y}>2</text>
					</svg>
				</button>
				<button el={plates} class="number" type="button" aria-label="Number 3, step forward" onClick={() => call(3)}>
					<svg viewBox={art.plate.view} aria-hidden="true">
						<path class="plate" d={art.plate.fill} />
						<path class="on-plate" d={art.plate.ink} />
						<text x={art.plate.x} y={art.plate.y}>3</text>
					</svg>
				</button>
				<button el={plates} class="number" type="button" aria-label="Number 4, step forward" onClick={() => call(4)}>
					<svg viewBox={art.plate.view} aria-hidden="true">
						<path class="plate" d={art.plate.fill} />
						<path class="on-plate" d={art.plate.ink} />
						<text x={art.plate.x} y={art.plate.y}>4</text>
					</svg>
				</button>
				<button el={plates} class="number last" type="button" aria-label="Number 5, step forward" onClick={() => call(5)}>
					<svg viewBox={art.plate.view} aria-hidden="true">
						<path class="plate" d={art.plate.fill} />
						<path class="on-plate" d={art.plate.ink} />
						<text x={art.plate.x} y={art.plate.y}>5</text>
					</svg>
				</button>
			</p>
		</div>

		<KeyChoice value={key} onChoose={choose} />

		<figcaption class="sr">
			An ink drawing of a police lineup: a wall with height lines, a pink door on the left, the numbers 1 to 5 painted along the top, and four made-up men standing under numbers 1 to 4. Press a
			number to call the man under it a step forward, or back. Press the door to bring a fifth man in at the front, so everyone moves one spot along; press it again to send him out. Under the
			drawing you choose how the men are told apart: by who he is, key suspect.id, or by where he stands, key i. By who he is, the man who stepped forward is still forward after the move. By
			where he stands, the spot stays forward, so whoever moves into it is forward instead. Changing the choice sends everyone back into line.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.newcomer {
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

			.plate {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.on-plate,
			.pane {
				fill: var(--on-accent);
			}

			.glare {
				fill: var(--cream);
				opacity: 0.8;
			}

			.door,
			.number {
				border: 0;
				padding: 0;
				background: none;
				color: var(--ink);
				font: inherit;
				cursor: pointer;
				touch-action: manipulation;
			}

			.door:focus-visible,
			.number:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
				border-radius: 6px;
			}

			.door {
				position: absolute;
				left: 0;
				top: var(--lintel);
				width: var(--door);
				height: var(--door-height);
			}

			.door svg,
			.number svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.leaf {
				transform-box: fill-box;
				transform-origin: left center;
			}

			.plates {
				position: absolute;
				top: 0;
				left: var(--door);
				right: 0;
				height: var(--band);
				margin: 0;
				display: flex;
			}

			.number {
				flex: 1;
				min-width: 0;
			}

			.number text {
				fill: var(--on-accent);
				font: 700 13px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.newcomer[data-count='4'] .number.last {
				opacity: 0.4;
			}

			.line {
				position: absolute;
				top: var(--top);
				left: var(--door);
				right: 0;
				bottom: 0;
				margin: 0;
				padding: 0;
				display: flex;
				list-style: none;
				pointer-events: none;
			}

			.line[hidden] {
				display: none;
			}

			.suspect {
				position: relative;
				flex: none;
				width: 20%;
				height: 100%;
				transform-origin: 50% 87%;
			}

			.suspect svg {
				position: absolute;
				inset: 0;
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.suspect:has(:checked) {
				z-index: 1;
				translate: 0 9%;
				scale: 1.12;
			}

			.sigh {
				opacity: 0;
			}

			.lit {
				fill: var(--yellow);
				opacity: 0;
				mix-blend-mode: multiply;

				html.dark & {
					mix-blend-mode: normal;
				}
			}

			.suspect:has(:checked) .lit {
				opacity: 0.75;
			}

			.ink-hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
				stroke-linecap: round;
			}

			.sweat {
				fill: var(--figure-sheet);
			}

			@media (prefers-reduced-motion: no-preference) {
				.suspect {
					transition:
						translate 260ms ease-out,
						scale 260ms ease-out;
				}

				.number:active svg {
					scale: 0.92;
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
