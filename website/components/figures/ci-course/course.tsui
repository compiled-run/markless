// The CI course: the reader plays each job's level along a desk at home, and the push sends the same course to GitHub, where it runs by itself.
import { computed, state } from '@markless/core';
import * as course from './course.ts';

export default function CiCourse() @{
	let game = state<course.Game>(course.start());
	let held = state<course.Input | ''>('');
	let queued = state<course.Input | ''>('');
	let down = state('');
	const commit = computed(() => course.commitStyle(game));
	const camera = computed(() => course.cameraStyle(game));
	const spring = computed(() => course.springStyle(game));
	const stamp = computed(() => course.stampStyle(game));

	function act(input: course.Input) {
		if (game.move !== 'rest') {
			queued = input;
			return;
		}
		game = course.press(game, input);
	}

	function ended(event: AnimationEvent) {
		if (!course.isStep(event.animationName)) return;
		const next = course.auto(course.settle(game));
		const input = queued || held;
		queued = '';
		game = input && next.move === 'rest' ? course.press(next, input) : next;
	}

	function hold(event: PointerEvent, input: course.Input) {
		event.preventDefault();
		held = input;
		down = input;
		act(input);
	}

	function release() {
		held = '';
		down = '';
	}

	function keyed(event: KeyboardEvent) {
		const input = course.keyInput(event);
		if (input === 'restart') restart();
		else if (input && !event.repeat) {
			held = input;
			act(input);
		}
	}

	function restart() {
		held = '';
		queued = '';
		game = course.start();
	}

	<figure
		class="ci-course"
		tabIndex={0}
		aria-label="The CI course, a game. The left and right arrows walk, the up arrow or Space jumps, Escape restarts."
		data-world={game.world}
		data-move={course.frameOf(game)}
		data-beat={game.beat}
		data-step={course.stepOf(game)}
		data-face={game.face}
		data-busy={game.world === 'cloud' && !game.done ? 'yes' : 'no'}
		onAnimationEnd={ended}
		onKeyDown={(event) => {
			if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== ' ' && event.key !== 'Escape') return;
			event.preventDefault();
			keyed(event);
		}}
		onKeyUp={(event) => {
			if (course.keyInput(event) === held) held = '';
		}}
	>
		<div class="hud">
			<i class="where home" />
			<i class="where cloud" />
			@for (const lane of course.HUD; key lane.key) {
				<span class="lane" style={lane.style} data-required={lane.required ? 'yes' : 'no'}>
					<b data-here={course.isHere(game, game.world, lane.key) ? 'yes' : 'no'}>{lane.name}</b>
					<i class="mark home" data-mark={course.markOf(game.home, lane.key)} />
					<i class="mark cloud" data-mark={course.markOf(game.cloud, lane.key)} />
				</span>
			}
		</div>

		<div class="view">
			<div class="camera" style={camera}>
				<div class="world cloud" data-gate={course.gateOpen(game) ? 'open' : 'shut'}>
					<div class="set">
					@for (const sign of course.SIGNS; key sign.key) {
						<p class="sign" style={sign.style}>
							<b>{sign.job}</b>
							<code>{sign.run}</code>
						</p>
					}
				</div>
					<div class="set">
					@for (const books of course.BOOKS; key books.key) {
						<i class="books" style={books.style} />
					}
				</div>
					<div class="set">
					@for (const bug of course.BUGS; key bug.key) {
						<i class="bug" style={bug.style} data-fixed={course.isFixed(game, bug.key) ? 'yes' : 'no'} />
					}
				</div>
					<div class="set">
					@for (const board of course.CLIPBOARDS; key board.key) {
						<i class="clipboard" style={board.style} data-ticked={course.ticked(game.cloud, board.key) ? 'yes' : 'no'} />
					}
				</div>
					<div class="sign queue">
						<b>merge queue</b>
						@for (const lock of course.LOCKS; key lock.key) {
							<span class="needs" data-open={course.lockOpen(game, lock.lane) ? 'yes' : 'no'}>
								<i class="lock" />
								{lock.name}
							</span>
						}
					</div>
					<i class="gate" style={course.GATE} />
					<p class="main">main</p>
					<b class="merged" data-on={game.done ? 'yes' : 'no'}>merged</b>
				</div>

				<div class="world home">
					<div class="set">
					@for (const sign of course.SIGNS; key sign.key) {
						<p class="sign" style={sign.style}>
							<b>{sign.job}</b>
							<code>{sign.run}</code>
						</p>
					}
				</div>
					<div class="set">
					@for (const books of course.BOOKS; key books.key) {
						<i class="books" style={books.style} />
					}
				</div>
					<div class="set">
					@for (const bug of course.BUGS; key bug.key) {
						<i class="bug" style={bug.style} data-fixed={course.isFixed(game, bug.key) ? 'yes' : 'no'} />
					}
				</div>
					<div class="set">
					@for (const board of course.CLIPBOARDS; key board.key) {
						<i class="clipboard" style={board.style} data-ticked={course.ticked(game.home, board.key) ? 'yes' : 'no'} />
					}
				</div>
					<p class="spring" style={spring}>
						<i />
						<b>git push</b>
					</p>
				</div>

				<i class="commit" style={commit} />
				<b class="stamp" style={stamp} data-on={game.stamp >= 0 ? 'yes' : 'no'}>{course.stampText(game)}</b>
			</div>
		</div>

		<button
			class="key left"
			aria-label="Walk left"
			data-down={down === 'left' ? 'yes' : 'no'}
			onPointerDown={(event) => hold(event, 'left')}
			onPointerUp={release}
			onPointerLeave={release}
			onPointerCancel={release}
			onClick={(event) => {
				if (event.detail === 0) act('left');
			}}
		/>
		<button
			class="key right"
			aria-label="Walk right"
			data-down={down === 'right' ? 'yes' : 'no'}
			onPointerDown={(event) => hold(event, 'right')}
			onPointerUp={release}
			onPointerLeave={release}
			onPointerCancel={release}
			onClick={(event) => {
				if (event.detail === 0) act('right');
			}}
		/>
		<button
			class="key jump"
			aria-label="Jump"
			data-down={down === 'hop' ? 'yes' : 'no'}
			onPointerDown={(event) => hold(event, 'hop')}
			onPointerUp={release}
			onPointerLeave={release}
			onPointerCancel={release}
			onClick={(event) => {
				if (event.detail === 0) act('hop');
			}}
		/>
		<button class="key restart" aria-label="Start the course again" onClick={restart} />
		<i class="frame" />

		<figcaption class="sr">
			An ink drawing of a little platform game. Your commit, a round yellow character, stands at the start of a course that runs along a desk, one level per CI job: agent-files, typecheck and unit, each under a sign with the job's command, each with a bug to jump on and a clipboard to tick at the end. A board at the top ticks each job at home and on GitHub. At the end of the course a spring labelled git push sends the commit up to GitHub's cloud, where the same course runs by itself, adds the browser job, and ends at the merge queue's gate, which opens only when agent-files, typecheck and test pass. Arrow buttons in the bottom corners walk and jump.
		</figcaption>
		<p class="sr" aria-live="polite">{game.said}</p>

		<style>
			.ci-course {
				position: relative;
				margin: var(--space-m) 0;
				aspect-ratio: 200 / 130;
				overflow: hidden;
				container-type: inline-size;
				font-family: 'Shantell Sans', sans-serif;
				color: var(--ink);
				background: var(--figure-sheet, var(--paper));
				border-radius: 1.2%;
				user-select: none;
				-webkit-user-select: none;
				outline: none;
			}

			.ci-course:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 4px;
			}

			.ci-course :where(p, i, b, span, code, button) {
				box-sizing: border-box;
				margin: 0;
				padding: 0;
				border: 0;
				font: inherit;
				color: inherit;
			}

			.ci-course > * {
				--u: calc(100cqw / 200);
			}

			.ci-course .frame {
				position: absolute;
				inset: 0;
				z-index: 3;
				pointer-events: none;
				background: url(/examples/ink/ci-same-course-frame.svg) 0 0 / 100% 100% no-repeat;
			}

			.ci-course .hud {
				position: absolute;
				inset: 0 0 auto;
				height: calc(30 * var(--u));
				background: var(--figure-sheet, var(--paper));
				z-index: 2;
			}

			.ci-course .where {
				position: absolute;
				left: calc(6 * var(--u));
				width: calc(12 * var(--u));
				height: calc(9 * var(--u));
				background: url(/examples/ink/ci-same-course-where.svg) 0 0 / 200% 100% no-repeat;
			}

			.ci-course .where.home { top: calc(10.5 * var(--u)); }
			.ci-course .where.cloud { top: calc(20.2 * var(--u)); background-position-x: 100%; }

			.ci-course .lane {
				position: absolute;
				top: 0;
				left: calc((24 + var(--i) * 35) * var(--u));
				width: calc(35 * var(--u));
				height: 100%;
			}

			.ci-course .lane b {
				position: absolute;
				inset: calc(1.2 * var(--u)) 0 auto;
				text-align: center;
				white-space: nowrap;
				font-size: max(calc(4.6 * var(--u)), 8px);
				font-weight: 700;
				line-height: 1.5;
			}

			.ci-course .lane b[data-here='yes'] {
				text-decoration: underline wavy color-mix(in oklch, var(--pink, #f7a8c4) 90%, var(--ink));
				text-underline-offset: 2px;
			}

			.ci-course .mark {
				position: absolute;
				left: calc(13 * var(--u));
				width: calc(9 * var(--u));
				height: calc(9 * var(--u));
				background: url(/examples/ink/ci-same-course-mark-empty.svg) 0 0 / 100% 100% no-repeat;
			}

			.ci-course .mark.home { top: calc(10.5 * var(--u)); }
			.ci-course .mark.cloud { top: calc(20.2 * var(--u)); }
			.ci-course .mark[data-mark='1'] { background-image: url(/examples/ink/ci-same-course-mark-tick.svg); }
			.ci-course .mark[data-mark='2'] { background-image: url(/examples/ink/ci-same-course-mark-cross.svg); }
			.ci-course .mark[data-mark='-'] { background-image: url(/examples/ink/ci-same-course-mark-none.svg); }
			.ci-course .lane:last-child .mark.home { visibility: hidden; }

			.ci-course .lane[data-required='yes']::after {
				content: '';
				position: absolute;
				left: calc(6.2 * var(--u));
				top: calc(21.2 * var(--u));
				width: calc(5.4 * var(--u));
				height: calc(7 * var(--u));
				background: url(/examples/ink/ci-same-course-lock.svg) 0 0 / 200% 100% no-repeat;
			}

			.ci-course .view {
				position: absolute;
				inset: calc(30 * var(--u)) 0 0;
				overflow: hidden;
			}

			.ci-course .camera {
				position: absolute;
				left: 0;
				top: 0;
				translate: calc(var(--level) * -200 * var(--u)) calc(var(--wy, 1) * -100 * var(--u));
			}

			.ci-course[data-world='cloud'] .camera { --wy: 0; }

			.ci-course .world {
				position: absolute;
				left: 0;
				height: calc(100 * var(--u));
				background: 0 0 / 100% 100% no-repeat;
			}

			.ci-course .world.cloud {
				top: 0;
				width: calc(1000 * var(--u));
				background-image: url(/examples/ink/ci-same-course-cloud.svg);
			}

			.ci-course .world.home {
				top: calc(100 * var(--u));
				width: calc(800 * var(--u));
				background-image: url(/examples/ink/ci-same-course-home.svg);
			}

			.ci-course :is(.sign, .books, .bug, .clipboard, .gate, .spring, .commit, .stamp, .main, .merged) {
				position: absolute;
				left: calc((var(--level) * 200 + var(--x) * 25 + var(--dl, 0)) * var(--u));
				background: 0 0 / 100% 100% no-repeat;
			}

			.ci-course .sign {
				--dl: 0;
				top: calc(8 * var(--u));
				width: calc(92 * var(--u));
				height: calc(70 * var(--u));
				padding: calc(2.6 * var(--u)) calc(4 * var(--u)) 0;
				display: flex;
				flex-direction: column;
				align-items: center;
				gap: calc(0.6 * var(--u));
				color: var(--on-accent);
				background-image: url(/examples/ink/ci-same-course-sign.svg);
				text-align: center;
			}

			.ci-course .sign b {
				font-size: calc(7 * var(--u));
				font-weight: 800;
				line-height: 1.15;
			}

			.ci-course .sign code {
				padding: 0;
				background: none;
				border: 0;
				font-family: var(--font-mono);
				font-size: max(calc(4.3 * var(--u)), 7.5px);
				line-height: 1.25;
				white-space: pre;
			}

			.ci-course .books {
				top: calc((58 - var(--y) * 20) * var(--u));
				width: calc(25 * var(--u));
				height: calc(20 * var(--u));
				background-image: url(/examples/ink/ci-same-course-books.svg);
			}

			.ci-course .bug {
				--dl: 2.5;
				top: calc(66.6 * var(--u));
				width: calc(20 * var(--u));
				height: calc(12 * var(--u));
				background-image: url(/examples/ink/ci-same-course-bug.svg);
				background-size: 200% 100%;
			}

			.ci-course .bug[data-fixed='yes'] { background-position-x: 100%; }

			.ci-course .clipboard {
				top: calc(42.4 * var(--u));
				width: calc(26 * var(--u));
				height: calc(36 * var(--u));
				background-image: url(/examples/ink/ci-same-course-clipboard.svg);
				background-size: 200% 100%;
			}

			.ci-course .clipboard[data-ticked='yes'] { background-position-x: 100%; }

			.ci-course .world.home .spring {
				top: calc(58.4 * var(--u));
				width: calc(26 * var(--u));
				height: calc(20 * var(--u));
				background-image: none;
			}

			.ci-course .spring i {
				position: absolute;
				inset: 0;
				background: url(/examples/ink/ci-same-course-spring.svg) 0 0 / 200% 100% no-repeat;
			}

			.ci-course[data-move='launch'] .spring i { background-position-x: 100%; }

			.ci-course .spring b {
				position: absolute;
				right: calc(0.5 * var(--u));
				bottom: calc(23 * var(--u));
				padding: calc(0.6 * var(--u)) calc(2 * var(--u));
				white-space: nowrap;
				font-family: var(--font-mono);
				font-size: max(calc(4.4 * var(--u)), 8px);
				font-weight: 700;
				color: var(--on-accent);
				background: url(/examples/ink/ci-same-course-pill-plate.svg) 0 0 / 100% 100% no-repeat;
			}

			.ci-course .queue {
				--level: 4;
				--x: 0;
				gap: 0;
			}

			.ci-course .queue b {
				font-size: calc(6 * var(--u));
			}

			.ci-course .needs {
				display: flex;
				align-items: center;
				gap: calc(1.4 * var(--u));
				font-family: var(--font-mono);
				font-size: max(calc(4.2 * var(--u)), 7.5px);
				line-height: 1.3;
			}

			.ci-course .lock {
				width: calc(4 * var(--u));
				height: calc(5.2 * var(--u));
				background: url(/examples/ink/ci-same-course-lock.svg) 0 0 / 200% 100% no-repeat;
			}

			.ci-course .needs[data-open='yes'] .lock { background-position-x: 100%; }

			.ci-course .gate {
				--dl: -9.5;
				top: calc(12.2 * var(--u));
				width: calc(44 * var(--u));
				height: calc(66 * var(--u));
				background-image: url(/examples/ink/ci-same-course-gate.svg);
				background-size: 200% 100%;
			}

			.ci-course .world.cloud[data-gate='open'] .gate { background-position-x: 100%; }

			.ci-course .main {
				--level: 4;
				--x: 7;
				--dl: -6;
				top: calc(44 * var(--u));
				padding: calc(1 * var(--u)) calc(2.6 * var(--u));
				font-family: var(--font-mono);
				font-size: max(calc(5 * var(--u)), 8px);
				font-weight: 800;
				color: var(--on-accent);
				background: url(/examples/ink/ci-same-course-pill-plate.svg) 0 0 / 100% 100% no-repeat;
			}

			.ci-course .commit {
				--dl: 1.5;
				--frame: 0;
				top: calc((78.8 - var(--h) * 20 - 25.7) * var(--u));
				width: calc(22 * var(--u));
				height: calc(25.7 * var(--u));
				background: url(/examples/ink/ci-same-course-commit.svg) 0 0 / 600% 100% no-repeat;
				background-position-x: calc(var(--frame) * 20%);
				z-index: 1;
				animation: ci-course-wait-a calc(var(--ms) * 0.5ms) both;
			}

			.ci-course:is([data-move='rest'], [data-move='cheer']) .commit { animation: none; }
			.ci-course[data-world='home'] .commit { top: calc((178.8 - var(--h) * 20 - 25.7) * var(--u)); }
			.ci-course[data-beat='b'] .commit { animation-name: ci-course-wait-b; }
			.ci-course[data-face='left'] .commit { scale: -1 1; }
			.ci-course:is([data-move='hop'], [data-move='stomp'], [data-move='land']) .commit { --frame: 2; }
			.ci-course:is([data-move='hurt'], [data-move='fall']) .commit { --frame: 3; }
			.ci-course[data-move='launch'] .commit { --frame: 4; }
			.ci-course:is([data-move='merged'], [data-move='cheer']) .commit { --frame: 5; }

			.ci-course .stamp {
				--dl: -8;
				top: calc(40 * var(--u));
				padding: calc(1 * var(--u)) calc(2.4 * var(--u));
				white-space: nowrap;
				font-size: max(calc(5.4 * var(--u)), 9px);
				font-weight: 800;
				text-transform: uppercase;
				color: var(--figure-error);
				border: calc(0.7 * var(--u)) solid currentColor;
				border-radius: calc(1.4 * var(--u));
				rotate: -8deg;
				z-index: 2;
				pointer-events: none;
			}

			.ci-course[data-world='home'] .stamp { top: calc(140 * var(--u)); }

			.ci-course .merged {
				--level: 4;
				--x: 6;
				--dl: 2;
				top: calc(8 * var(--u));
				padding: calc(1 * var(--u)) calc(2.4 * var(--u));
				font-size: max(calc(7 * var(--u)), 11px);
				font-weight: 800;
				text-transform: uppercase;
				color: var(--figure-ok);
				border: calc(0.8 * var(--u)) solid currentColor;
				border-radius: calc(1.4 * var(--u));
				rotate: 6deg;
				pointer-events: none;
			}

			.ci-course .merged[data-on='no'] { visibility: hidden; }
			.ci-course .stamp[data-on='no'] { visibility: hidden; }

			.ci-course .key {
				position: absolute;
				z-index: 4;
				bottom: calc(3 * var(--u));
				width: max(calc(16 * var(--u)), 40px);
				height: max(calc(16 * var(--u)), 40px);
				background: url(/examples/ink/ci-same-course-arrow.svg) 0 0 / 200% 100% no-repeat;
				cursor: pointer;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
				-webkit-touch-callout: none;
			}

			.ci-course .key:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			.ci-course .key[data-down='yes'],
			.ci-course .key:active { background-position-x: 100%; }

			.ci-course .key.left { left: calc(5 * var(--u)); }
			.ci-course .key.right { left: calc(5 * var(--u) + max(calc(18 * var(--u)), 44px)); scale: -1 1; }

			.ci-course .key.jump {
				right: calc(5 * var(--u));
				bottom: calc(2.4 * var(--u));
				width: max(calc(18 * var(--u)), 44px);
				height: max(calc(18 * var(--u)), 44px);
				background-image: url(/examples/ink/ci-same-course-a.svg);
			}

			.ci-course .key.restart {
				left: 50%;
				bottom: calc(4.4 * var(--u));
				translate: -50% 0;
				width: max(calc(11 * var(--u)), 30px);
				height: max(calc(11 * var(--u)), 30px);
				background-image: url(/examples/ink/ci-same-course-restart.svg);
			}

			.ci-course[data-busy='yes'] :is(.key.left, .key.right, .key.jump) {
				opacity: 0.45;
			}

			@media (prefers-reduced-motion: no-preference) {
				.ci-course .camera {
					transition: translate 0.45s cubic-bezier(0.4, 0, 0.3, 1);
				}

				.ci-course[data-world='cloud'] .camera {
					transition-duration: 0.7s;
				}

				.ci-course .commit {
					animation: ci-course-go-a calc(var(--ms) * 1ms) ease-out both;
				}

				.ci-course[data-beat='b'] .commit { animation-name: ci-course-go-b; }
				.ci-course:is([data-move='rest'], [data-move='cheer']) .commit { animation: none; }
				.ci-course[data-move='walk'] .commit { animation-timing-function: linear; }
				.ci-course[data-move='walk'][data-beat='a'] .commit { animation-name: ci-course-go-a, ci-course-stride; animation-timing-function: linear, steps(1); }
				.ci-course[data-move='walk'][data-beat='b'] .commit { animation-name: ci-course-go-b, ci-course-stride; animation-timing-function: linear, steps(1); }
				.ci-course[data-move='hurt'][data-beat='a'] .commit { animation-name: ci-course-go-a, ci-course-tumble; }
				.ci-course[data-move='hurt'][data-beat='b'] .commit { animation-name: ci-course-go-b, ci-course-tumble; }
				.ci-course:is([data-move='launch'], [data-move='fall']) .commit { animation-timing-function: cubic-bezier(0.5, 0, 0.9, 0.6); }

				.ci-course .bug[data-fixed='yes'] { animation: ci-course-squash 0.24s 0.16s both; }
				.ci-course .clipboard[data-ticked='yes'] { animation: ci-course-raise 0.4s ease-out both; }
				.ci-course :is(.stamp, .merged)[data-on='yes'] { animation: ci-course-stamp 0.25s 0.2s ease-out both; }
				.ci-course .world.cloud[data-gate='open'] .gate { animation: ci-course-swing 0.5s ease-out both; }
				.ci-course .needs[data-open='yes'] .lock { animation: ci-course-unlock 0.35s ease-out both; }
			}

			@keyframes ci-course-go-a {
				from { translate: calc(var(--fx) * 25 * var(--u)) calc(var(--fy) * -20 * var(--u)); }
				50% { translate: calc(var(--mx) * 25 * var(--u)) calc(var(--my) * -20 * var(--u)); }
				to { translate: calc(var(--tx) * 25 * var(--u)) calc(var(--ty) * -20 * var(--u)); }
			}

			@keyframes ci-course-go-b {
				from { translate: calc(var(--fx) * 25 * var(--u)) calc(var(--fy) * -20 * var(--u)); }
				50% { translate: calc(var(--mx) * 25 * var(--u)) calc(var(--my) * -20 * var(--u)); }
				to { translate: calc(var(--tx) * 25 * var(--u)) calc(var(--ty) * -20 * var(--u)); }
			}

			@keyframes ci-course-wait-a { from { opacity: 0.99; } }
			@keyframes ci-course-wait-b { from { opacity: 0.99; } }
			@keyframes ci-course-stride { from { --frame: 1; } 55% { --frame: 0; } }
			@keyframes ci-course-tumble { from { rotate: 0turn; } to { rotate: -1turn; } }
			@keyframes ci-course-squash { from { background-position-x: 0; scale: 1 1; } 40% { scale: 1.3 0.5; } }
			@keyframes ci-course-raise { 40% { scale: 1.12; } }
			@keyframes ci-course-stamp { from { scale: 2; opacity: 0; } }
			@keyframes ci-course-swing { from { background-position-x: 0; } 50% { scale: 1.04 1; } }
			@keyframes ci-course-unlock { from { translate: 0 calc(1.2 * var(--u)); } }

			.ci-course .sr {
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
