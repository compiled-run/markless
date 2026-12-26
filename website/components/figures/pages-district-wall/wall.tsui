import { computed, state } from '@markless/core';
import * as district from '../pages-district-shared/district.ts';
import * as maps from '../pages-district-shared/maps.ts';
import { art } from './atlas.art.ts';
import INK from './atlas.ink.svg?url';

const START = '12';

export default function DistrictWall() @{
	let page = state(district.visit(district.addressOf(START)));
	let beat = state('rest');
	const heading = computed(() => district.heading(page));
	const said = computed(() => district.said(page));
	const picture = computed(() => page.trade ? 'background-image: url(/examples/ink/pages-district-trade-' + page.number + '.light.svg)' : '');

	function open(to: string) {
		if (to === page.number) return;
		page = district.visit(district.addressOf(to));
		beat = (beat.startsWith('a') ? 'b-' : 'a-') + page.status;
	}

	<figure
		class="anatomy pages-run district-wall"
		data-status={page.status}
		data-beat={beat}
		onKeyDown={(event) => {
			if (event.key === 'Escape') {
				open(START);
				return;
			}
			if (event.key !== 'ArrowRight' && event.key !== 'ArrowDown' && event.key !== 'ArrowLeft' && event.key !== 'ArrowUp') return;
			event.preventDefault();
			if (!(event.target instanceof HTMLElement) || !(event.currentTarget instanceof HTMLElement)) return;
			const from = event.target.dataset.n;
			if (!from) return;
			const by = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
			event.currentTarget.querySelector<HTMLElement>(`[data-n="${maps.nextNumber(from, by)}"]`)?.focus();
		}}
	>
		<div class="map" onPointerMove={(event) => {
			if (event.buttons !== 1 || event.pointerType === 'touch' || !(event.target instanceof HTMLButtonElement)) return;
			const to = event.target.dataset.n;
			if (to && to !== page.number) open(to);
		}}>
			<svg class="sea" viewBox="0 0 600 450" aria-hidden="true">
				<use href={INK + art.water.waves} opacity=".6" />
				<use href={INK + art.water.rose} />
				<use href={INK + art.water.needle} fill="var(--highlight)" />
				<text x="550" y="60" text-anchor="middle">N</text>
				<use class="tide" href={INK + art.coast} />
				<use href={INK + art.coast} fill="var(--cream)" />
				<use class="hatch" href={INK + art.patch} />
			</svg>
			@for (const place of maps.PLACES; key place.number) {
				<button
					class="place"
					type="button"
					style={place.area}
					data-n={place.number}
					aria-pressed={place.number === page.number ? 'true' : 'false'}
					aria-label={'District ' + place.number}
					onClick={() => open(place.number)}
				>
					<span class="dot">
						<svg viewBox="0 0 50 50" aria-hidden="true">
							<use class="spot" href={INK + art.spot} />
							<use href={INK + art.ring} />
						</svg>
						{place.number}
					</span>
				</button>
			}
			<svg class="terrain" viewBox="0 0 600 450" aria-hidden="true">
				<use href={INK + art.borders} />
				<use href={INK + art.shore} />
				<use href={INK + art.woods.trees} fill="var(--pine)" />
				<use href={INK + art.woods.ink} />
				<use href={INK + art.hills.peaks} fill="var(--ridge)" />
				<use href={INK + art.hills.snow} fill="var(--cream)" />
				<use href={INK + art.hills.ridges} />
				<use class="hatch" href={INK + art.hills.shade} />
			</svg>
			<i class="capitol" style={maps.CAPITOL_STYLE} />
			<button
				type="button"
				class="blank"
				style={maps.BLANK_STYLE}
				data-n="13"
				aria-pressed={page.number === '13' ? 'true' : 'false'}
				aria-label="Unnumbered patch"
				onClick={() => open('13')}
			>
				<svg viewBox="0 0 92 52" aria-hidden="true">
					<use class="slip" href={INK + art.slip} />
					<use href={INK + art.slipInk} />
					<use class="hatch" href={INK + art.scribble} />
				</svg>
				?
			</button>
		</div>
		<div class="card">
			<svg class="frame" viewBox="0 0 560 159" preserveAspectRatio="none" aria-hidden="true">
				<use href={INK + art.screen} fill="var(--figure-sheet)" />
				<use href={INK + art.edge} />
			</svg>
			<div class="bar">
				<svg class="dots" viewBox="0 0 38 12" aria-hidden="true">
					<use href={INK + art.dots} />
				</svg>
				<p class="address"><span>capitol.example</span>{page.address}</p>
				<p class="status">{page.status}<span>{page.trade ? ' OK' : ' Not found'}</span></p>
				<svg class="rule" viewBox="0 0 560 6" preserveAspectRatio="none" aria-hidden="true">
					<use href={INK + art.rule} />
				</svg>
			</div>
			<div class="page">
				<div class="copy">
					<p class="heading">{heading}</p>
					<p class="line">{page.trade ? page.line : 'The Capitol recognises twelve districts.'}</p>
				</div>
				<div class="stamp">
					<svg viewBox="0 0 104 104" aria-hidden="true">
						<use href={INK + art.stamp.paper} fill="var(--cream)" />
						<use class="field" href={INK + art.stamp.picture} />
						<use href={INK + art.stamp.edge} />
						@for (const mark of art.stamp.redact; key mark) {
							<use class="redaction" href={INK + mark} />
						}
					</svg>
					<i class="picture" style={picture} />
					<span class="trade">{page.trade || '?'}</span>
				</div>
			</div>
		</div>
		<figcaption class="sr">
			Choose a district with the mouse, touch or the arrow keys and Enter. The window shows its address and response.
			The patch marked with a question mark opens District 13. The same page returns 404. Escape returns to District 12.
		</figcaption>
		<p class="sr" aria-live="polite" aria-atomic="true">{said}</p>
		<style>
			.district-wall {
				--aqua: color-mix(in oklch, var(--green-soft) 65%, var(--purple));
				--sky: color-mix(in oklch, var(--green-soft) 42%, var(--purple));
				--pine: color-mix(in srgb, var(--green-soft) 52%, var(--on-accent));
				--ridge: color-mix(in srgb, var(--sky) 40%, var(--cream));
				--error: color-mix(in srgb, var(--figure-error) 82%, var(--ink));
				margin: var(--space-m) auto;
				padding-bottom: 5px;
				max-width: 600px;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
			}
			p, span, button, text {
				margin: 0;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				line-height: 1.2;
			}
			svg {
				display: block;
				fill: var(--ink);
				pointer-events: none;
			}
			.map {
				--u: 0.5cqw;
				position: relative;
				aspect-ratio: 4 / 3;
				margin-top: -5%;
			}
			.sea, .terrain, .frame, button svg, .stamp svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}
			.terrain, button svg, .stamp svg {
				fill: var(--on-accent);
			}
			.sea text {
				font-size: 17px;
				font-weight: 800;
			}
			.tide {
				fill: none;
				stroke: var(--sky);
				stroke-width: 14;
				stroke-linejoin: round;
				opacity: .35;
			}
			.hatch {
				fill: none;
				stroke: var(--on-accent);
				stroke-width: 1.1;
				stroke-linecap: round;
			}
			.capitol, .dot, .blank {
				position: absolute;
				left: calc(var(--x) * var(--u));
				top: calc(var(--y) * var(--u));
				translate: -50% -50%;
			}
			.capitol {
				width: 9%;
				aspect-ratio: 40 / 36;
				background: url(/examples/ink/pages-district-capitol.light.svg) center / contain no-repeat;
				pointer-events: none;
			}
			button {
				padding: 0;
				border: 0;
				font-weight: 800;
				color: var(--on-accent);
				background: transparent;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}
			.place {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				--land: color-mix(in srgb, var(--green-soft) 62%, var(--cream));
				background: var(--land);
			}
			.place:is([data-n="7"], [data-n="9"]) {
				--land: color-mix(in srgb, var(--sky) 61%, var(--cream));
			}
			.place[data-n="1"] {
				--land: color-mix(in srgb, var(--aqua) 58%, var(--cream));
			}
			.place:is([data-n="3"], [data-n="8"]) {
				--land: color-mix(in srgb, var(--pink) 42%, var(--cream));
			}
			.place:is([data-n="4"], [data-n="10"]) {
				--land: color-mix(in srgb, var(--purple) 40%, var(--cream));
			}
			.place:is([data-n="6"], [data-n="12"]) {
				--land: color-mix(in srgb, var(--marker) 48%, var(--cream));
			}
			.place[aria-pressed="true"] {
				background: var(--yellow);
			}
			.dot {
				display: grid;
				place-items: center;
				width: 8.35%;
				aspect-ratio: 1;
				font-size: max(14px, 4.05cqw);
				pointer-events: none;
				isolation: isolate;
			}
			.dot svg, .blank svg {
				z-index: -1;
			}
			.dot svg {
				visibility: hidden;
			}
			.spot, .slip {
				fill: var(--cream);
			}
			.place[aria-pressed="true"] .dot {
				color: var(--yellow);
			}
			.place[aria-pressed="true"] .spot {
				fill: var(--on-accent);
			}
			.place[aria-pressed="true"] svg, .place:focus-visible svg {
				visibility: visible;
			}
			.blank {
				width: 16.5%;
				aspect-ratio: 92 / 52;
				rotate: -12deg;
				translate: -48% -70%;
				font-size: max(15px, 5cqw);
				isolation: isolate;
			}
			.blank[aria-pressed="true"] .slip {
				fill: var(--yellow);
			}
			@media (hover: hover) {
				.place:hover svg {
					visibility: visible;
				}
				.blank[aria-pressed="false"]:hover .slip {
					fill: var(--ridge);
				}
			}
			.place:focus-visible {
				outline: none;
			}
			.place:focus-visible .dot, .blank:focus-visible {
				outline: 2px dashed var(--on-accent);
				outline-offset: 1px;
				border-radius: 50%;
			}
			.blank:focus-visible {
				outline-color: var(--ink);
				border-radius: 5px;
			}
			.card {
				--gutter: max(12px, 4cqw);
				position: relative;
				margin: 2% 1% 0;
				color: var(--ink);
				isolation: isolate;
			}
			.frame, .stamp svg {
				z-index: -1;
			}
			.bar, .page {
				position: relative;
				display: flex;
				align-items: center;
				padding-inline: var(--gutter);
			}
			.bar {
				gap: 2.8cqw;
				min-height: max(36px, 7.6cqw);
			}
			.dots {
				width: 7%;
				flex-shrink: 0;
			}
			.address, .status {
				font-size: max(12px, 2.85cqw);
				font-weight: 700;
				white-space: nowrap;
			}
			.address span {
				color: color-mix(in srgb, var(--ink) 76%, var(--figure-sheet));
				font-weight: 500;
			}
			.status {
				margin-left: auto;
				color: var(--figure-ok);
				font-weight: 800;
			}
			.status span {
				white-space: pre;
			}
			[data-status="404"] .status {
				color: var(--error);
			}
			.rule {
				position: absolute;
				left: 0;
				bottom: -3px;
				width: 100%;
				height: 6px;
			}
			.page {
				justify-content: space-between;
				gap: var(--gutter);
				min-height: max(86px, 20cqw);
				padding-block: max(10px, 2.4cqw);
			}
			.heading {
				font-weight: 750;
				font-size: max(19px, 5.2cqw);
				text-wrap: balance;
			}
			.line {
				margin-top: max(5px, 1cqw);
				font-size: max(14px, 3.1cqw);
				line-height: 1.35;
				text-wrap: pretty;
			}
			.stamp {
				position: relative;
				flex: 0 0 max(86px, 17cqw);
				aspect-ratio: 1;
				isolation: isolate;
				rotate: 6deg;
				margin-right: 1.5%;
				color: var(--on-accent);
			}
			.field {
				fill: var(--ridge);
			}
			.picture {
				position: absolute;
				inset: 4% 12% 28%;
				background: 50% 50% / contain no-repeat;
			}
			.trade {
				position: absolute;
				inset: 69% 0 5%;
				display: grid;
				place-items: center;
				font-size: max(10px, 2.1cqw);
				font-weight: 700;
				white-space: nowrap;
			}
			.redaction {
				display: none;
				transform-box: fill-box;
				transform-origin: left center;
			}
			[data-status="404"] .redaction {
				display: inline;
			}
			[data-status="404"] .field {
				fill: color-mix(in srgb, var(--figure-error) 30%, var(--cream));
			}
			@container (width < 420px) {
				.status span { display: none; }
				[data-status="404"] .heading { font-size: 17px; }
			}
			@container (width < 316px) {
				.address span, .dots { display: none; }
				.stamp { margin-right: 0; }
				.dot { font-size: max(11px, 4.6cqw); }
				.page { gap: 6px; }
			}
			@media (prefers-reduced-motion: no-preference) {
				[data-beat^="a"] .redaction { animation: redact-a 180ms ease-out both; }
				[data-beat^="b"] .redaction { animation: redact-b 180ms ease-out both; }
				.stamp .redaction:nth-last-child(2) { animation-delay: 90ms; }
				.stamp .redaction:last-child { animation-delay: 180ms; }
			}
			@keyframes redact-a {
				from { scale: 0 1; }
			}
			@keyframes redact-b {
				from { scale: 0 1; }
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
