// The morning paper: the front page on the phone was written at the press overnight, from the reporter's notepad. Pull the screen down and the same notepad comes to the phone, which writes the next headline while you wait.
import { computed, state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeFresh, describeWait, MASTHEAD, next, PULL, RESET, STORIES, STRETCH, stretch, type Step } from './model.ts';
import { art } from './paper.art.ts';

export default function PaperAnatomy() @{
	let story = state(0);

	let step = state<Step>('printed');

	let pull = state(0);

	let held = state(false);

	let fromY = state(0);

	let scale = state(1);

	let said = state('');

	const shown = computed(() => STORIES[story] ?? STORIES[0]);

	const drop = computed(() => (step === 'waiting' ? STRETCH : pull));

	const reveal = computed(() => (step === 'waiting' ? 1 : pull / STRETCH));

	function refresh() {
		if (step === 'waiting') return;
		step = 'waiting';
		said = describeWait(story);
	}

	function arrive() {
		if (step !== 'waiting') return;
		story = next(story);
		step = 'fresh';
		said = describeFresh(story);
	}

	function grab(event: PointerEvent) {
		if (event.button !== 0) return;
		capture(event);
		const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
		scale = box && box.width > 0 ? art.width / box.width : 1;
		fromY = event.clientY;
		pull = 0;
		held = true;
	}

	function drag(event: PointerEvent) {
		if (!held) return;
		pull = stretch((event.clientY - fromY) * scale);
	}

	function letGo() {
		if (!held) return;
		const far = pull >= PULL || pull === 0;
		held = false;
		pull = 0;
		if (far) refresh();
	}

	function cancel() {
		held = false;
		pull = 0;
	}

	function press(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'ArrowDown') return;
		event.preventDefault();
		refresh();
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		story = 0;
		step = 'printed';
		said = RESET;
	}

	<figure class="anatomy paper" data-step={step} data-story={story} data-held={held ? 'yes' : 'no'} onKeyDown={reset}>
		<svg viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A print shed at night and a phone in the morning">
			<g aria-hidden="true">
				<path class="hatch" d={art.ground.hatch} />
				<path class="ink" d={art.ground.ink} />
				<path class="hatch sky" d={art.shed.sky} />
				<path class="sheet" d={art.shed.moon} />
				<path class="ink" d={art.shed.moonInk} />
				<path class="sheet" d={art.shed.stars} />
				<path class="ink" d={art.shed.starInk} />
				<path class="sheet" d={art.shed.wall} />
				<path class="hatch" d={art.shed.wallTone} />
				<path class="ink" d={art.shed.wallInk} />
				<path class="shade" d={art.press.shadow} />
				<path class="sheet" d={art.shed.proof} />
				<path class="hatch" d={art.shed.proofTone} />
				<path class="ink" d={art.shed.proofInk} />
				<path class="sheet" d={art.press.fill} />
				<path class="hatch" d={art.press.tone} />
				<path class="ink" d={art.press.ink} />
				<path class="sheet" d={art.press.rollers} />
				<path class="hatch" d={art.press.rollerTone} />
				<path class="ink" d={art.press.rollerInk} />
				<path class="kraft" d={art.press.roll} />
				<path class="hatch" d={art.press.rollTone} />
				<path class="ink" d={art.press.rollInk} />
				<path class="ink" d={art.nail} />
				<path class="pencil" d={art.route} />
				<path class="sheet" d={art.phone.sun.fill} />
				<path class="ink" d={art.phone.sun.ink} />
				<path class="shade" d={art.phone.shadow} />
				<path class="raised" d={art.phone.body} />
				<path class="hatch" d={art.phone.depth} />
				<path class="sheet" d={art.phone.screen} />
			</g>

			<g
				class="screen"
				tabindex="0"
				role="button"
				aria-label="The phone. Pull the screen down to refresh, or press Enter"
				onPointerDown={grab}
				onPointerMove={drag}
				onPointerUp={letGo}
				onPointerCancel={cancel}
				onKeyDown={press}
			>
				<svg x={art.screen.x} y={art.screen.y} width={art.screen.w} height={art.screen.h} viewBox={art.screen.x + ' ' + art.screen.y + ' ' + art.screen.w + ' ' + art.screen.h} aria-hidden="true">
					<path class="hit" d={art.phone.screen} />
					<g style={art.spinner.at}>
						<g class="spinner" style={'opacity:' + reveal + ';rotate:' + pull * 24 + 'deg'}>
							<path class="ink turn" d={art.spinner.ink} />
						</g>
					</g>
					<g class="feed" style={'transform: translateY(' + drop + 'px)'}>
						<path class="pink" d={art.feed.mark} />
						<path class="on-pink" d={art.feed.markInk} />
						<text class="masthead" x={art.text.x} y={art.text.masthead}>{MASTHEAD}</text>
						<path class="ink" d={art.feed.rules} />
						<g class="news">
							<path class="wash" d={art.feed.wash} />
							<text class="headline" x={art.text.x} y={art.text.top}>{shown.top}</text>
							<text class="headline" x={art.text.x} y={art.text.bottom}>{shown.bottom}</text>
							<path class="sheet" d={art.feed.frame} />
							@for (const photo of art.photos; index i; key photo.id) {
								<g class="photo" data-photo={i}>
									<path class="sheet" d={photo.fill} />
									<path class="hatch" d={photo.tone} />
									<path class="ink" d={photo.ink} />
								</g>
							}
							<path class="ink" d={art.feed.frameInk} />
						</g>
						<path class="rule" d={art.feed.body} />
					</g>
				</svg>
			</g>

			<g aria-hidden="true">
				<path class="slab" d={art.phone.notch} />
				<path class="ink" d={art.phone.ink} />
				<g class="notepad" style={step === 'printed' ? art.slip.press : art.slip.phone}>
					<path class="kraft" d={art.notepad.back} />
					<path class="sheet" d={art.notepad.page} />
					<path class="pencil" d={art.notepad.ruled} />
					<path class="ink" d={art.notepad.ink} />
					<text class="tag" x={art.notepad.tag[0]} y={art.notepad.tag[1]}>headline</text>
					<path class="wood" d={art.notepad.pencil} />
					<path class="ink" d={art.notepad.pencilInk} />
				</g>
			</g>
		</svg>
		<span class="clock" onAnimationEnd={arrive} />
		<figcaption class="sr">
			An ink drawing of two places. On the left, a print shed at night under the moon, with a printing press, the front page proof pinned to the wall, and the reporter's notepad, labelled headline, hanging on a nail. On the right, a
			phone in the morning showing the paper's front page with its headline already there. Pull the phone's screen down, or focus it and press Enter: the notepad comes to the phone, the old headline stays greyed while the phone works for
			a moment, then the next headline appears. Each pull brings another. Escape goes back to the morning.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.paper {
				margin: var(--space-m) 0;
				position: relative;
			}

			.paper svg {
				display: block;
				width: 100%;
				height: auto;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.raised {
				fill: var(--raised);
			}

			.kraft {
				fill: var(--figure-kraft);
			}

			.wood {
				fill: var(--wood);
			}

			.slab {
				fill: var(--slab);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.2;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.sky {
				opacity: 0.7;
			}

			.shade {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.2;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.25;
				stroke-dasharray: 1 1.2;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
				stroke-linecap: round;
				opacity: 0.7;
			}

			.pink {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.on-pink {
				fill: var(--on-accent);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.75;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			html.dark .news .headline {
				fill: var(--on-accent);
			}

			.masthead {
				fill: var(--ink);
				font: 9px 'Joy Elia', 'Joy Elia fallback', serif;
				text-anchor: middle;
			}

			.headline {
				fill: var(--ink);
				font: 700 8.6px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.tag {
				fill: var(--ink);
				font: 700 6.4px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.screen {
				cursor: grab;
				outline: none;
				touch-action: none;
			}

			.paper[data-held='yes'] .screen {
				cursor: grabbing;
			}

			.screen:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.6;
				stroke-dasharray: 1.5 1.5;
			}

			.hit {
				fill: transparent;
			}

			.spinner {
				transform-box: fill-box;
				transform-origin: center;
			}

			.photo {
				display: none;
			}

			.paper[data-story='0'] [data-photo='0'],
			.paper[data-story='1'] [data-photo='1'],
			.paper[data-story='2'] [data-photo='2'],
			.paper[data-story='3'] [data-photo='3'] {
				display: inline;
			}

			.paper[data-step='waiting'] .news {
				opacity: 0.4;
			}

			.paper[data-step='waiting'] .wash {
				visibility: hidden;
			}

			html.dark .paper[data-step='waiting'] .news .headline {
				fill: var(--ink);
			}

			.clock {
				position: absolute;
				width: 0;
				height: 0;
				opacity: 0;
				pointer-events: none;
			}

			.paper[data-step='waiting'] .clock {
				animation: paper-wait 1500ms linear both;
			}

			@keyframes paper-wait {
				to {
					opacity: 0.01;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.paper[data-held='no'] .feed {
					transition: transform 200ms ease-out;
				}

				.notepad {
					transition: transform 320ms cubic-bezier(0.3, 1.2, 0.5, 1);
				}

				.paper[data-step='waiting'] .turn {
					transform-box: fill-box;
					transform-origin: center;
					animation: paper-spin 700ms linear infinite;
				}

				.paper[data-step='fresh'] .news {
					animation: paper-ink 260ms ease-out both;
				}
			}

			@keyframes paper-spin {
				to {
					rotate: 360deg;
				}
			}

			@keyframes paper-ink {
				from {
					opacity: 0.4;
					clip-path: inset(0 100% 0 0);
				}

				to {
					opacity: 1;
					clip-path: inset(0);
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
