// A goal, a keeper (the build) and a ball carrying one mistake as a code tag: aim anywhere in the goal, the keeper saves it every time and the ball comes back with the mistake struck out and the fix under it.
import { computed, state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { clampAim, current, describe, MISTAKES, nextPoint, poseFor, shoot, START, steer, type View } from './keeper-model.ts';
import { art } from './keeper.art.ts';
import INK from './keeper.ink.svg?url';

const F = art.aimMap;

export default function KeeperAnatomy() @{
	let view = state<View>(START);
	let said = state('');
	let play = state('tour');
	let seen = state('yes');
	let markX = state(START.x);
	let markY = state(START.y);
	let aiming = state('no');
	let held = state(false);
	let moved = state(false);
	let left = state(0);
	let top = state(0);
	let scale = state(1);
	const index = computed(() => current(view));
	const mistake = computed(() => MISTAKES[index]);
	const pose = computed(() => poseFor(view.x, view.y, F.poses));
	const strikeLine = computed(() => art.tag.strikeMarks[index]);
	const fixWash = computed(() => art.tag.fixBands[index]);
	const sceneStyle = computed(() => '--tx:' + view.x + 'px; --ty:' + view.y + 'px; --mx:' + markX + 'px; --my:' + markY + 'px; --sx:' + F.spot.x + 'px; --sy:' + F.spot.y + 'px');

	function fire(x: number, y: number) {
		play = 'touched';
		aiming = 'no';
		const was = view;
		const next = shoot(was, x, y);
		view = next;
		markX = next.x;
		markY = next.y;
		said = describe(next);
	}

	<figure
		class="anatomy keeper"
		onVisible={(event) => {
			const watcher = new IntersectionObserver((entries) => {
				seen = entries.at(-1)?.isIntersecting ? 'yes' : 'no';
			});
			watcher.observe(event.target as Element);
			return () => watcher.disconnect();
		}}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			play = 'touched';
			aiming = 'no';
			held = false;
			view = START;
			markX = START.x;
			markY = START.y;
			said = describe(START);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + art.view.w + ' ' + art.view.h} style={sceneStyle} data-beat={view.beat} data-pose={pose} data-shot={view.shots === 0 ? 'no' : 'yes'} data-play={play} data-seen={seen} data-aiming={aiming}>
			<use class="pencil" href={INK + art.pencil} />
			<use class="ink" href={INK + art.pitch.lines} />
			<use class="ink grass" href={INK + art.pitch.grass} />
			<use class="ink" href={INK + art.pitch.spot} />
			<g
				class="target"
				onClick={(event) => {
					const svg = (event.currentTarget as SVGGElement).ownerSVGElement;
					if (!svg) return;
					const box = svg.getBoundingClientRect();
					const k = art.view.w / box.width;
					fire((event.clientX - box.left) * k, (event.clientY - box.top) * k);
				}}
			>
				<g class="goal">
					<path class="mouth" d={art.goal.mouth} />
					<use class="net" href={INK + art.goal.net} />
					<use class="ink faint-ink" href={INK + art.goal.back} />
					<use class="post" href={INK + art.goal.frame} />
					<use class="hatch" href={INK + art.goal.shade} />
					<use class="ink" href={INK + art.goal.ink} />
				</g>
				<g class="keeper-body">
					@for (const pose of art.poses; key pose.name) {
						<g class={'pose pose-' + pose.name} style={pose.style}>
							<use class="kit" href={INK + pose.legFill} />
							<use class="boot" href={INK + pose.boots} />
							<use class="ink" href={INK + pose.legInk} />
							<use class="jersey" href={INK + pose.torso} />
							<use class="shorts" href={INK + pose.shorts} />
							<use class="hatch" href={INK + pose.bodyHatch} />
							<use class="ink" href={INK + pose.bodyInk} />
							<use class="jersey" href={INK + pose.armFill} />
							<use class="ink" href={INK + pose.armInk} />
							<use class="glove" href={INK + pose.gloves} />
							<use class="glove-wash" href={INK + pose.catchGloves} />
							<use class="ink" href={INK + pose.gloveInk} />
							<use class="skin" href={INK + pose.head} />
							<use class="hair" href={INK + pose.hair} />
							<use class="hatch" href={INK + pose.hairHatch} />
							<use class="ink" href={INK + pose.headInk} />
						</g>
					}
				</g>
			</g>
			<g class="tag">
				<use class="hatch deep" href={INK + art.tag.shadow} />
				<use class="ink" href={INK + art.tag.string} />
				<use class="paper" href={INK + art.tag.body} />
				<use class="ink" href={INK + art.tag.ink} />
				<g class="was">
					<use class="error" href={INK + art.tag.cross} transform={'translate(' + art.tag.markX + ' ' + (art.tag.rows.one - 2) + ')'} />
					<text class="code" x={art.tag.textX} y={art.tag.rows.one}>{mistake.before}</text>
				</g>
				<g class="done">
					<use class="error" href={INK + art.tag.cross} transform={'translate(' + art.tag.markX + ' ' + (art.tag.rows.first - 2) + ')'} />
					<text class="code struck" x={art.tag.textX} y={art.tag.rows.first}>{mistake.before}</text>
					<use class="red-strike" href={INK + strikeLine.d} style={'--l:' + strikeLine.length} />
					<g class="fix-wash">
						<use class="wash" href={INK + fixWash.wash} />
						<use class="wash pool" href={INK + fixWash.pool} />
						<use class="wash-edge" href={INK + fixWash.edge} />
					</g>
					<g class="fixed">
						<use class="ink" href={INK + art.tag.tick} transform={'translate(' + art.tag.markX + ' ' + (art.tag.rows.second + 1) + ')'} />
						<text class="code" x={art.tag.textX} y={art.tag.rows.second}>{mistake.after}</text>
					</g>
				</g>
			</g>
			<g
				class="kick"
				role="button"
				tabindex="0"
				aria-label="Shoot the ball. Arrow keys aim anywhere in the goal, Shift for bigger steps, Enter shoots."
				onPointerDown={(event) => {
					capture(event);
					play = 'touched';
					const svg = (event.currentTarget as SVGGElement).ownerSVGElement;
					const box = svg ? svg.getBoundingClientRect() : null;
					left = box ? box.left : 0;
					top = box ? box.top : 0;
					scale = box ? art.view.w / box.width : 1;
					moved = false;
					held = true;
				}}
				onPointerMove={(event) => {
					if (!held) return;
					const x = (event.clientX - left) * scale;
					const y = (event.clientY - top) * scale;
					if (Math.hypot(x - F.spot.x, y - F.spot.y) < F.ballR * 1.5) return;
					const [ax, ay] = clampAim(x, y);
					moved = true;
					aiming = 'yes';
					markX = ax;
					markY = ay;
				}}
				onPointerUp={() => {
					if (!held) return;
					held = false;
					const was = view;
					const [px, py] = nextPoint(was);
					const mx = markX;
					const my = markY;
					if (moved) fire(mx, my);
					else fire(px, py);
				}}
				onPointerCancel={() => {
					held = false;
					aiming = 'no';
				}}
				onTouchMove={(event) => event.preventDefault()}
				onKeyDown={(event) => {
					if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown') {
						event.preventDefault();
						play = 'touched';
						const fromX = markX;
						const fromY = markY;
						const [nx, ny] = steer(fromX, fromY, event.key, event.shiftKey);
						markX = nx;
						markY = ny;
						aiming = 'yes';
					} else if (event.key === 'Enter' || event.key === ' ') {
						event.preventDefault();
						const was = view;
						const [px, py] = nextPoint(was);
						const mx = markX;
						const my = markY;
						const ready = aiming;
						if (ready === 'yes') fire(mx, my);
						else fire(px, py);
					}
				}}
			>
				<path class="grab" d={F.hit} />
				<g transform={'translate(' + F.spot.x + ' ' + F.spot.y + ')'}>
					<use class="hatch ball-shadow" href={INK + art.ball.shadow} />
					<g class="ball">
						<g class="ball-art">
							<g class="ball-wash">
								<use class="press-wash" href={INK + art.ball.wash.wash} />
								<use class="press-wash pool" href={INK + art.ball.wash.pool} />
							</g>
							<use class="leather" href={INK + art.ball.body} />
							<use class="patch" href={INK + art.ball.patches} />
							<use class="hatch" href={INK + art.ball.shade} />
							<use class="ink" href={INK + art.ball.ink} />
						</g>
					</g>
				</g>
			</g>
			<g class="aim-mark">
				<use class="pencil strong" href={INK + art.aim} />
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a football goal with a net, a goalkeeper in gloves, and a ball on the penalty spot. A paper tag tied to the ball
			carries one mistake from this section as code, such as let cart = 0. Drag from the ball to aim anywhere in the goal, click a spot in
			the goal, press the ball, or use the arrow keys to aim and Enter to shoot. The keeper dives wherever it goes and saves it every time;
			the ball comes back, the mistake is struck through in red, and the fix is written under it, such as let cart = state(0). Each shot
			carries the next mistake. Escape starts again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.keeper {
				margin: var(--space-m) 0;
				-webkit-user-select: none;
				user-select: none;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				--sheet: var(--figure-sheet);
				--shade-ink: var(--ink);

				html.dark & {
					--shade-ink: var(--figure-hatch);
				}
			}

			.ink {
				fill: var(--ink);
			}

			.faint-ink {
				opacity: 0.5;
			}

			.grass {
				opacity: 0.55;
			}

			.error {
				fill: var(--figure-error);
			}

			.paper,
			.post,
			.kit,
			.glove {
				fill: var(--sheet);
			}

			.jersey {
				fill: var(--figure-kraft);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.8;
			}

			.deep {
				stroke: var(--shade-ink);
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.5;

				html.dark & {
					opacity: 0.32;
				}
			}

			.pencil.strong {
				stroke-width: 1.3;
				opacity: 1;
			}

			.target {
				cursor: crosshair;
			}

			.mouth {
				fill: transparent;
			}

			.net {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.5;
				stroke-linecap: round;
				stroke-linejoin: round;
				opacity: 0.42;
				transition: opacity 200ms ease;
			}

			.shorts,
			.boot {
				fill: var(--ink);
			}

			.shorts {
				opacity: 0.15;
			}

			.skin {
				fill: color-mix(in oklch, var(--pink) 28%, color-mix(in oklch, var(--yellow) 22%, var(--cream)));
			}

			.hair {
				fill: var(--on-accent);
				opacity: 0.85;
			}

			.pose .hatch {
				opacity: 0.6;
			}

			html.dark .pose {
				--sheet: var(--cream);
			}

			html.dark .pose .jersey {
				fill: color-mix(in oklch, var(--highlight) 22%, var(--cream));
			}

			html.dark .pose .ink,
			html.dark .pose .boot,
			html.dark .pose .shorts {
				fill: var(--on-accent);
			}

			html.dark .pose .hatch {
				stroke: var(--on-accent);
			}

			html.dark .struck {
				opacity: 1;
			}

			.glove-wash {
				fill: color-mix(in oklch, var(--yellow) 85%, var(--cream));
				opacity: 0;
			}

			.pose {
				opacity: 0;
			}

			.scene[data-shot='no'] .pose-ready,
			.scene[data-shot='yes'] .pose-point {
				opacity: 1;
			}

			.keeper-body .pose {
				transition: translate 160ms ease;
			}

			.code {
				font-family: var(--font-mono);
				font-variation-settings: 'MONO' 1, 'CASL' 1;
				font-size: 21px;
				font-weight: 700;
				fill: var(--ink);
				white-space: pre;
			}

			.struck {
				opacity: 0.72;
			}

			.fixed .code {
				fill: var(--on-accent);
			}

			.red-strike {
				fill: none;
				stroke: var(--figure-error);
				stroke-width: 2;
				stroke-linecap: round;
				stroke-dasharray: var(--l);
			}

			.was,
			.done {
				opacity: 0;
			}

			.scene[data-shot='no'] .was,
			.scene[data-shot='yes'] .done {
				opacity: 1;
			}

			.wash {
				fill: var(--yellow);
				stroke: var(--yellow);
				stroke-width: 1.2;
				opacity: 0.85;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in oklch, var(--yellow) 85%, var(--cream));
					stroke: color-mix(in oklch, var(--yellow) 85%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.wash.pool {
				fill: var(--marker);
				stroke: none;
				opacity: 0.5;
			}

			.wash-edge {
				fill: var(--highlight);
				opacity: 0.6;
			}

			.kick {
				cursor: grab;
				outline: none;
				touch-action: none;
			}

			.grab {
				fill: transparent;
			}

			.leather {
				fill: color-mix(in oklch, var(--pink) 30%, var(--cream));
			}

			.patch {
				fill: var(--on-accent);
			}

			.ball .ink {
				fill: var(--on-accent);
			}

			.ball .hatch {
				stroke: var(--on-accent);
			}

			.press-wash {
				fill: var(--pink);
				stroke: var(--pink);
				stroke-width: 1.2;
				opacity: 0.7;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in oklch, var(--pink) 60%, var(--cream));
					stroke: color-mix(in oklch, var(--pink) 60%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.press-wash.pool {
				stroke: none;
				opacity: 0.45;
			}

			.kick:focus-visible .grab {
				stroke: var(--ink);
				stroke-width: 1.2;
				stroke-dasharray: 3 3;
			}

			.ball,
			.ball-shadow {
				pointer-events: none;
			}

			.ball-art {
				transition: transform 180ms ease;
			}

			.aim-mark {
				pointer-events: none;
				opacity: 0;
				transform: translate(var(--mx), var(--my));
			}

			.scene[data-aiming='yes'] .aim-mark {
				opacity: 1;
			}

			.scene[data-play='tour'][data-seen='yes'] .ball-art {
				animation: rock 2600ms ease-in-out infinite;
			}

			@keyframes rock {
				0%,
				60%,
				100% {
					transform: rotate(0deg);
				}

				70% {
					transform: rotate(-9deg) translateY(-1px);
				}

				85% {
					transform: rotate(7deg);
				}
			}

			@media (hover: hover) {
				.kick:hover .ball-art {
					transform: translateY(-3px) rotate(-6deg);
				}

				.goal:hover .net {
					opacity: 0.7;
				}

				.keeper-body:hover .pose {
					translate: 0 -3px;
				}

				.tag:hover {
					transform: rotate(-1deg);
					transform-box: fill-box;
					transform-origin: 50% 0;
				}
			}

			.scene[data-beat='odd'] {
				--fly: fly-a;
				--start: start-a;
				--dive: dive-a;
				--end: end-a;
				--glow: glow-a;
				--away: away-a;
				--back: back-a;
				--dim: dim-a;
				--strike: strike-a;
				--fix-in: fix-in-a;
			}

			.scene[data-beat='even'] {
				--fly: fly-b;
				--start: start-b;
				--dive: dive-b;
				--end: end-b;
				--glow: glow-b;
				--away: away-b;
				--back: back-b;
				--dim: dim-b;
				--strike: strike-b;
				--fix-in: fix-in-b;
			}

			.scene[data-shot='yes'] .ball {
				animation: var(--fly) 1100ms cubic-bezier(0.3, 0.6, 0.4, 1) both;
			}

			.scene[data-shot='yes'] .ball-shadow {
				animation: var(--dim) 1100ms linear both;
			}

			.scene[data-shot='yes'] .pose-ready {
				animation: var(--start) 1100ms linear both;
			}

			.scene[data-shot='yes'] .pose-point {
				animation: var(--end) 1100ms linear both;
			}

			.scene[data-shot='yes'][data-pose='left0'] .pose-left0,
			.scene[data-shot='yes'][data-pose='left1'] .pose-left1,
			.scene[data-shot='yes'][data-pose='left2'] .pose-left2,
			.scene[data-shot='yes'][data-pose='left3'] .pose-left3,
			.scene[data-shot='yes'][data-pose='left4'] .pose-left4,
			.scene[data-shot='yes'][data-pose='right0'] .pose-right0,
			.scene[data-shot='yes'][data-pose='right1'] .pose-right1,
			.scene[data-shot='yes'][data-pose='right2'] .pose-right2,
			.scene[data-shot='yes'][data-pose='right3'] .pose-right3,
			.scene[data-shot='yes'][data-pose='right4'] .pose-right4,
			.scene[data-shot='yes'][data-pose='scoop'] .pose-scoop,
			.scene[data-shot='yes'][data-pose='chest'] .pose-chest,
			.scene[data-shot='yes'][data-pose='chin'] .pose-chin,
			.scene[data-shot='yes'][data-pose='face'] .pose-face,
			.scene[data-shot='yes'][data-pose='brow'] .pose-brow,
			.scene[data-shot='yes'][data-pose='overhead'] .pose-overhead {
				animation: var(--dive) 1100ms linear both;
			}

			.scene[data-shot='yes'][data-pose='left0'] .pose-left0 .glove-wash,
			.scene[data-shot='yes'][data-pose='left1'] .pose-left1 .glove-wash,
			.scene[data-shot='yes'][data-pose='left2'] .pose-left2 .glove-wash,
			.scene[data-shot='yes'][data-pose='left3'] .pose-left3 .glove-wash,
			.scene[data-shot='yes'][data-pose='left4'] .pose-left4 .glove-wash,
			.scene[data-shot='yes'][data-pose='right0'] .pose-right0 .glove-wash,
			.scene[data-shot='yes'][data-pose='right1'] .pose-right1 .glove-wash,
			.scene[data-shot='yes'][data-pose='right2'] .pose-right2 .glove-wash,
			.scene[data-shot='yes'][data-pose='right3'] .pose-right3 .glove-wash,
			.scene[data-shot='yes'][data-pose='right4'] .pose-right4 .glove-wash,
			.scene[data-shot='yes'][data-pose='scoop'] .pose-scoop .glove-wash,
			.scene[data-shot='yes'][data-pose='chest'] .pose-chest .glove-wash,
			.scene[data-shot='yes'][data-pose='chin'] .pose-chin .glove-wash,
			.scene[data-shot='yes'][data-pose='face'] .pose-face .glove-wash,
			.scene[data-shot='yes'][data-pose='brow'] .pose-brow .glove-wash,
			.scene[data-shot='yes'][data-pose='overhead'] .pose-overhead .glove-wash {
				animation: var(--glow) 1100ms linear both;
			}

			.scene[data-shot='yes'] .was {
				animation: var(--away) 1100ms linear both;
			}

			.scene[data-shot='yes'] .done {
				animation: var(--back) 1100ms linear both;
			}

			.scene[data-shot='yes'] .red-strike {
				animation: var(--strike) 1100ms linear both;
			}

			.scene[data-shot='yes'] .fixed,
			.scene[data-shot='yes'] .fix-wash {
				animation: var(--fix-in) 1100ms ease-out both;
			}

			@keyframes fly-a {
				0% {
					transform: translate(0, 0) scale(1);
				}

				12% {
					transform: translate(calc((var(--tx) - var(--sx)) * 0.5), calc((var(--ty) - var(--sy)) * 0.5 - 28px)) scale(0.9);
				}

				24%,
				58% {
					transform: translate(calc(var(--tx) - var(--sx)), calc(var(--ty) - var(--sy))) scale(0.78);
				}

				78% {
					transform: translate(calc((var(--tx) - var(--sx)) * 0.45), calc((var(--ty) - var(--sy)) * 0.5 - 70px)) scale(0.9);
				}

				100% {
					transform: translate(0, 0) scale(1);
				}
			}

			@keyframes fly-b {
				0% {
					transform: translate(0, 0) scale(1);
				}

				12% {
					transform: translate(calc((var(--tx) - var(--sx)) * 0.5), calc((var(--ty) - var(--sy)) * 0.5 - 28px)) scale(0.9);
				}

				24%,
				58% {
					transform: translate(calc(var(--tx) - var(--sx)), calc(var(--ty) - var(--sy))) scale(0.78);
				}

				78% {
					transform: translate(calc((var(--tx) - var(--sx)) * 0.45), calc((var(--ty) - var(--sy)) * 0.5 - 70px)) scale(0.9);
				}

				100% {
					transform: translate(0, 0) scale(1);
				}
			}

			@keyframes dim-a {
				5%,
				92% {
					opacity: 0.15;
				}
			}

			@keyframes dim-b {
				5%,
				92% {
					opacity: 0.15;
				}
			}

			@keyframes start-a {
				0%,
				10% {
					opacity: 1;
				}

				11%,
				100% {
					opacity: 0;
				}
			}

			@keyframes start-b {
				0%,
				10% {
					opacity: 1;
				}

				11%,
				100% {
					opacity: 0;
				}
			}

			@keyframes dive-a {
				0%,
				10% {
					opacity: 0;
					transform: translate(var(--fx), var(--fy));
				}

				11% {
					opacity: 1;
					transform: translate(var(--fx), var(--fy));
				}

				24%,
				80% {
					opacity: 1;
					transform: translate(calc(var(--tx) - var(--px)), calc(var(--ty) - var(--py)));
				}

				81%,
				100% {
					opacity: 0;
					transform: translate(calc(var(--tx) - var(--px)), calc(var(--ty) - var(--py)));
				}
			}

			@keyframes dive-b {
				0%,
				10% {
					opacity: 0;
					transform: translate(var(--fx), var(--fy));
				}

				11% {
					opacity: 1;
					transform: translate(var(--fx), var(--fy));
				}

				24%,
				80% {
					opacity: 1;
					transform: translate(calc(var(--tx) - var(--px)), calc(var(--ty) - var(--py)));
				}

				81%,
				100% {
					opacity: 0;
					transform: translate(calc(var(--tx) - var(--px)), calc(var(--ty) - var(--py)));
				}
			}

			@keyframes end-a {
				0%,
				80% {
					opacity: 0;
				}

				81%,
				100% {
					opacity: 1;
				}
			}

			@keyframes end-b {
				0%,
				80% {
					opacity: 0;
				}

				81%,
				100% {
					opacity: 1;
				}
			}

			@keyframes glow-a {
				0%,
				22% {
					opacity: 0;
				}

				27%,
				62% {
					opacity: 1;
				}

				80% {
					opacity: 0;
				}
			}

			@keyframes glow-b {
				0%,
				22% {
					opacity: 0;
				}

				27%,
				62% {
					opacity: 1;
				}

				80% {
					opacity: 0;
				}
			}

			@keyframes away-a {
				0%,
				80% {
					opacity: 1;
				}

				84%,
				100% {
					opacity: 0;
				}
			}

			@keyframes away-b {
				0%,
				80% {
					opacity: 1;
				}

				84%,
				100% {
					opacity: 0;
				}
			}

			@keyframes back-a {
				0%,
				84% {
					opacity: 0;
				}
			}

			@keyframes back-b {
				0%,
				84% {
					opacity: 0;
				}
			}

			@keyframes strike-a {
				0%,
				86% {
					stroke-dashoffset: var(--l);
				}

				94%,
				100% {
					stroke-dashoffset: 0;
				}
			}

			@keyframes strike-b {
				0%,
				86% {
					stroke-dashoffset: var(--l);
				}

				94%,
				100% {
					stroke-dashoffset: 0;
				}
			}

			@keyframes fix-in-a {
				0%,
				92% {
					opacity: 0;
					clip-path: inset(0 100% 0 0);
				}

				100% {
					opacity: 1;
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes fix-in-b {
				0%,
				92% {
					opacity: 0;
					clip-path: inset(0 100% 0 0);
				}

				100% {
					opacity: 1;
					clip-path: inset(0 0 0 0);
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
					animation: none !important;
					transition: none !important;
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
