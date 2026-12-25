// Specs and rules in four painted steps: pull a real spec out of the cabinet, see a code change stapled to its spec change, watch pnpm rules print the agent files from .ruler/, then write on a printed file and see the check's lamp go red.
import { computed, state } from '@markless/core';
import InkButton from '../ink/ink-button.tsrx';
import { COMMAND, OPENED, OUTPUTS, RAIL, SAME_PR, SOURCE, SPECS, STAMP, STEPS } from './explorer.ts';

const LAST = STEPS.length - 1;

export default function ExplorerFigure() @{
	let step = state(0);
	let opened = state(false);
	let hand = state(false);
	let synced = state(false);
	let downX = state(-1);
	const caption = computed(() => STEPS[step]!);
	const nextLabel = computed(() => (step === LAST ? 'Start over' : 'Next'));
	const check = computed(() => (hand ? 'red' : synced ? 'green' : 'idle'));
	const go = (to: number) => {
		step = Math.max(0, Math.min(LAST, to));
		hand = false;
		synced = false;
	};
	const next = () => {
		if (step === LAST) {
			opened = false;
			go(0);
		} else go(step + 1);
	};
	const write = () => {
		if (step !== LAST) go(LAST);
		hand = true;
		synced = false;
	};
	const rules = () => {
		hand = false;
		synced = true;
	};

	<figure
		class="specs-steps"
		tabindex={0}
		aria-label="Specs and rules, step by step. Next or the right arrow moves on, the left arrow goes back, Home or Escape starts over."
		onKeyDown={(event) => {
			if ((event.target as Element).tagName === 'INPUT') return;
			if (event.key === 'ArrowRight') {
				event.preventDefault();
				go(step + 1);
			} else if (event.key === 'ArrowLeft') {
				event.preventDefault();
				go(step - 1);
			} else if (event.key === 'Home' || event.key === 'Escape') {
				opened = false;
				go(0);
			} else if (event.key === 'End') go(LAST);
		}}
		onPointerDown={(event) => {
			downX = (event.target as Element).closest('button') ? -1 : event.clientX;
		}}
		onPointerUp={(event) => {
			if (downX < 0) return;
			const dx = event.clientX - downX;
			downX = -1;
			if (dx < -40) go(step + 1);
			else if (dx > 40) go(step - 1);
		}}
	>
		<div class="stage" data-step={step} data-open={opened ? 'yes' : 'no'} data-check={check}>
			<div class="scene specs" role="group" aria-label="The specs folder, as a filing cabinet">
				<i class="art room" />
				<div class="slide">
					<i class="art page" />
					<p class="at title">{OPENED.title}</p>
					<p class="at line">{OPENED.line}</p>
				</div>
				<i class="art cabinet" />
				<span class="at label d0">{SPECS[0]}</span>
				<button type="button" class="at drawer" aria-label={'Open ' + SPECS[1]} aria-expanded={opened ? 'true' : 'false'} onClick={() => (opened = true)}>
					<i class="art front" />
					<span class="at label">{SPECS[1]}</span>
				</button>
				<span class="at label d2">{SPECS[2]}</span>
				<span class="at label d3">{SPECS[3]}</span>
			</div>
			<div class="scene pr" role="group" aria-label="One pull request">
				<i class="art board" />
				<p class="at card">pull request {SAME_PR.number}</p>
				<p class="at tag code-tag">code</p>
				<p class="at path code-path">{SAME_PR.code}</p>
				<p class="at tag spec-tag">spec</p>
				<p class="at path spec-path">{SAME_PR.spec}</p>
				<i class="art staple" />
			</div>
			<div class="scene rules" role="group" aria-label="The agent files">
				<i class="art press" />
				<i class="art lamp red" />
				<i class="art lamp green" />
				<p class="at src">{SOURCE}</p>
				<button type="button" class="at edit-src" onClick={() => rules()}>Edit, then {COMMAND}</button>
				<p class="at plate">{COMMAND}</p>
				<p class="at lamp-name">agent-files check</p>
				<p class="at out-name o0">{OUTPUTS[0]}</p>
				<p class="at stamp o0">{STAMP}</p>
				<p class="at scrawl">+ my own rule</p>
				<button type="button" class="at write" aria-label={'Write on ' + OUTPUTS[0]} onClick={() => write()}>✎</button>
				<p class="at out-name o1">{OUTPUTS[1]}</p>
				<p class="at stamp o1">{STAMP}</p>
			</div>
		</div>
		<div class="controls">
			<ol class="rail">
				@for (const dot of RAIL; key dot.key) {
					<li>
						<button type="button" class={dot.key === step ? 'pip now' : dot.key < step ? 'pip past' : 'pip'} aria-label={'Step ' + dot.n + ': ' + dot.caption} aria-current={dot.key === step ? 'step' : 'false'} onClick={() => go(dot.key)}>
							{dot.n}
						</button>
					</li>
				}
			</ol>
			<InkButton onClick={() => next()}>{nextLabel}</InkButton>
		</div>
		<p class="caption" aria-live="polite">{caption}</p>
		<style>
			.specs-steps {
				margin: var(--space-m) 0;
				border-radius: 12px;
				touch-action: pan-y;
				user-select: none;
				-webkit-user-select: none;
			}

			.specs-steps:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 4px;
			}

			.stage {
				container-type: inline-size;
			}

			.scene {
				--u: calc(100cqw / 240);
				position: relative;
				display: none;
				aspect-ratio: 240 / 150;
				overflow: hidden;
				border-radius: calc(6 * var(--u));
				color: #2d2a24;
			}

			.stage[data-step='0'] .specs,
			.stage[data-step='1'] .pr,
			.stage[data-step='2'] .rules,
			.stage[data-step='3'] .rules {
				display: block;
				animation: specs-steps-arrive 260ms ease both;
			}

			@keyframes specs-steps-arrive {
				from {
					opacity: 0;
				}
			}

			.art {
				position: absolute;
				inset: 0;
				background: 0 0 / 100% 100% no-repeat;
			}

			.room { background-image: url(/examples/ink/specs-rules-room.light.svg); }
			.page { background-image: url(/examples/ink/specs-rules-page.light.svg); }
			.cabinet { background-image: url(/examples/ink/specs-rules-cabinet.light.svg); }
			.front { background-image: url(/examples/ink/specs-rules-drawer.light.svg); }
			.board { background-image: url(/examples/ink/specs-rules-board.light.svg); }
			.staple { background-image: url(/examples/ink/specs-rules-staple.light.svg); }
			.press { background-image: url(/examples/ink/specs-rules-press.light.svg); }
			.lamp.red { background-image: url(/examples/ink/specs-rules-lamp-red.light.svg); }
			.lamp.green { background-image: url(/examples/ink/specs-rules-lamp-green.light.svg); }

			html.dark .specs-steps {
				.room { background-image: url(/examples/ink/specs-rules-room.dark.svg); }
				.page { background-image: url(/examples/ink/specs-rules-page.dark.svg); }
				.cabinet { background-image: url(/examples/ink/specs-rules-cabinet.dark.svg); }
				.front { background-image: url(/examples/ink/specs-rules-drawer.dark.svg); }
				.board { background-image: url(/examples/ink/specs-rules-board.dark.svg); }
				.staple { background-image: url(/examples/ink/specs-rules-staple.dark.svg); }
				.press { background-image: url(/examples/ink/specs-rules-press.dark.svg); }
				.lamp.red { background-image: url(/examples/ink/specs-rules-lamp-red.dark.svg); }
				.lamp.green { background-image: url(/examples/ink/specs-rules-lamp-green.dark.svg); }
			}

			.at {
				position: absolute;
				left: calc(var(--x) * var(--u));
				top: calc(var(--y) * var(--u));
				width: calc(var(--w) * var(--u));
				height: calc(var(--h) * var(--u));
				margin: 0;
				padding: 0;
				box-sizing: border-box;
				color: #2d2a24;
				font: 600 max(calc(5.2 * var(--u)), 10px) / 1.25 var(--font-mono);
			}

			.label {
				--w: 116; --h: 12;
				display: grid;
				place-items: center;
				white-space: nowrap;
			}

			.d0 { --x: 22; --y: 19; }
			.d2 { --x: 22; --y: 81; }
			.d3 { --x: 22; --y: 112; }

			.drawer {
				--x: 14; --y: 45; --w: 132; --h: 29;
				border: 0;
				border-radius: calc(2 * var(--u));
				background: transparent;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
				transition: translate 150ms ease;

				& .label {
					--x: 8; --y: 5;
				}

				& .front {
					inset: auto;
					left: calc(-14 * var(--u));
					top: calc(-45 * var(--u));
					width: calc(240 * var(--u));
					height: calc(150 * var(--u));
				}
			}

			.drawer:focus-visible {
				outline: 2px dashed #2d2a24;
				outline-offset: 2px;
			}

			.drawer:hover,
			.drawer:focus-visible {
				translate: 0 calc(1.4 * var(--u));
			}

			.slide {
				position: absolute;
				inset: 0;
				translate: calc(-84 * var(--u)) 0;
				transition: translate 420ms cubic-bezier(0.3, 0.7, 0.3, 1);
			}

			.stage[data-open='yes'] .slide {
				translate: 0 0;
			}

			.title {
				--x: 162; --y: 30; --w: 68; --h: 12;
				font-weight: 800;
			}

			.line {
				--x: 162; --y: 44; --w: 68; --h: 76;
				font-weight: 500;
				font-size: max(calc(4.6 * var(--u)), 9.5px);
			}

			.card {
				--x: 62; --y: 19; --w: 116; --h: 18;
				display: grid;
				place-items: center;
			}

			.tag {
				--w: 30; --h: 10;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				opacity: 0.7;
			}

			.code-tag { --x: 28; --y: 52; }
			.spec-tag { --x: 38; --y: 100; }

			.path {
				--w: 186; --h: 14;
				white-space: nowrap;
			}

			.code-path { --x: 28; --y: 64; }
			.spec-path { --x: 38; --y: 112; rotate: -1.2deg; }

			.stage[data-step='1'] .staple {
				animation: specs-steps-staple 320ms 280ms cubic-bezier(0.5, 0, 0.7, 1.4) both;
			}

			@keyframes specs-steps-staple {
				from {
					translate: 0 calc(-8 * var(--u));
					opacity: 0;
				}
				40% {
					opacity: 1;
				}
			}

			.src {
				--x: 16; --y: 14; --w: 90; --h: 12;
				font-weight: 800;
			}

			.edit-src,
			.write {
				border: max(calc(0.6 * var(--u)), 1.5px) solid #2d2a24;
				border-radius: calc(2.4 * var(--u));
				background: #fbf7ee;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				cursor: pointer;
				visibility: hidden;
				-webkit-tap-highlight-color: transparent;
			}

			.edit-src {
				--x: 16; --y: 30; --w: 88; --h: 16;
			}

			.write {
				--x: 98; --y: 85; --w: 15; --h: 14;
				font-size: max(calc(6.4 * var(--u)), 12px);
			}

			.stage[data-step='3'] :is(.edit-src, .write) {
				visibility: visible;
			}

			.edit-src:hover,
			.write:hover {
				background: #f7c6d8;
			}

			.edit-src:focus-visible,
			.write:focus-visible {
				outline: 2px dashed #2d2a24;
				outline-offset: 2px;
			}

			.plate {
				--x: 134; --y: 12; --w: 92; --h: 18;
				display: grid;
				place-items: center;
				font-weight: 800;
			}

			.lamp-name {
				--x: 153; --y: 36; --w: 73; --h: 20;
				display: grid;
				place-items: center;
				font-size: max(calc(4.6 * var(--u)), 9.5px);
			}

			.lamp {
				opacity: 0;
			}

			.stage[data-check='red'] .lamp.red,
			.stage[data-check='green'] .lamp.green {
				opacity: 1;
			}

			.out-name {
				--y: 87; --w: 80; --h: 12;
				font-weight: 800;
			}

			.out-name.o0 { --x: 14; }
			.out-name.o1 { --x: 130; }

			.stamp {
				--y: 101; --w: 96; --h: 20;
				padding: 0 calc(1.4 * var(--u));
				border: max(calc(0.5 * var(--u)), 1.2px) solid #b8463f;
				border-radius: calc(1 * var(--u));
				color: #b8463f;
				font-size: max(calc(4.4 * var(--u)), 9px);
				rotate: -2deg;
				display: grid;
				align-content: center;
			}

			.stamp.o0 { --x: 14; }
			.stamp.o1 { --x: 130; }

			.scrawl {
				--x: 16; --y: 123; --w: 96; --h: 12;
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: max(calc(6 * var(--u)), 12px);
				color: #c8453a;
				visibility: hidden;
			}

			.stage[data-check='red'] .scrawl {
				visibility: visible;
			}

			.controls {
				display: flex;
				flex-wrap: wrap;
				align-items: center;
				justify-content: center;
				gap: 0.8rem 1.2rem;
				margin-top: 0.7rem;
			}

			.rail {
				display: flex;
				gap: 0.35rem;
				margin: 0;
				padding: 0;
				list-style: none;
			}

			.pip {
				width: 1.9rem;
				height: 1.9rem;
				border: 1.5px solid var(--ink);
				border-radius: 50%;
				background: transparent;
				color: var(--ink);
				font: 700 0.85rem/1 'Shantell Sans', system-ui, sans-serif;
				cursor: pointer;
			}

			.pip.past {
				background: color-mix(in oklch, var(--ink) 12%, transparent);
			}

			.pip.now {
				background: var(--pink);
				color: oklch(28% 0.015 90);
			}

			.pip:hover {
				background: color-mix(in oklch, var(--pink) 40%, transparent);

				html.dark & {
					background: color-mix(in srgb, var(--pink) 40%, var(--cream));
					color: var(--on-accent);
				}
			}

			.caption {
				min-height: 2.8em;
				margin: 0.6rem auto 0;
				max-width: 34rem;
				text-align: center;
				font-size: 1rem;
			}

			@media (prefers-reduced-motion: reduce) {
				.specs-steps * {
					animation: none !important;
					transition: none !important;
				}
			}
		</style>
	</figure>
}
