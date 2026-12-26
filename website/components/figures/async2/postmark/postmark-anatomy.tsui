// Two letters posted to one doormat, seen from above: the mat shows a real async value, so it keeps the newest postmark; the older letter's arrival and its trip back out are drawn from the same road times.
import { computed, element, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { deliver, describeKept, describePost, describeReturned, describeRoad, GAP_MS, lettersOf, other, RESET, type Road, roadAfterDrag, type Sent } from './model.ts';
import { clear, post } from './motion.ts';
import { art } from './postmark.art.ts';

export default function PostmarkAnatomy() @{
	let round = state(0);
	let firstRoad = state<Road>('short');
	let secondRoad = state<Road>('short');
	let sent = state<Sent>({ letter: 0, road: 'short' });
	let busy = state(false);
	let held = state('');
	let grabY = state(0);
	let dy = state(0);
	let said = state('');
	const onMat = computed(async () => deliver(sent.letter, sent.road));
	const older = element<SVGGElement>();
	const olderSize = element<SVGGElement>();
	const stamp = element<SVGGElement>();
	const newer = element<SVGGElement>();
	const newerSize = element<SVGGElement>();
	const scene = element<SVGSVGElement>();

	function postBoth() {
		if (busy) return;
		round++;
		const now = round;
		const { first, second } = lettersOf(now);
		const firstTrip = art.journeys.first[firstRoad];
		const secondTrip = art.journeys.second[secondRoad];
		const late = secondRoad;
		busy = true;
		sent = { letter: first, road: firstRoad };
		said = describePost(now, firstRoad, secondRoad);
		setTimeout(() => (sent = { letter: second, road: late }), GAP_MS);
		const trip = post({ place: older, size: olderSize }, stamp, { place: newer, size: newerSize }, { road: firstRoad, ...firstTrip }, { road: secondRoad, ...secondTrip }, art.small, art.backScale);
		trip.stamped.then(() => (said = describeReturned(first, second)));
		trip.kept.then(() => (said = describeKept(second)));
		Promise.all([trip.kept, trip.returned]).then(() => {
			busy = false;
			said = describeKept(second) + ' ' + describeReturned(first, second);
		});
	}

	function setRoad(which: string, road: Road) {
		const { first, second } = lettersOf(round + 1);
		if (which === 'first') firstRoad = road;
		else secondRoad = road;
		said = describeRoad(which === 'first' ? first : second, road);
	}

	function roadOf(which: string): Road {
		return which === 'first' ? firstRoad : secondRoad;
	}

	function grab(event: PointerEvent) {
		const which = event.currentTarget instanceof HTMLElement ? (event.currentTarget.dataset.which ?? '') : '';
		if (busy || !which || event.button !== 0) return;
		held = which;
		grabY = event.clientY;
		dy = 0;
		capture(event);
	}

	function drag(event: PointerEvent) {
		if (!held) return;
		dy = event.clientY - grabY;
	}

	function drop(event: MouseEvent) {
		const which = event.currentTarget instanceof HTMLElement ? (event.currentTarget.dataset.which ?? '') : '';
		if (busy || !which) return;
		const gap = ((scene?.getBoundingClientRect().height ?? 1) * art.laneGap) / 100;
		const road = roadOf(which);
		const moved = held === which && Math.abs(dy) > 6;
		held = '';
		dy = 0;
		setRoad(which, moved ? roadAfterDrag(road, event.clientY - grabY, gap) : other(road));
	}

	function letGo() {
		held = '';
		dy = 0;
	}

	function steer(event: KeyboardEvent) {
		if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
		const which = event.currentTarget instanceof HTMLElement ? (event.currentTarget.dataset.which ?? '') : '';
		if (busy || !which) return;
		event.preventDefault();
		setRoad(which, event.key === 'ArrowUp' ? 'long' : 'short');
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		if (busy || round === 0) return;
		clear(older, olderSize, stamp, newer, newerSize);
		round = 0;
		firstRoad = 'short';
		secondRoad = 'short';
		sent = { letter: 0, road: 'short' };
		said = RESET;
	}

	<figure class="anatomy postmark" data-busy={busy ? 'yes' : 'no'} data-held={held} style={'--dy:' + dy + 'px'} onKeyDown={reset}>
		<svg el={scene} class="scene" viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A front door and its doormat seen from above">
			<g aria-hidden="true">
				<path class="pencil" d={art.street.pencil} />
				<path class="green" d={art.street.green} />
				<path class="hatch" d={art.street.greenTone} />
				<path class="ink" d={art.street.greenInk} />
				<path class="sheet" d={art.street.roads} />
				<path class="dash" d={art.street.dashes} />
				<path class="ink" d={art.street.kerbs} />
				<path class="sheet" d={art.street.trees.fill} />
				<path class="hatch" d={art.street.trees.tone} />
				<path class="ink" d={art.street.trees.ink} />
				<path class="shade" d={art.postBox.shadow} />
				<path class="box" d={art.postBox.cap} />
				<path class="press" d={art.postBox.wash} />
				<path class="on-box" d={art.postBox.slot + art.postBox.ink} />
				<path class="floor" d={art.hall.floor} />
				<path class="rule" d={art.hall.boards} />
				<path class="shade" d={art.hall.matShade} />
				<path class="kraft" d={art.hall.mat} />
				<path class="hatch" d={art.hall.border} />
				<path class="hatch" d={art.hall.coir} />
				<path class="ink" d={art.hall.matInk} />
				<path class="sheet" d={art.hall.wall + art.hall.door} />
				<path class="hatch" d={art.hall.wallTone} />
				<path class="slot" d={art.hall.slot} />
				<path class="ink" d={art.hall.ink} />
			</g>
			@try {
				<g class="kept" data-mat={onMat} transform={art.kept} aria-hidden="true">
					<path class="shade" d={art.letter.shade} />
					<path class="sheet" d={art.letter.body} />
					<path class="kraft" d={art.letter.stamp} />
					<path class="hatch" d={art.letter.stampTone} />
					<path class="mark" d={art.letter.mark} />
					<path class="ink" d={art.letter.ink + art.letter.postmark} />
					<text class="number" x={art.letter.number[0]} y={art.letter.number[1]}>{onMat}</text>
				</g>
			} @pending {
				<g aria-hidden="true" />
			}
			<g el={older} class="flyer" style={'offset-path: path("' + art.journeys.first[firstRoad].path + '")'} aria-hidden="true">
				<g el={olderSize} class="size">
					<path class="sheet" d={art.letter.body} />
					<path class="kraft" d={art.letter.stamp} />
					<path class="ink" d={art.letter.ink + art.letter.postmark} />
					<text class="number" x={art.letter.number[0]} y={art.letter.number[1]}>{round * 2 - 1}</text>
					<g el={stamp} class="returned">
						<path class="stamped" d={art.returned.ink} />
						<text class="stamped words" x={art.returned.lines[0][0]} y={art.returned.lines[0][1]}>RETURN TO</text>
						<text class="stamped words" x={art.returned.lines[1][0]} y={art.returned.lines[1][1]}>SENDER</text>
					</g>
				</g>
			</g>
			<g el={newer} class="flyer" style={'offset-path: path("' + art.journeys.second[secondRoad].path + '")'} aria-hidden="true">
				<g el={newerSize} class="size">
					<path class="sheet" d={art.letter.body} />
					<path class="kraft" d={art.letter.stamp} />
					<path class="ink" d={art.letter.ink + art.letter.postmark} />
					<text class="number" x={art.letter.number[0]} y={art.letter.number[1]}>{round * 2}</text>
				</g>
			</g>
		</svg>
		<button class="post-box" type="button" style={art.post} aria-label="Post both letters" aria-disabled={busy ? 'true' : 'false'} onClick={postBoth} />
		<button
			class="waiting"
			type="button"
			data-which="first"
			style={art.pads.first[firstRoad]}
			aria-label={'Letter ' + (round * 2 + 1) + ', going by the ' + firstRoad + ' road. Drag it, or use the up and down arrows, to change road.'}
			onPointerDown={grab}
			onPointerMove={drag}
			onPointerCancel={letGo}
			onClick={drop}
			onKeyDown={steer}
		>
			<svg viewBox={art.box} aria-hidden="true">
				<path class="sheet" d={art.letter.body} />
				<path class="kraft" d={art.letter.stamp} />
				<path class="press" d={art.letter.mark} />
				<path class="ink" d={art.letter.ink + art.letter.postmark} />
				<text class="number" x={art.letter.number[0]} y={art.letter.number[1]}>{round * 2 + 1}</text>
			</svg>
		</button>
		<button
			class="waiting"
			type="button"
			data-which="second"
			style={art.pads.second[secondRoad]}
			aria-label={'Letter ' + (round * 2 + 2) + ', going by the ' + secondRoad + ' road. Drag it, or use the up and down arrows, to change road.'}
			onPointerDown={grab}
			onPointerMove={drag}
			onPointerCancel={letGo}
			onClick={drop}
			onKeyDown={steer}
		>
			<svg viewBox={art.box} aria-hidden="true">
				<path class="sheet" d={art.letter.body} />
				<path class="kraft" d={art.letter.stamp} />
				<path class="press" d={art.letter.mark} />
				<path class="ink" d={art.letter.ink + art.letter.postmark} />
				<text class="number" x={art.letter.number[0]} y={art.letter.number[1]}>{round * 2 + 2}</text>
			</svg>
		</button>
		<figcaption class="sr">
			An ink drawing seen from above: a street with a pink post box, a short road straight to a front door and a long road round a little green, then the door with its letterbox and a doormat
			inside. Two letters with big round postmarks wait at the post box, the older number first. Drag a letter, or press it, to move it to the other road, then press the post box to post both,
			the older one first. Whichever letter arrives first, the mat keeps the newer postmark; the older letter is stamped Return to sender and goes back to the post box. Escape clears the mat.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.postmark {
				position: relative;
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

			.sheet {
				fill: var(--figure-sheet);
			}

			.kraft {
				fill: var(--figure-kraft);
			}

			.floor {
				fill: color-mix(in oklch, var(--figure-kraft) 35%, transparent);
			}

			.green {
				fill: color-mix(in oklch, var(--figure-ok) 14%, transparent);
			}

			.box {
				fill: var(--figure-sheet);
			}

			.slot {
				fill: var(--ink);
			}

			.hatch,
			.shade,
			.rule,
			.dash {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				stroke: var(--figure-hatch);
				opacity: 0.75;
			}

			.rule {
				stroke-width: 0.5;
				opacity: 0.4;
			}

			.dash {
				stroke-width: 0.8;
				stroke-dasharray: 4 5;
				opacity: 0.5;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.4;
				stroke-dasharray: 1.2 1.8;
			}

			.number {
				fill: var(--ink);
				font: 700 13px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				dominant-baseline: central;
			}

			.mark {
				fill: var(--yellow);
				opacity: 0.85;
				mix-blend-mode: multiply;
			}

			.press {
				fill: var(--pink);
				opacity: 0.7;
				mix-blend-mode: multiply;
			}

			.kept[data-mat='0'] {
				display: none;
			}

			.kept[aria-busy='true'] {
				opacity: 0.6;
			}

			.flyer {
				opacity: 0;
				pointer-events: none;
				offset-rotate: 0deg;
			}

			.returned {
				opacity: 0;
				transform-box: fill-box;
				transform-origin: center;
				rotate: -8deg;
			}

			.stamped {
				fill: var(--figure-error);
			}

			.words {
				font: 800 9px 'Shantell Sans', system-ui, sans-serif;
				letter-spacing: 0.06em;
				text-anchor: middle;
				dominant-baseline: central;
			}

			.post-box,
			.waiting {
				position: absolute;
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.post-box {
				border-radius: 50%;
			}

			.waiting {
				display: grid;
				border-radius: 6px;
				cursor: grab;
				touch-action: none;
			}

			.waiting svg {
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.postmark[data-held='first'] .waiting[data-which='first'],
			.postmark[data-held='second'] .waiting[data-which='second'] {
				z-index: 1;
				translate: 0 var(--dy);
				cursor: grabbing;
				transition: none;
			}

			.post-box:focus-visible,
			.waiting:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			.postmark[data-busy='yes'] .waiting {
				visibility: hidden;
			}

			.postmark[data-busy='yes'] .post-box {
				cursor: default;
			}

			.on-box {
				fill: var(--ink);
			}

			html.dark .on-box,
			html.dark .kept .number,
			html.dark .waiting .number {
				fill: var(--on-accent);
			}

			html.dark .mark,
			html.dark .press {
				mix-blend-mode: normal;
				opacity: 1;
			}

			html.dark .mark {
				fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
			}

			html.dark .press {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			@media (prefers-reduced-motion: no-preference) {
				.waiting {
					transition: top 180ms ease-out;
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
