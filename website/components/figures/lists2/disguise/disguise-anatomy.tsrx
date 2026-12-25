// The lineup with a disguise: drag the fake glasses, nose and moustache from the tray onto a man, then open the door and the men file out and come back in another order.
// The same line is drawn by two real @for blocks, one keyed by suspect.id and one by i. Wearing it is the row's own checkbox, so it goes wherever the page takes that row.
import { element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { art as lineup } from '../lineup/lineup.art.ts';
import { describeKey, describeReturn, describeWear, fileIn, WEARS, type Door, type Key } from './model.ts';
import { comeBack, don, inOrder } from './motion.ts';
import KeyChoice from '../lineup/key-choice.tsrx';
import { art } from './disguise.art.ts';

const START = lineup.suspects.map((man) => ({
	...man,
	face: art.faces[man.id],
	wears: WEARS[man.id],
}));

export default function DisguiseAnatomy() @{
	let line = state(START.slice());

	let key = state<Key>('id');

	let door = state<Door>('shut');

	let wearer = state('');

	let lifting = state(false);

	let gx = state(0);

	let gy = state(0);

	let over = state(-1);

	let said = state('');

	const scene = element<HTMLDivElement>();

	const way = element<HTMLButtonElement>();

	const byId = element<HTMLFormElement>();

	const bySpot = element<HTMLFormElement>();

	const idRows = element<HTMLLabelElement[]>();

	const spotRows = element<HTMLLabelElement[]>();

	function rows(): HTMLLabelElement[] {
		return inOrder((key === 'id' ? idRows : spotRows) ?? []);
	}

	function wearing(): number {
		return rows().findIndex((row) => row.control instanceof HTMLInputElement && row.control.checked);
	}

	function rowAt(x: number, y: number): HTMLLabelElement | undefined {
		const hit = document.elementFromPoint(x, y);
		if (!(hit instanceof Node)) return undefined;
		return rows().find((row) => row.contains(hit));
	}

	function lift(event: PointerEvent) {
		if (door !== 'shut' || event.button !== 0 || wearing() >= 0) return;
		capture(event);
		lifting = true;
		follow(event);
	}

	function follow(event: PointerEvent) {
		if (!lifting) return;
		const box = scene?.getBoundingClientRect();
		if (!box) return;
		gx = event.clientX - box.left;
		gy = event.clientY - box.top;
		const row = rowAt(event.clientX, event.clientY);
		over = row ? rows().indexOf(row) : -1;
	}

	function drop(event: PointerEvent) {
		if (!lifting) return;
		const row = rowAt(event.clientX, event.clientY);
		lifting = false;
		over = -1;
		if (row?.control instanceof HTMLInputElement && !row.control.checked) row.control.click();
	}

	function cancel() {
		lifting = false;
		over = -1;
	}

	function worn(event: Event) {
		const box = event.target;
		if (!(box instanceof HTMLInputElement)) return;
		const row = rows().find((one) => one.control === box);
		if (box.checked) {
			don(row?.querySelector('.worn'));
			for (const other of rows()) {
				if (other !== row && other.control instanceof HTMLInputElement) other.control.checked = false;
			}
		}
		said = describeWear(row?.dataset.id ?? '', box.checked);
	}

	function press(event: KeyboardEvent) {
		if (event.key !== 'Enter') return;
		const box = event.target;
		if (!(box instanceof HTMLInputElement)) return;
		event.preventDefault();
		box.click();
	}

	function open() {
		if (door !== 'shut') return;
		wearer = rows()[wearing()]?.dataset.id ?? '';
		door = 'out';
		said = 'The door opens and the men file out.';
	}

	function through() {
		if (door === 'out') {
			door = 'in';
			const box = way?.getBoundingClientRect();
			comeBack(key === 'id' ? byId : bySpot, rows, box ? box.left + box.width / 2 : 0, () => {
				line = fileIn(line);
			});
			return;
		}
		if (door !== 'in') return;
		door = 'shut';
		const spot = wearing();
		said = describeReturn(wearer, rows()[spot]?.dataset.id ?? '', spot);
	}

	function choose(next: Key): boolean {
		if (door !== 'shut') return false;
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
		if (door !== 'shut') return;
		line = START.slice();
		byId?.reset();
		bySpot?.reset();
		said = 'The lineup is back as it started, and the disguise is in the tray.';
	}

	<figure
		class="anatomy disguise"
		data-key={key}
		data-door={door}
		data-lifting={lifting ? 'yes' : 'no'}
		data-over={over}
		style={art.layout}
		onKeyDown={reset}
	>
		<div el={scene} class="scene" role="group" aria-label="A police lineup of five men, a door, and a tray holding a disguise">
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
				<path class="kraft" d={art.desk.top} />
				<path class="hatch" d={art.desk.tone} />
				<path class="ink" d={art.desk.ink} />
			</svg>

			<form el={byId} class="line" hidden={key !== 'id'} onChange={worn} onKeyDown={press}>
				@for (const suspect of line; key suspect.id) {
					<label el={idRows} class="suspect" data-id={suspect.id}>
						<input type="checkbox" aria-label={suspect.wears} />
						<svg class="person" viewBox={art.box} aria-hidden="true">
							<path class="shade" d={suspect.shadow} />
							<path class="paper" d={suspect.fill} />
							<path class="kraft" d={suspect.kraft} />
							<path class="hatch" d={suspect.tone} />
							<path class="ink" d={suspect.dark} />
							<path class="ink" d={suspect.ink} />
						</svg>
						<svg viewBox={art.box} aria-hidden="true">
							<g class="worn" style={suspect.face}>
								<path class="pink" d={art.kit.nose} />
								<path class="ink" d={art.kit.dark} />
								<path class="ink" d={art.kit.ink} />
							</g>
						</svg>
					</label>
				}
			</form>

			<form el={bySpot} class="line" hidden={key !== 'i'} onChange={worn} onKeyDown={press}>
				@for (const suspect of line; index i; key i) {
					<label el={spotRows} class="suspect" data-id={suspect.id}>
						<input type="checkbox" aria-label={suspect.wears} />
						<svg class="person" viewBox={art.box} aria-hidden="true">
							<path class="shade" d={suspect.shadow} />
							<path class="paper" d={suspect.fill} />
							<path class="kraft" d={suspect.kraft} />
							<path class="hatch" d={suspect.tone} />
							<path class="ink" d={suspect.dark} />
							<path class="ink" d={suspect.ink} />
						</svg>
						<svg viewBox={art.box} aria-hidden="true">
							<g class="worn" style={suspect.face}>
								<path class="pink" d={art.kit.nose} />
								<path class="ink" d={art.kit.dark} />
								<path class="ink" d={art.kit.ink} />
							</g>
						</svg>
					</label>
				}
			</form>

			<button el={way} class="door" type="button" aria-label="Open the door" onClick={open}>
				<span class="gap" onAnimationEnd={through} />
				<svg viewBox={art.door.view} aria-hidden="true">
					<path class="paper" d={art.door.frame} />
					<path class="slab" d={art.door.opening} />
					<path class="ink" d={art.door.frameInk} />
					<g class="leaf" style={'--hinge:' + art.door.hinge}>
						<path class="kraft" d={art.door.leaf} />
						<path class="hatch" d={art.door.leafTone} />
						<path class="ink" d={art.door.leafInk} />
						<path class="pink" d={art.door.knob} />
						<path class="ink" d={art.door.knobInk} />
					</g>
				</svg>
			</button>

			<div class="tray" aria-hidden="true" onPointerDown={lift} onPointerMove={follow} onPointerUp={drop} onPointerCancel={cancel}>
				<svg viewBox={art.tray.view}>
					<path class="paper" d={art.tray.rim} />
					<path class="shade-fill" d={art.tray.floor} />
					<path class="hatch" d={art.tray.tone} />
					<path class="ink" d={art.tray.ink} />
					<g class="kit" style={art.tray.kit}>
						<path class="pink" d={art.bigKit.nose} />
						<path class="ink" d={art.bigKit.dark} />
						<path class="ink" d={art.bigKit.ink} />
					</g>
				</svg>
			</div>

			<svg class="lifted" viewBox={art.held} style={'--gx:' + gx + 'px;--gy:' + gy + 'px'} aria-hidden="true">
				<path class="pink" d={art.bigKit.nose} />
				<path class="ink" d={art.bigKit.dark} />
				<path class="ink" d={art.bigKit.ink} />
			</svg>
		</div>

		<KeyChoice value={key} onChoose={choose} />

		<figcaption class="sr">
			An ink drawing of a police lineup: a wall with height lines and the spot numbers 1 to 5, five made-up men standing in front of it, a door at the end of the room, and on the witness's desk a tray holding fake glasses with a pink nose and a moustache. Drag the disguise onto a man, or focus a man and press Enter, to put it on him. Press the door: the men file out and come back in another order. Under the drawing you choose how the men are told apart: by who he is, key suspect.id, or by where he stands, key i. By who he is, the disguise comes back on the man who wore it. By where he stands, the disguise stays in its spot, on whoever now stands there, and the man who wore it comes back bare-faced. Changing the choice puts the disguise back in the tray.
		</figcaption>

		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.disguise {
				margin: var(--space-m) 0;
				display: grid;
				justify-items: center;
				gap: var(--space-s, 0.6rem);
			}

			.scene {
				position: relative;
				width: 100%;
				overflow: hidden;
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

			.slab {
				fill: var(--slab);
			}

			.shade-fill {
				fill: var(--figure-shade);
				opacity: 0.5;
			}

			.pink,
			.hatch,
			.shade {
				fill: none;
				stroke-width: 0.3;
				stroke-linecap: round;
			}

			.hatch {
				stroke: var(--ink);
				opacity: 0.55;
			}

			.shade {
				stroke: var(--figure-hatch);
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

			.door {
				position: absolute;
				left: var(--door-l);
				top: var(--door-t);
				width: var(--door-w);
				height: var(--door-h);
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.door svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.door:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
				border-radius: 4px;
			}

			.gap {
				position: absolute;
				inset: 0;
				opacity: 0;
				pointer-events: none;
			}

			.leaf {
				transform-box: view-box;
				transform-origin: var(--hinge) 0;
			}

			.disguise:not([data-door='shut']) .leaf {
				scale: 0.2 1;
			}

			.line {
				position: absolute;
				left: 0;
				top: var(--row-top);
				width: var(--room);
				height: var(--row-h);
				margin: 0;
				display: flex;
			}

			.line[hidden] {
				display: none;
			}

			.disguise:not([data-door='shut']) .line,
			.disguise:not([data-door='shut']) .tray {
				pointer-events: none;
			}

			.suspect {
				position: relative;
				flex: 0 0 20%;
				cursor: pointer;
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

			.suspect:has(:focus-visible),
			.disguise[data-over='0'] .suspect:nth-child(1 of .suspect),
			.disguise[data-over='1'] .suspect:nth-child(2 of .suspect),
			.disguise[data-over='2'] .suspect:nth-child(3 of .suspect),
			.disguise[data-over='3'] .suspect:nth-child(4 of .suspect),
			.disguise[data-over='4'] .suspect:nth-child(5 of .suspect) {
				outline: 1.5px dashed var(--ink);
				outline-offset: -2px;
				border-radius: 6px;
			}

			.suspect:nth-child(1 of .suspect) {
				--walk: 5;
				--delay: 800ms;
			}

			.suspect:nth-child(2 of .suspect) {
				--walk: 4;
				--delay: 600ms;
			}

			.suspect:nth-child(3 of .suspect) {
				--walk: 3;
				--delay: 400ms;
			}

			.suspect:nth-child(4 of .suspect) {
				--walk: 2;
				--delay: 200ms;
			}

			.suspect:nth-child(5 of .suspect) {
				--walk: 1;
				--delay: 0ms;
			}

			.disguise[data-door='out'] .suspect {
				opacity: 0;
			}

			.worn {
				display: none;
				transform-box: fill-box;
				transform-origin: center;
			}

			.suspect:has(:checked) .worn {
				display: inline;
			}

			.tray {
				position: absolute;
				left: var(--tray-l);
				top: var(--tray-t);
				width: var(--tray-w);
				height: var(--tray-h);
				min-height: 2.75rem;
				cursor: grab;
				touch-action: none;
			}

			.tray svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.disguise[data-lifting='yes'] .tray {
				cursor: grabbing;
			}

			.disguise:has(.line:not([hidden]) :checked) .kit,
			.disguise[data-lifting='yes'] .kit {
				visibility: hidden;
			}

			.disguise:has(.line:not([hidden]) :checked) .tray {
				cursor: default;
			}

			.lifted {
				position: absolute;
				left: 0;
				top: 0;
				width: var(--kit-w);
				min-width: 3.5rem;
				translate: calc(var(--gx) - 50%) calc(var(--gy) - 50%);
				overflow: visible;
				pointer-events: none;
				visibility: hidden;
			}

			.disguise[data-lifting='yes'] .lifted {
				visibility: visible;
			}

			.disguise[data-door='out'] .gap {
				animation: going 250ms linear both;
			}

			.disguise[data-door='in'] .gap {
				animation: coming 250ms linear both;
			}

			@keyframes going {
				to {
					opacity: 0.01;
				}
			}

			@keyframes coming {
				from {
					opacity: 0.01;
				}
			}

			@keyframes leave {
				0% {
					translate: 0 0;
					opacity: 1;
				}

				50% {
					translate: calc(var(--walk) * 50%) -1.5%;
				}

				85% {
					opacity: 1;
				}

				100% {
					translate: calc(var(--walk) * 100%) 0;
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.leaf {
					transition: scale 300ms ease-in-out;
				}

				.disguise[data-door='out'] .suspect {
					animation: leave 900ms ease-in var(--delay) both;
				}

				.disguise[data-door='out'] .gap,
				.disguise[data-door='in'] .gap {
					animation-duration: 1750ms;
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
