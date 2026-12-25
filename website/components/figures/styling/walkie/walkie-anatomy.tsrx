// Two base radios with the same label at two campsites; hold the hiker's talk button and only the radio on the same channel hears "Base, come in". The channel each radio shows is the class its file adds.
import { computed, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { campOf, describeCall, describeTurn, hear, QUIET, turn, type Air, type Channel } from './model.ts';
import { art } from './walkie.art.ts';

export default function WalkieAnatomy() @{
	let channel = state<Channel>('lake');
	let air = state<Air>(QUIET);
	let heard = state<Channel[]>([]);
	let said = state('');
	const suffix = computed(() => (heard.includes(channel) ? '.' + campOf(channel).scope : ''));

	function talk() {
		air = channel;
		heard = hear(heard, channel);
		said = describeCall(channel);
	}

	function stop() {
		air = QUIET;
	}

	function twist() {
		channel = turn(channel);
		said = describeTurn(channel);
		if (air !== QUIET) talk();
	}

	<figure
		class="anatomy walkie"
		data-channel={channel}
		data-air={air}
		data-heard={heard.join(' ')}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			channel = 'lake';
			air = QUIET;
			heard = [];
			said = 'Back as it started: the hiker is on the lake channel and nobody has called yet.';
		}}
	>
		<div class="scene">
			<svg class="art" viewBox={art.box} aria-hidden="true">
				<path class="sheet" d={art.scenery.paper} />
				<path class="pencil" d={art.scenery.pencil} />
				<path class="sheet" d={art.scenery.water} />
				<path class="hatch" d={art.scenery.waterTone} />
				<path class="sheet" d={art.scenery.hill} />
				<path class="sheet" d={art.scenery.fill} />
				<path class="hatch" d={art.scenery.tone} />
				<path class="hatch" d={art.scenery.cloudTone} />
				<path class="hatch faint" d={art.scenery.near} />
				<path class="ink" d={art.scenery.dark} />
				<path class="ink" d={art.scenery.ink} />
				@for (const camp of art.camps; key camp.id) {
					<g class="camp" data-id={camp.id}>
						<path class="shade" d={camp.shadow} />
						<path class="body" d={camp.fill} />
						<path class="tape" d={camp.tape} />
						<path class="window" d={camp.window} />
						<path class="lit" d={camp.lit} />
						<path class="glow" d={camp.glow} />
						<path class="hatch" d={camp.tone} />
						<path class="ink" d={camp.ink} />
						<path class="wave in" d={camp.waves[0].d} />
						<path class="wave in w2" d={camp.waves[1].d} />
						<path class="wave in w3" d={camp.waves[2].d} />
						<g class="bubble">
							<path class="sheet" d={camp.bubble} />
							<path class="ink" d={camp.bubbleInk} />
						</g>
					</g>
				}
				<path class="body" d={art.hiker.fill} />
				<path class="window" d={art.hiker.screen} />
				<path class="screen-glow" d={art.hiker.glow} />
				<path class="hatch" d={art.hiker.tone} />
				<path class="ink" d={art.hiker.ink} />
				<path class="hand" d={art.hiker.hand} />
				<path class="ink" d={art.hiker.handInk} />
				<path class="wave out" d={art.hiker.waves[0].d} />
				<path class="wave out w2" d={art.hiker.waves[1].d} />
				<path class="wave out w3" d={art.hiker.waves[2].d} />
			</svg>

			@for (const camp of art.camps; key camp.id) {
				<div class="labels" data-id={camp.id}>
					<code class="tape-text" style={camp.tapeAt}>base</code>
					<code class="dial-text" style={camp.dialAt}>{camp.scope}</code>
					<code class="file-text" style={camp.fileAt}>{camp.file}</code>
					<p class="call" style={camp.bubbleAt}>Base, come in</p>
				</div>
			}

			<p class="screen" style={art.hiker.screenAt}>
				<code>.base</code>
				<code class="suffix">{suffix}</code>
			</p>

			<button
				class="knob"
				type="button"
				style={art.hiker.knobAt}
				aria-label={'Channel knob, on ' + channel + '. Press to turn it.'}
				onClick={twist}
			>
				<span class="mark lake">lake</span>
				<svg viewBox={art.hiker.fin.view} aria-hidden="true">
					<g class="fin">
						<path class="press" d={art.hiker.fin.d} />
						<path class="ink" d={art.hiker.fin.ink} />
					</g>
				</svg>
				<span class="mark hill">hill</span>
			</button>

			<button
				class="talk"
				type="button"
				style={art.hiker.talkAt}
				aria-label="Hold to call base"
				aria-pressed={air !== QUIET}
				onPointerDown={(event) => {
					if (event.button !== 0) return;
					capture(event);
					talk();
				}}
				onPointerUp={stop}
				onPointerCancel={stop}
				onLostPointerCapture={stop}
				onContextMenu={(event) => event.preventDefault()}
				onKeyDown={(event) => {
					if (event.key !== ' ' && event.key !== 'Enter') return;
					event.preventDefault();
					if (!event.repeat) talk();
				}}
				onKeyUp={(event) => {
					if (event.key !== ' ' && event.key !== 'Enter') return;
					event.preventDefault();
					stop();
				}}
				onBlur={stop}
			>
				<svg viewBox={art.hiker.talk.view} aria-hidden="true">
					<path class="press" d={art.hiker.talk.cap} />
					<path class="ink" d={art.hiker.talk.ink} />
				</svg>
				<span>TALK</span>
			</button>
		</div>
		<figcaption class="sr">
			An ink drawing of two campsites, one by a lake and one on a hill. At each, a radio labelled base stands on a log, and the label on each radio names its file, lake.tsrx or hill.tsrx. In front, a hand holds the hiker's radio, with a channel knob set to lake or hill and a talk button. Hold the talk button and only the base radio on the same channel lights up and says Base, come in; its channel window then shows the class its file adds.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.walkie {
				margin: var(--space-m) 0;
			}

			.scene {
				position: relative;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
				-webkit-touch-callout: none;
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

			.body {
				fill: var(--raised);
			}

			.hand {
				fill: var(--figure-kraft);
			}

			.tape {
				fill: var(--figure-sheet);
			}

			.window {
				fill: color-mix(in oklch, var(--ink) 12%, var(--figure-sheet));
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.5;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.hatch.faint {
				opacity: 0.3;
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

			.press {
				fill: color-mix(in oklch, var(--pink) 75%, var(--cream));
			}

			.glow,
			.lit,
			.screen-glow {
				fill: color-mix(in oklch, var(--yellow) 80%, var(--cream));
				opacity: 0;
			}

			.wave,
			.bubble,
			.call {
				opacity: 0;
			}

			.wave {
				fill: var(--ink);
			}

			.labels code,
			.labels p,
			.screen,
			.mark {
				position: absolute;
				display: grid;
				place-items: center;
				margin: 0;
				color: var(--ink);
				line-height: 1;
				white-space: nowrap;
				pointer-events: none;
			}

			.tape-text {
				font: 700 clamp(11px, 3cqi, 20px) var(--font-mono);
			}

			.labels .dial-text {
				font: 700 clamp(9px, 2.5cqi, 17px) var(--font-mono);
				clip-path: inset(0 100% 0 0);
				color: var(--on-accent);
			}

			.file-text {
				font: 500 clamp(8px, 2cqi, 13px) var(--font-mono);
				opacity: 0.75;
			}

			.call {
				font: 700 clamp(11px, 3.1cqi, 22px) 'Shantell Sans', system-ui, sans-serif;
			}

			.screen {
				align-content: center;
				gap: 0.2em;
				font: 700 clamp(9px, 2.4cqi, 16px) var(--font-mono);
			}

			.walkie code {
				padding: 0;
				border: 0;
				background: none;
			}

			.screen code {
				font: inherit;
				color: inherit;
			}

			.suffix:empty {
				display: none;
			}

			.knob,
			.talk {
				position: absolute;
				padding: 0;
				border: 0;
				background: none;
				color: var(--ink);
				cursor: pointer;
				touch-action: none;
			}

			.knob svg,
			.talk svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.knob:focus-visible,
			.talk:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
				border-radius: 12px;
			}

			.mark {
				top: 26%;
				height: 28%;
				font: 700 clamp(9px, 2.3cqi, 15px) var(--font-mono);
				opacity: 0.55;
			}

			.mark.lake {
				left: 4%;
				width: 34%;
			}

			.mark.hill {
				left: 62%;
				width: 34%;
			}

			.walkie[data-channel='lake'] .mark.lake,
			.walkie[data-channel='hill'] .mark.hill {
				opacity: 1;
			}

			.fin {
				transform-box: fill-box;
				transform-origin: 50% 100%;
				rotate: -38deg;
			}

			.walkie[data-channel='hill'] .fin {
				rotate: 38deg;
			}

			.talk span {
				position: relative;
				font: 700 clamp(10px, 2.6cqi, 18px) 'Shantell Sans', system-ui, sans-serif;
				letter-spacing: 0.08em;
				color: var(--on-accent);
				translate: 0 -2%;
			}

			.walkie:not([data-air='']) .screen {
				color: var(--on-accent);
			}

			.walkie:not([data-air='']) .talk svg,
			.walkie:not([data-air='']) .talk span {
				translate: 0 3%;
			}

			.walkie:not([data-air='']) .screen-glow,
			.walkie:not([data-air='']) .wave.out,
			.walkie[data-air='lake'] [data-id='lake'] :is(.glow, .wave, .bubble),
			.walkie[data-air='hill'] [data-id='hill'] :is(.glow, .wave, .bubble),
			.walkie[data-air='lake'] [data-id='lake'] .call,
			.walkie[data-air='hill'] [data-id='hill'] .call,
			.walkie[data-heard~='lake'] [data-id='lake'] .lit,
			.walkie[data-heard~='hill'] [data-id='hill'] .lit {
				opacity: 1;
			}

			.walkie[data-heard~='lake'] [data-id='lake'] .dial-text,
			.walkie[data-heard~='hill'] [data-id='hill'] .dial-text {
				clip-path: inset(0 0 0 0);
			}

			@media (prefers-reduced-motion: no-preference) {
				.fin {
					transition: rotate 160ms ease-out;
				}

				.talk svg,
				.talk span {
					transition: translate 60ms ease-out;
				}

				.dial-text {
					transition: clip-path 220ms ease-out;
				}

				.walkie:not([data-air='']) .wave.out,
				.walkie[data-air='lake'] [data-id='lake'] .wave,
				.walkie[data-air='hill'] [data-id='hill'] .wave {
					animation: walkie-signal 600ms linear infinite;
				}

				.wave.w2 {
					animation-delay: 120ms;
				}

				.wave.w3 {
					animation-delay: 240ms;
				}

				.walkie[data-air='lake'] [data-id='lake'] :is(.bubble, .call),
				.walkie[data-air='hill'] [data-id='hill'] :is(.bubble, .call) {
					animation: walkie-pop 160ms ease-out;
				}
			}

			@keyframes walkie-signal {
				0%,
				100% {
					opacity: 0.15;
				}

				40% {
					opacity: 1;
				}
			}

			@keyframes walkie-pop {
				from {
					opacity: 0;
					scale: 0.85;
				}
			}

			.bubble {
				transform-box: fill-box;
				transform-origin: 50% 100%;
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
