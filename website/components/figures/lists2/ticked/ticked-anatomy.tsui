// One to-do list shown by two real @for blocks on two phones, keyed by todo.id on the left and by i on the right. The tick is each line's own checkbox, so it stays with whichever element the page keeps.
import { element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeMove, describeTick, DONE, DONE_LINE, EDGE, landing, move, NONE, RESET, type Tick } from './model.ts';
import { focusGrip, held, inOrder, preview, rest, settle } from './motion.ts';
import { art } from './ticked.art.ts';

const START = art.todos;
const COUNT = START.length;
const VIEW = '0 0 ' + art.width + ' ' + art.height;
const ROW = '0 0 ' + art.row.width + ' ' + art.row.height;
const PLACE = 'left:' + art.list.left + '%;top:' + art.list.top + '%;width:' + art.list.width + '%;height:' + art.list.height + '%';
const GRIP = 'left:' + art.row.gripLeft + '%;width:' + art.row.gripWidth + '%';
const LABEL = 'left:' + art.row.gripEnd + '%;padding-left:' + art.row.words + '%';

export default function TickedAnatomy() @{
	let todos = state(START.slice());
	let said = state('');
	const scene = element<HTMLDivElement>();
	const firstRows = element<HTMLLIElement[]>();
	const secondRows = element<HTMLLIElement[]>();

	function first(): HTMLElement[] {
		return inOrder(firstRows);
	}
	function second(): HTMLElement[] {
		return inOrder(secondRows);
	}

	function rowAt(target: EventTarget | null): HTMLLIElement | undefined {
		if (!(target instanceof Node)) return undefined;
		return [...first(), ...second()].find((row) => row.contains(target)) as HTMLLIElement | undefined;
	}
	function lineOf(row: HTMLElement): number {
		const all = first().includes(row) ? first() : second();
		return all.indexOf(row);
	}
	function ticks(all: HTMLElement[]): Tick[] {
		return all.flatMap((row, line) => (row.querySelector('input')?.checked ? [{ id: row.dataset.id ?? '', line }] : []));
	}

	function shift(from: number, to: number, focusFirst: boolean, byKey: boolean) {
		const id = todos[from]?.id ?? '';
		held.from = NONE;
		held.moving = false;
		if (!id || from === to) return rest(first, second);
		settle(
			scene,
			first,
			second,
			() => (todos = move(todos, from, to)),
			() => {
				const row = focusFirst ? first().find((one) => one.dataset.id === id) : second()[to];
				focusGrip(row, byKey);
				said = describeMove(id, to, ticks(first()), ticks(second()));
			},
		);
	}

	function down(event: PointerEvent) {
		const row = rowAt(event.target);
		if (!row || event.button !== 0) return;
		held.from = lineOf(row);
		held.to = held.from;
		held.first = first().includes(row);
		held.y = event.clientY;
		held.height = row.offsetHeight;
		held.moving = false;
	}
	function drag(event: PointerEvent) {
		if (held.from === NONE) return;
		const dy = event.clientY - held.y;
		if (!held.moving && Math.abs(dy) < 6) return;
		if (!held.moving) capture(event);
		held.moving = true;
		held.to = landing(held.from, dy, held.height, COUNT);
		preview(first, second, held.from, held.to, dy);
	}
	function drop() {
		if (held.from === NONE) return;
		if (!held.moving) {
			held.from = NONE;
			return;
		}
		shift(held.from, held.to, held.first, false);
	}
	function cancel() {
		held.from = NONE;
		held.moving = false;
		rest(first, second);
	}
	function ticked(event: Event) {
		const input = event.target;
		const row = rowAt(input);
		if (!row || !(input instanceof HTMLInputElement)) return;
		said = describeTick(row.dataset.id ?? '', lineOf(row), input.checked, first().includes(row));
	}

	function keys(event: KeyboardEvent) {
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
		const grip = event.target;
		if (!(grip instanceof HTMLButtonElement)) return;
		const row = rowAt(grip);
		if (!row) return;
		event.preventDefault();
		const from = lineOf(row);
		const to = from + (event.key === 'ArrowUp' ? -1 : 1);
		if (to < 0 || to >= COUNT) {
			said = EDGE;
			return;
		}
		shift(from, to, first().includes(row), true);
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		cancel();
		todos = START.slice();
		first().forEach((row) => {
			const box = row.querySelector('input');
			if (box) box.checked = row.dataset.id === DONE;
		});
		second().forEach((row, line) => {
			const box = row.querySelector('input');
			if (box) box.checked = line === DONE_LINE;
		});
		said = RESET;
	}

	<figure class="anatomy ticked" onKeyDown={reset}>
		<div el={scene} class="scene" role="group" aria-label="The same to-do list on two phones">
			<div class="side">
				<p class="label">
					<span>Rows told apart by the item</span>
					<code>key todo.id</code>
				</p>
				<div class="phone">
					<svg class="body" viewBox={VIEW} aria-hidden="true">
						<path class="hatch" d={art.phone.shadow} />
						<path class="sheet" d={art.phone.body} />
						<path class="hatch" d={art.phone.bezel} />
						<path class="screen" d={art.phone.screen} />
						<path class="pencil" d={art.phone.guides} />
						<path class="ink" d={art.phone.dark} />
						<path class="ink" d={art.phone.ink} />
						<text class="time" x={art.phone.time.x} y={art.phone.time.y}>8:15</text>
						<text class="title" x={art.phone.title.x} y={art.phone.title.y}>To do</text>
						<path class="sheet" d={art.cat.fill} />
						<path class="sheet" d={art.cat.bowlFill} />
						<path class="hatch" d={art.cat.tone} />
						<path class="hatch empty" d={art.cat.empty.hollow} />
						<path class="kibble full" d={art.cat.full.mound} />
						<path class="ink full" d={art.cat.full.kibble} />
						<path class="ink full" d={art.cat.full.ink} />
						<path class="ink" d={art.cat.ink} />
						<path class="ink fed" d={art.cat.fed.eyes} />
						<path class="ink fed" d={art.cat.fed.mouth} />
						<path class="ink hungry" d={art.cat.hungry.eyes} />
						<path class="ink hungry" d={art.cat.hungry.brows} />
						<path class="ink hungry" d={art.cat.hungry.mouth} />
					</svg>
					<ol
						class="list"
						style={PLACE}
						aria-label="To do, rows told apart by the item"
						onPointerDown={down}
						onPointerMove={drag}
						onPointerUp={drop}
						onPointerCancel={cancel}
						onChange={ticked}
						onKeyDown={keys}
					>
						@for (const todo of todos; key todo.id) {
							<li el={firstRows} class="line" data-id={todo.id}>
								<svg class="art" viewBox={ROW} aria-hidden="true">
									<path class="card" d={art.row.card} />
									<path class="hatch card" d={art.row.lift} />
									<path class="ink card" d={art.row.cardEdge} />
									<path class="wash" d={art.row.wash} />
									<path class="ink" d={art.row.rule} />
									<path class="ink" d={art.row.grip} />
									<path class="ink mark" d={art.row.box} />
									<path class="ink mark tick" d={art.row.tick} />
								</svg>
								<button type="button" class="grip" style={GRIP} aria-label={todo.move}></button>
								<label class="job" style={LABEL}>
									<input type="checkbox" checked={todo.id === DONE} />
									<span class="words">
										<span class="words-text">{todo.text}</span>
										<svg class="strike" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
											<path class="ink" d={art.strike} />
										</svg>
									</span>
								</label>
							</li>
						}
					</ol>
				</div>
			</div>
			<div class="side">
				<p class="label">
					<span>Rows told apart by their place</span>
					<code>key i</code>
				</p>
				<div class="phone">
					<svg class="body" viewBox={VIEW} aria-hidden="true">
						<path class="hatch" d={art.phone.shadow} />
						<path class="sheet" d={art.phone.body} />
						<path class="hatch" d={art.phone.bezel} />
						<path class="screen" d={art.phone.screen} />
						<path class="pencil" d={art.phone.guides} />
						<path class="ink" d={art.phone.dark} />
						<path class="ink" d={art.phone.ink} />
						<text class="time" x={art.phone.time.x} y={art.phone.time.y}>8:15</text>
						<text class="title" x={art.phone.title.x} y={art.phone.title.y}>To do</text>
						<path class="sheet" d={art.cat.fill} />
						<path class="sheet" d={art.cat.bowlFill} />
						<path class="hatch" d={art.cat.tone} />
						<path class="hatch empty" d={art.cat.empty.hollow} />
						<path class="kibble full" d={art.cat.full.mound} />
						<path class="ink full" d={art.cat.full.kibble} />
						<path class="ink full" d={art.cat.full.ink} />
						<path class="ink" d={art.cat.ink} />
						<path class="ink fed" d={art.cat.fed.eyes} />
						<path class="ink fed" d={art.cat.fed.mouth} />
						<path class="ink hungry" d={art.cat.hungry.eyes} />
						<path class="ink hungry" d={art.cat.hungry.brows} />
						<path class="ink hungry" d={art.cat.hungry.mouth} />
					</svg>
					<ol
						class="list by-place"
						style={PLACE}
						aria-label="To do, rows told apart by their place"
						onPointerDown={down}
						onPointerMove={drag}
						onPointerUp={drop}
						onPointerCancel={cancel}
						onChange={ticked}
						onKeyDown={keys}
					>
						@for (const todo of todos; index i; key i) {
							<li el={secondRows} class="line" data-id={todo.id}>
								<svg class="art" viewBox={ROW} aria-hidden="true">
									<path class="card" d={art.row.card} />
									<path class="hatch card" d={art.row.lift} />
									<path class="ink card" d={art.row.cardEdge} />
									<path class="wash" d={art.row.wash} />
									<path class="ink" d={art.row.rule} />
									<path class="ink" d={art.row.grip} />
									<path class="ink mark" d={art.row.box} />
									<path class="ink mark tick" d={art.row.tick} />
								</svg>
								<button type="button" class="grip" style={GRIP} aria-label={todo.move}></button>
								<label class="job" style={LABEL}>
									<input type="checkbox" checked={i === DONE_LINE} />
									<span class="words">
										<span class="words-text">{todo.text}</span>
										<svg class="strike" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
											<path class="ink" d={art.strike} />
										</svg>
									</span>
								</label>
							</li>
						}
					</ol>
				</div>
			</div>
		</div>
		<figcaption class="sr">
			An ink drawing of two phones side by side, each showing the same to-do list: Buy milk, Feed the cat, Do the taxes, Call Gran. Feed the cat is ticked and crossed out on both, and under each
			list the app's cat sits by a full bowl. The left phone tells the rows apart by the item, key todo.id; the right phone by their place, key i. Drag a line by its grip, or focus the grip and use the
			arrow keys, to move a job: both lists make the same move. On the left the tick goes with its job. On the right it stays on the line where it was, beside whatever job is there now, and if Feed the
			cat is no longer ticked the cat looks at an empty bowl. Escape puts both lists back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.ticked {
				margin: var(--space-m) 0;
				container-type: inline-size;
			}

			.scene {
				display: grid;
				grid-template-columns: repeat(2, minmax(0, 15rem));
				justify-content: center;
				gap: clamp(0.75rem, 5cqw, 2.5rem);
				user-select: none;
				-webkit-user-select: none;
			}

			.side {
				display: grid;
				align-content: start;
				gap: 0.5rem;
			}

			.label {
				margin: 0;
				display: grid;
				justify-items: center;
				gap: 0.2rem;
				min-height: 2.6em;
				color: var(--ink);
				font-size: 0.95rem;
				line-height: 1.25;
				text-align: center;
			}

			.label code {
				font-size: 0.85rem;
			}

			.phone {
				position: relative;
				aspect-ratio: 1 / 2;
				container-type: inline-size;
			}

			.body {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.ink {
				fill: var(--ink);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.screen {
				fill: var(--raised);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.kibble {
				fill: var(--figure-kraft);
			}

			.time,
			.title {
				fill: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
			}

			.time {
				font-size: 7px;
			}

			.title {
				font-size: 15px;
			}

			.fed,
			.full,
			.phone:has(.line[data-id='cat'] :checked) .hungry,
			.phone:has(.line[data-id='cat'] :checked) .empty {
				display: none;
			}

			.phone:has(.line[data-id='cat'] :checked) .fed,
			.phone:has(.line[data-id='cat'] :checked) .full {
				display: inline;
			}

			.list {
				position: absolute;
				margin: 0;
				padding: 0;
				list-style: none;
			}

			.line {
				position: relative;
				height: 25%;
				color: var(--ink);
			}

			.art {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
				pointer-events: none;
			}

			.card {
				display: none;
			}

			path.card:not(.hatch, .ink) {
				fill: var(--raised);
			}

			.held {
				z-index: 1;
				cursor: grabbing;
			}

			.held .card {
				display: inline;
			}

			.by-place .held .card {
				display: none;
			}

			.wash {
				fill: var(--yellow);
				mix-blend-mode: multiply;
				opacity: 0;
			}

			.tick {
				clip-path: inset(0 100% 0 0);
			}

			.line:has(:checked) .wash {
				opacity: 0.85;
			}

			.line:has(:checked) .tick {
				clip-path: inset(0);
			}

			.grip {
				position: absolute;
				top: 0;
				bottom: 0;
				margin: 0;
				padding: 0;
				border: 0;
				background: none;
				cursor: grab;
				touch-action: none;
			}

			.job {
				position: absolute;
				top: 0;
				right: 0;
				bottom: 0;
				display: flex;
				align-items: center;
				cursor: pointer;
				touch-action: pan-y;
			}

			.job input {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				margin: 0;
				opacity: 0;
				cursor: inherit;
			}

			.words {
				position: relative;
				white-space: nowrap;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 7.4cqw;
				line-height: 1.2;
			}

			.words-text {
				display: inline-block;
			}

			.strike {
				position: absolute;
				top: 50%;
				left: -4%;
				width: 108%;
				height: 0.45em;
				translate: 0 -40%;
				overflow: visible;
				clip-path: inset(0 100% 0 0);
			}

			.line:has(:checked) .strike {
				clip-path: inset(0);
			}

			.line:has(:checked) .words-text {
				opacity: 0.7;
			}

			.grip:focus-visible,
			.job:has(:focus-visible) {
				outline: 1.5px dashed var(--ink);
				outline-offset: -3px;
				border-radius: 6px;
			}

			@media (prefers-reduced-motion: no-preference) {
				.tick,
				.strike {
					transition: clip-path 180ms ease-out;
				}

				.wash {
					transition: opacity 180ms ease-out;
				}
			}

			html.dark .hatch {
				stroke: var(--figure-hatch);
			}

			html.dark .wash {
				fill: color-mix(in oklch, var(--yellow) 55%, var(--cream));
				mix-blend-mode: normal;
			}

			html.dark .line:has(:checked) .mark {
				fill: var(--on-accent);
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
