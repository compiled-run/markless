// Two windows of one site over one time slider for the first half-second after a reload: the storage() side is night at every moment, the other is day until it snaps.
import { state, storage } from '@markless/core';
import { flashes, flip, said } from '../storage-flash-kit/model.ts';
import { END, SNAP, clampTime, phaseAt, sayAt, saySaved } from './model.ts';
import { art } from './slow-v4.art.ts';

export default function FlashSlow() @{
	let mode = storage('shown3-slow', 'night');
	let t = state(0);
	let since = state(0);
	let heard = state('');

	const play = (event: MouseEvent) => {
		const button = event.currentTarget;
		if (button instanceof HTMLElement) button.focus();
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			t = t === 0 ? SNAP : t === SNAP ? END : 0;
			heard = sayAt(t, mode);
			return;
		}
		if (t >= END) t = 0;
		since = event.timeStamp - t;
		heard = flashes(mode) ? 'Playing the first half-second after a reload at real speed.' : said.reloaded(mode);
	};
	const tick = (event: AnimationEvent) => {
		if (since === 0) return;
		const now = Math.min(END, Math.round(event.timeStamp - since));
		if (now < END) {
			t = now;
			return;
		}
		t = END;
		since = 0;
		heard = sayAt(END, mode);
	};
	const seek = (event: PointerEvent) => {
		const track = event.currentTarget;
		if (!(track instanceof HTMLElement)) return;
		const box = track.getBoundingClientRect();
		since = 0;
		t = clampTime(((event.clientX - box.left) / box.width) * END);
	};
	const toggle = () => {
		mode = flip(mode);
		heard = saySaved(mode);
	};

	<figure class="anatomy flash-slow">
		<svg viewBox={art.view} aria-hidden="true">
			<g class="window usual" data-phase={phaseAt(t)}>
				<path class="cast" d={art.right.frame.cast} />
				<path class="frame" d={art.right.frame.fill} />
				<g class="look night">
					<path class="bg" d={art.right.page.bg} />
					<path class="sky" d={art.right.page.nightSky.fill} />
					<path class="sky" d={art.right.page.stars} />
					<g class="content">
						<path class="mark" d={art.right.page.ink} />
						<path class="mark" d={art.right.page.nightSky.ink} />
						<path class="icon" d={art.right.page.nightIcon.fill} />
						<path class="mark" d={art.right.page.nightIcon.ink} />
					</g>
				</g>
				<g class="look day">
					<path class="bg" d={art.right.page.bg} />
					<path class="hills" d={art.right.page.hills} />
					<path class="sky" d={art.right.page.daySky.fill} />
					<g class="content">
						<path class="mark" d={art.right.page.ink} />
						<path class="mark" d={art.right.page.daySky.ink} />
						<path class="icon" d={art.right.page.dayIcon.fill} />
						<path class="mark" d={art.right.page.dayIcon.ink} />
					</g>
				</g>
				<path class="ink" d={art.right.frame.ink} />
				<text class="label" x={art.right.label[0]} y={art.right.label[1]}>read after the page shows</text>
			</g>


			<g class="clock" style={'--t:' + t}>
				<path class="ink" d={art.track.rail} />
				<path class="ink" d={art.track.ticks} />
				<path class="snap" d={art.track.snap} />
				@for (const tick of art.track.labels; key tick.i) {
					<text class="tick" x={tick.x} y={art.track.labelY}>{tick.text}</text>
				}
				<g class="slide">
					<path class="track" d={art.track.knob.fill} />
					<path class="ink-on" d={art.track.knob.ink} />
					<text class="value" x={art.track.value[0]} y={art.track.value[1]}>{t + ' ms'}</text>
				</g>
			</g>

			<g class="switch">
				<path class="track" d={art.toggle.fill} />
				<path class="ink-on" d={art.toggle.ink} />
				<path class="ghost" d={art.toggle.ghostSun.ink} />
				<path class="ghost" d={art.toggle.ghostMoon.fill} />
				<g class="knob knob-day">
					<path class="knob-fill" d={art.toggle.dayKnob.fill} />
					<path class="ink-on" d={art.toggle.dayKnob.ink} />
					<path class="sun" d={art.toggle.sun.fill} />
					<path class="ink-on" d={art.toggle.sun.ink} />
				</g>
				<g class="knob knob-night">
					<path class="knob-fill" d={art.toggle.nightKnob.fill} />
					<path class="ink-on" d={art.toggle.nightKnob.ink} />
					<path class="sun" d={art.toggle.moon.fill} />
					<path class="ink-on" d={art.toggle.moon.ink} />
				</g>
			</g>
			<text class="readout" data-saved={mode} x={art.readout[0]} y={art.readout[1]}>{'saved: ' + mode}</text>

			<g class="btn">
				<path class="side" d={art.play.side} />
				<path class="hatching" d={art.play.sideHatch} />
				<path class="ink-on" d={art.play.sideInk} />
				<g class="face">
					<path class="track" d={art.play.fill} />
					<path class="ink-on" d={art.play.ink} />
					<path class="ink-on" d={art.play.glyph} />
					<text class="word" x={art.play.word[0]} y={art.play.word[1]}>{t >= END ? 'Replay' : 'Play'}</text>
				</g>
			</g>
		</svg>
		<svg class="steady" viewBox={art.view} aria-hidden="true">
			<g class="window ahead">
				<path class="cast" d={art.left.frame.cast} />
				<path class="frame" d={art.left.frame.fill} />
				<g class="look night">
					<path class="bg" d={art.left.page.bg} />
					<path class="sky" d={art.left.page.nightSky.fill} />
					<path class="sky" d={art.left.page.stars} />
					<g class="content">
						<path class="mark" d={art.left.page.ink} />
						<path class="mark" d={art.left.page.nightSky.ink} />
						<path class="icon" d={art.left.page.nightIcon.fill} />
						<path class="mark" d={art.left.page.nightIcon.ink} />
					</g>
				</g>
				<g class="look day">
					<path class="bg" d={art.left.page.bg} />
					<path class="hills" d={art.left.page.hills} />
					<path class="sky" d={art.left.page.daySky.fill} />
					<g class="content">
						<path class="mark" d={art.left.page.ink} />
						<path class="mark" d={art.left.page.daySky.ink} />
						<path class="icon" d={art.left.page.dayIcon.fill} />
						<path class="mark" d={art.left.page.dayIcon.ink} />
					</g>
				</g>
				<path class="ink" d={art.left.frame.ink} />
				<text class="code" x={art.left.label[0]} y={art.left.label[1]}>storage('mode', 'day')</text>
			</g>
		</svg>

		<button
			class="hit hit-play"
			type="button"
			aria-label={t >= END ? 'Replay the first half-second after a reload' : 'Play the first half-second after a reload'}
			style={'left:' + art.play.spot.left + '%;top:' + art.play.spot.top + '%;width:' + art.play.spot.width + '%;height:' + art.play.spot.height + '%'}
			onClick={play}
		/>
		<div
			class="hit hit-time"
			role="slider"
			tabindex="0"
			aria-label="Time since the reload"
			aria-valuemin="0"
			aria-valuemax={String(END)}
			aria-valuenow={String(t)}
			aria-valuetext={t + ' milliseconds'}
			style={'left:' + art.track.spot.left + '%;top:' + art.track.spot.top + '%;width:' + art.track.spot.width + '%;height:' + art.track.spot.height + '%'}
			onPointerDown={(event) => {
				const track = event.currentTarget;
				if (track instanceof HTMLElement) track.setPointerCapture(event.pointerId);
				seek(event);
			}}
			onPointerMove={(event) => {
				const track = event.currentTarget;
				if (!(track instanceof HTMLElement) || !track.hasPointerCapture(event.pointerId)) return;
				seek(event);
			}}
			onPointerUp={() => {
				heard = sayAt(t, mode);
			}}
			onKeyDown={(event) => {
				if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown' && event.key !== 'Home' && event.key !== 'End' && event.key !== 'PageUp' && event.key !== 'PageDown') return;
				event.preventDefault();
				const by = event.key === 'PageUp' ? 100 : event.key === 'PageDown' ? -100 : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 10 : -10;
				since = 0;
				t = event.key === 'Home' ? 0 : event.key === 'End' ? END : clampTime(t + by);
				heard = sayAt(t, mode);
			}}
		/>
		<button
			class="hit hit-switch"
			type="button"
			role="switch"
			aria-checked={mode === 'night' ? 'true' : 'false'}
			aria-label="Night mode"
			style={'left:' + art.toggle.spot.left + '%;top:' + art.toggle.spot.top + '%;width:' + art.toggle.spot.width + '%;height:' + art.toggle.spot.height + '%'}
			onClick={toggle}
		/>

		<figcaption class="sr">
			Two browser windows show the same small site. The left one reads its theme with storage('mode', 'day'); the right one reads it after the page shows. Under them, a time slider covers the first 500 milliseconds after a reload, with a Play button that runs it at real speed. A sun and moon switch saves the theme.
		</figcaption>
		<span class="sr ticker" data-on={since === 0 ? 'no' : 'yes'} onAnimationStart={tick} onAnimationIteration={tick} />
		<p class="sr" aria-live="polite">{heard}</p>
		<style>
			.flash-slow {
				position: relative;
				margin: var(--space-m) 0;
				user-select: none;
				-webkit-user-select: none;
			}

			svg {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.steady {
				position: absolute;
				top: 0;
				left: 0;
				pointer-events: none;
				will-change: transform;
			}

			.hit {
				position: absolute;
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				border-radius: 18px;
			}

			.hit:focus-visible {
				outline: 2.5px dashed var(--ink);
				outline-offset: 2px;
			}

			.ink,
			.mark {
				fill: var(--ink);
			}

			.ink-on {
				fill: var(--on-accent);
			}

			.cast {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.45;
				stroke-linecap: round;
				opacity: 0.7;
			}

			.frame {
				fill: var(--figure-sheet);
			}

			.night .bg {
				fill: var(--slab);
			}

			.night .mark {
				fill: var(--cream);
			}

			.night .icon {
				fill: var(--yellow);
			}

			.sky,
			.sun {
				fill: var(--yellow);
			}

			.day .bg {
				fill: color-mix(in oklch, var(--yellow) 12%, var(--cream));
			}

			.day .mark {
				fill: var(--on-accent);
			}

			.day .icon {
				fill: var(--yellow);
			}

			.hills {
				fill: color-mix(in oklch, var(--green-soft) 70%, var(--cream));
			}

			.track {
				fill: color-mix(in oklch, var(--figure-control) 55%, var(--cream));
			}

			html.dark .track {
				fill: var(--figure-control);
			}

			html.dark .side {
				fill: color-mix(in srgb, var(--figure-control) 52%, var(--on-accent));
			}

			html.dark .hatching {
				stroke: var(--on-accent);
			}

			.knob-fill {
				fill: var(--cream);
			}

			.ghost {
				fill: var(--on-accent);
				opacity: 0.35;
			}

			html.dark .ghost {
				opacity: 0.72;
			}

			.side {
				fill: var(--figure-shade);
			}

			.hatching {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.5;
				stroke-linecap: round;
			}

			.code,
			.label,
			.readout,
			.word {
				text-anchor: middle;
				dominant-baseline: middle;
			}

			.code {
				font-family: var(--font-mono);
				font-size: 22px;
				font-weight: 700;
				fill: var(--ink);
			}

			.label,
			.readout {
				font-family: 'Shantell Sans', 'Shantell Sans fallback', system-ui, sans-serif;
				font-size: 22px;
				font-weight: 700;
				fill: var(--ink);
			}

			.readout {
				font-size: 20px;
			}

			.word {
				font-family: 'Shantell Sans', 'Shantell Sans fallback', system-ui, sans-serif;
				font-size: 26px;
				font-weight: 800;
				fill: var(--on-accent);
			}

			.btn,
			.slide,
			.face {
				transform-box: view-box;
			}

			.slide {
				transform: translateX(calc(var(--t) * 0.95px));
			}

			.tick,
			.value {
				font-family: 'Shantell Sans', 'Shantell Sans fallback', system-ui, sans-serif;
				font-size: 24px;
				font-weight: 700;
				fill: var(--ink);
				text-anchor: middle;
			}

			.value {
				font-size: 26px;
				font-weight: 800;
			}

			.snap {
				fill: var(--figure-error);
			}

			:root[data-shown3-slow='day'] .flash-slow .snap {
				display: none;
			}

			.hit-time {
				touch-action: none;
				cursor: ew-resize;
				border-radius: 12px;
			}

			.look.day,
			.knob-day {
				opacity: 0;
			}

			:root[data-shown3-slow='day'] .flash-slow .look.day,
			:root[data-shown3-slow='day'] .flash-slow .knob-day,
			.usual:not([data-phase='late']) .look.day {
				opacity: 1;
			}

			:root[data-shown3-slow='day'] .flash-slow .knob-night {
				opacity: 0;
			}

			@media (prefers-reduced-motion: no-preference) {
				.flash-slow:has(.hit-play:active) .face,
				.flash-slow:has(.hit-switch:active) .switch {
					transform: translate(2px, 4px);
				}

				.ticker[data-on='yes'] {
					animation: tick 16ms linear infinite;
				}
			}

			@keyframes tick {
				from { opacity: 0; }
				to { opacity: 0; }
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
