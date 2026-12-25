// Two towns each with a 12 Elm Street. Turn the letter over to read its postcode, then post it in either town: it reaches only the house whose postcode matches. The postcode is the class each file adds.
import { state } from '@markless/core';
import { describe, flip, HOME, onward, postIn, townOf, visit, type Side, type Spot, type Town } from './model.ts';
import { art } from './elm-street.art.ts';

const sender = townOf(HOME);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function ElmStreetAnatomy() @{
	let spot = state<Spot>('desk');
	let side = state<Side>('front');
	let seen = state<Town[]>([]);
	let said = state('');

	function post(town: Town) {
		seen = visit(seen, town);
		spot = still() ? onward(postIn(town)) : postIn(town);
		said = describe(spot, side);
	}

	function pickUp() {
		if (spot === 'desk') side = flip(side);
		spot = 'desk';
		said = describe(spot, side);
	}

	<figure
		class="anatomy elm"
		data-spot={spot}
		data-side={side}
		data-seen={seen.join(' ')}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			spot = 'desk';
			side = 'front';
			seen = [];
			said = 'Back as it started: the letter is on the map, front up.';
		}}
	>
		<div class="scene">
			<svg class="art" viewBox={art.box} aria-hidden="true">
				<path class="sheet" d={art.map.paper} />
				<path class="pencil" d={art.map.folds} />
				<path class="sheet" d={art.map.water} />
				<path class="hatch" d={art.map.tone} />
				<path class="sheet" d={art.map.road} />
				<path class="field" d={art.map.fields} />
				<path class="hatch" d={art.map.furrows} />
				<path class="ink" d={art.map.fieldInk} />
				<path class="ink" d={art.map.ink} />
				<path class="ink" d={art.map.dark} />
				<text class="north" x={art.map.north[0]} y={art.map.north[1]}>N</text>
				@for (const town of art.towns; key town.id) {
					<g class="town" data-id={town.id}>
						<path class="road" d={town.street} />
						<path class="shade" d={town.postbox.shadow} />
						<path class="sheet" d={town.fill} />
						<path class="roof" d={town.roofs} />
						<path class="paint" d={town.paint} />
						<path class="hatch" d={town.tone} />
						<path class="ink" d={town.dark} />
						<path class="ink" d={town.ink} />
						<path class="ink twelve" d={town.twelve} />
						<path class="tag" d={town.tag} />
						<path class="tag-ink" d={town.tagInk} />
					</g>
				}
			</svg>

			@for (const town of art.towns; key town.id) {
				<div class="labels" data-id={town.id}>
					<code class="board" style={town.boardAt}>{town.file}</code>
					<code class="postcode" style={town.tagAt}>{town.scope}</code>
					<b class="number" style={town.numbers[0].at}>{town.numbers[0].n}</b>
					<b class="number twelve" style={town.numbers[1].at}>{town.numbers[1].n}</b>
					<b class="number" style={town.numbers[2].at}>{town.numbers[2].n}</b>
					<button
						class="postbox"
						type="button"
						style={town.postbox.at}
						aria-label={'Post the letter in the postbox in ' + town.file}
						onClick={() => post(town.id)}
					>
						<svg viewBox={town.postbox.view} aria-hidden="true">
							<path class="press" d={town.postbox.fill} />
							<path class="hatch" d={town.postbox.tone} />
							<path class="ink" d={town.postbox.dark} />
							<path class="ink" d={town.postbox.ink} />
						</svg>
					</button>
				</div>
			}

			<button
				class="letter"
				type="button"
				style={art.letter.at + ';' + art.stops}
				aria-label={'The letter to 12 Elm Street, ' + side + ' up. Press to turn it over.'}
				onClick={pickUp}
				onTransitionEnd={(event) => {
					if (event.target !== event.currentTarget) return;
					if (event.propertyName !== 'translate') return;
					spot = onward(spot);
					said = describe(spot, side);
				}}
			>
				<span class="card">
					<span class="face front">
						<svg viewBox={art.letter.view} aria-hidden="true">
							<path class="sheet" d={art.letter.paper} />
							<path class="press" d={art.letter.stamp} />
							<path class="ink" d={art.letter.front} />
						</svg>
						<span class="address" style={art.letter.addressAt}>12 Elm Street</span>
						<code class="class" style={art.letter.houseAt}>.house</code>
					</span>
					<span class="face back">
						<svg viewBox={art.letter.view} aria-hidden="true">
							<path class="sheet" d={art.letter.paper} />
							<path class="hatch" d={art.letter.backTone} />
							<path class="ink" d={art.letter.back} />
							<path class="press" d={art.letter.seal} />
							<path class="ink" d={art.letter.sealInk} />
						</svg>
						<code class="from" style={art.letter.fromAt}>{sender.file}</code>
						<code class="code" style={art.letter.codeAt}>{sender.scope}</code>
					</span>
				</span>
				<span class="returned">
					<svg viewBox={art.letter.view} aria-hidden="true">
						<path class="stamp" d={art.letter.returned} />
					</svg>
					<span style={art.letter.returnAt}>
						No such address
						<br />
						in this postcode
					</span>
				</span>
			</button>
		</div>
		<figcaption class="sr">
			An ink map of two towns, Oakby and Fenwick, split by a river. Each town has a signpost naming its file, oakby.tsrx or fenwick.tsrx, a pillar box, and houses 10, 12 and 14 on Elm Street. A letter on the map is addressed to 12 Elm Street. Press the letter to turn it over and read its postcode, and press a postbox to post it in that town. It reaches 12 Elm Street in Oakby, whose postcode matches; posted in Fenwick, it comes back marked no such address in this postcode.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.elm {
				margin: var(--space-m) 0;
			}

			.scene {
				position: relative;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
			}

			.art {
				display: block;
				width: 100%;
				height: auto;
			}

			.ink {
				fill: var(--ink);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.road {
				fill: var(--raised);
			}

			.field {
				fill: var(--raised);
			}

			.roof {
				fill: var(--figure-kraft);
			}

			.tag {
				fill: var(--figure-sheet);
			}

			.press {
				fill: color-mix(in oklch, var(--pink) 75%, var(--cream));
			}

			.paint {
				fill: color-mix(in oklch, var(--yellow) 80%, var(--cream));
				opacity: 0;
			}

			.stamp {
				fill: var(--figure-error);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.5;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.shade {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.5;
				stroke-linecap: round;
				opacity: 0.7;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.5;
				stroke-dasharray: 2 3;
			}

			.north {
				fill: var(--ink);
				font: 700 12px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.tag,
			.tag-ink {
				opacity: 0;
			}

			.tag-ink {
				fill: var(--ink);
			}

			.elm code {
				padding: 0;
				border: 0;
				background: none;
			}

			.labels > :not(button),
			.face > :not(svg),
			.returned span {
				position: absolute;
				display: grid;
				place-items: center;
				margin: 0;
				color: var(--ink);
				line-height: 1.1;
				text-align: center;
				white-space: nowrap;
				pointer-events: none;
			}

			.board {
				font: 700 clamp(11px, 3cqi, 20px) var(--font-mono);
			}

			.labels .postcode {
				font: 700 clamp(10px, 2.6cqi, 17px) var(--font-mono);
				clip-path: inset(0 100% 0 0);
			}

			.number {
				font: 700 clamp(8px, 1.8cqi, 12px) 'Shantell Sans', system-ui, sans-serif;
				color: var(--figure-sheet);
			}

			.number.twelve {
				font-size: clamp(10px, 2.4cqi, 16px);
			}

			.elm[data-spot='oakby-house'] [data-id='oakby'] .paint,
			.elm[data-seen~='oakby'] [data-id='oakby'] :is(.tag, .tag-ink),
			.elm[data-seen~='fenwick'] [data-id='fenwick'] :is(.tag, .tag-ink) {
				opacity: 1;
			}

			html.dark .elm[data-spot='oakby-house'] [data-id='oakby'] .twelve {
				fill: var(--on-accent);
			}

			.elm[data-seen~='oakby'] [data-id='oakby'] .postcode,
			.elm[data-seen~='fenwick'] [data-id='fenwick'] .postcode {
				clip-path: inset(0 0 0 0);
			}

			.postbox,
			.letter {
				position: absolute;
				padding: 0;
				border: 0;
				background: none;
				color: var(--ink);
				cursor: pointer;
				touch-action: manipulation;
			}

			.postbox svg,
			.face svg,
			.returned svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.postbox:focus-visible,
			.letter:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
				border-radius: 8px;
			}

			.letter {
				z-index: 1;
			}

			.elm[data-spot='oakby-box'] .letter {
				translate: var(--oakby-box);
				scale: 0.2;
			}

			.elm[data-spot='fenwick-box'] .letter {
				translate: var(--fenwick-box);
				scale: 0.2;
			}

			.elm[data-spot='oakby-house'] .letter {
				translate: var(--oakby-house);
				scale: 0.16;
			}

			.card,
			.face {
				position: absolute;
				inset: 0;
			}

			.card {
				transform-style: preserve-3d;
			}

			.face {
				backface-visibility: hidden;
			}

			.face.back,
			.elm[data-side='back'] .card {
				rotate: y 180deg;
			}

			.address {
				font: 700 clamp(11px, 3.1cqi, 22px) 'Shantell Sans', system-ui, sans-serif;
			}

			.class,
			.from {
				font: 600 clamp(10px, 2.4cqi, 16px) var(--font-mono);
			}

			.from {
				justify-items: start;
				opacity: 0.75;
			}

			.code {
				font: 700 clamp(11px, 2.8cqi, 19px) var(--font-mono);
			}

			.returned {
				position: absolute;
				inset: 0;
				rotate: -4deg;
				opacity: 0;
				pointer-events: none;
			}

			.elm[data-spot='returned'] .returned {
				opacity: 1;
			}

			.returned span {
				color: var(--figure-error);
				font: 700 clamp(9.5px, 2.5cqi, 17px) 'Shantell Sans', system-ui, sans-serif;
			}

			@media (prefers-reduced-motion: no-preference) {
				.letter {
					transition:
						translate 200ms ease-in-out,
						scale 200ms ease-in-out;
				}

				.card {
					transition: rotate 180ms ease-out;
				}

				.paint,
				.tag,
				.tag-ink {
					transition: opacity 160ms ease-out;
				}

				.postcode {
					transition: clip-path 220ms ease-out;
				}

				.elm[data-spot='returned'] .returned {
					animation: elm-street-stamp 200ms ease-out;
				}
			}

			@keyframes elm-street-stamp {
				from {
					opacity: 0;
					scale: 1.6;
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
