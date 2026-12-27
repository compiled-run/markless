import { computed, state } from '@markless/core';
import { active, advance, aim, arm, finish, fire, move, plan, ready, start, type Shot } from './bank.ts';
import { art } from './pool.art.ts';
import INK from './pool.ink.svg?url';

export default function Pool() @{
	let shot = state<Shot>(ready());
	const line = computed(() => plan(shot));

	function change(next: Shot) {
		const wake = active(next) && !active(shot);
		shot = next;
		if (wake) requestAnimationFrame(function tick(now) {
			if (!active(shot)) return;
			shot = advance(shot, now);
			if (active(shot)) requestAnimationFrame(tick);
		});
	}

	function release(event: PointerEvent) {
		change(finish(shot, event, matchMedia('(prefers-reduced-motion: reduce)').matches));
	}

	<figure class="anatomy" data-build-figure="pool"
		data-phase={shot.phase}
		data-finished={line.finished}
		data-dropped={line.dropped}
		data-held={line.grip}
		data-contact={line.contacts}
		data-bank={line.banks}
		data-pocket={line.pocket}
		style={line.style}
	>
		<svg viewBox="0 0 700 380" aria-hidden="true">
			@for (const piece of art; key piece.name) {
				<g class={piece.name + '-mask'}>
					<g class={piece.name}>
						<g transform="scale(2)">
							@for (const layer of piece.layers; key layer.id) {
								<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
							}
						</g>
					</g>
				</g>
			}
			<g class="guide">
				<path d={line.approach} stroke-dasharray="3 6" stroke-width="2" />
				<path d={line.guide} stroke-dasharray="10 10 8 9" />
				<path d={line.dots} fill="var(--pool-gold)" />
				<path d={line.arrow} stroke-width="3.2" />
			</g>
			<g class="meter">
				<path d="M329 325 Q479 322 632 325 Q651 326 650 345 Q650 363 631 364 L328 364 Q309 364 309 345 Q309 325 329 325Z" fill="var(--pool-shine)" stroke-width="2" />
				<text x="324" y="352">Power</text>
				<path d="M405 335 Q522 334 635 335 L635 354 L405 354 Z" fill="var(--pool-rail)" stroke-width="1.6" />
				<path class="fill" d="M406 336 L634 336 L634 353 L406 353 Z" fill="var(--pool-sleeve)" />
				<path d="M451 335l0 7 M497 335l0 8 M543 335l0 7 M589 335l0 8" stroke-width="2" />
			</g>
		</svg>
		<button
			class="shot"
			type="button"
			aria-label="Aim with the arrow keys. Hold Space or Enter for power, release to shoot. Escape resets the table."
			onPointerDown={(event) => change(start(shot, event))}
			onPointerMove={(event) => {
				if (shot.phase === 'cue') change(move(shot, event));
			}}
			onPointerUp={release}
			onPointerCancel={release}
			onLostPointerCapture={release}
			onClick={(event) => {
				if (!event.detail) change(fire(shot, event.timeStamp, matchMedia('(prefers-reduced-motion: reduce)').matches));
			}}
			onKeyDown={(event) => {
				if (event.key === 'Escape') change(ready());
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					if (!event.repeat) change(arm(shot, event.timeStamp));
				}
				if (event.key === 'ArrowUp' || event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowDown') {
					event.preventDefault();
					const less = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
					change(aim(shot, (less ? -1 : 1) * (event.shiftKey ? .25 : 2)));
				}
			}}
			onKeyUp={(event) => {
				if ((event.key === 'Enter' || event.key === ' ') && shot.phase === 'armed') {
					event.preventDefault();
					change(fire(shot, event.timeStamp, matchMedia('(prefers-reduced-motion: reduce)').matches));
				}
			}}
			onBlur={() => {
				if (shot.phase === 'armed') change(ready(shot.angle, shot.layout));
			}}
		/>
		<div class="tools">
			<button type="button" class="reset" onClick={() => change(ready())}>
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<path d="M4 10 C6 -1 21 1 21 12 C21 23 6 24 3 15 M4 3 L4 10 L11 9" />
				</svg>
				Reset
			</button>
		</div>
		<figcaption aria-live="polite">
			{shot.phase === 'played' ? (line.scratch ? 'Scratch! The cue ball went into the ' + line.scratch + ' pocket.' : line.pocket ? 'The nine ball dropped into the ' + line.pocket + ' pocket.' : line.contacts ? 'The nine ball stopped on the felt. Aim again.' : 'You missed the nine. Aim again.') : shot.phase === 'rolling' ? 'Shot in motion.' : 'Aiming ' + Math.round(shot.angle) + ' degrees.'}
		</figcaption>

		<style>
			figure {
				--pool-rail: color-mix(in oklch, var(--cream) 58%, oklch(80% .07 70));
				--pool-wood: color-mix(in oklch, var(--cream) 22%, oklch(68% .08 62));
				--pool-sleeve: color-mix(in oklch, var(--pool-wood) 63%, var(--pink));
				--pool-felt: color-mix(in oklch, var(--cream) 60%, oklch(83% .081 49));
				--pool-shine: color-mix(in srgb, var(--cream) 45%, white);
				--pool-gold: color-mix(in srgb, var(--yellow) 73%, var(--pool-wood));
				--graphite: color-mix(in srgb, var(--on-accent) 62%, transparent);
				--pool-shadow: color-mix(in srgb, var(--on-accent) 16%, transparent);
				position: relative;
				container-type: inline-size;
				margin: var(--space-m) 0;
				user-select: none;
				-webkit-user-select: none;
			}
			svg { display: block; width: 100%; stroke-width: .42; stroke-linecap: round; pointer-events: none; }
			.guide { fill: none; stroke: var(--on-accent); stroke-width: 2.8; stroke-linejoin: round; }
			.tools { display: flex; justify-content: flex-end; height: 44px; }
			.shot {
				position: absolute;
				left: var(--grip-x);
				top: var(--grip-y);
				translate: -50% -50%;
				rotate: calc(var(--heading) - 38.8deg);
				width: max(var(--grip-width), 44px);
				height: max(4.5cqw, 40px);
				border: none;
				padding: 0;
				background: none;
				cursor: grab;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
			}
			[data-held] .shot { cursor: grabbing; }
			[data-phase=rolling] .shot, [data-finished=true] .shot { pointer-events: none; }
			.reset {
				display: flex;
				align-items: center;
				gap: .36em;
				padding: 0 .85rem;
				font: 600 1rem 'Shantell Sans', cursive;
				cursor: pointer;
				border: 0;
				background: none;
				color: var(--ink);
			}
			.reset:hover { text-decoration: underline; text-underline-offset: .2em; }
			.reset svg { width: 1em; fill: none; stroke: currentColor; stroke-width: 2; }
			button:focus-visible { outline: 2px dashed var(--ink); }
			figcaption { position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden; }
			.cue {
				transform-origin: 245px 204px;
				rotate: var(--heading);
				transform: rotate(-38.8deg) scaleX(var(--reach)) rotate(38.8deg);
				translate: var(--pull);
			}
			.white-mask { clip-path: var(--white-mask); }
			.nine-mask, .number-mask { clip-path: var(--nine-mask); }
			.white { translate: var(--white); opacity: var(--white-light); }
			.nine, .number { translate: var(--nine); opacity: var(--nine-light); }
			.number { transform-origin: 317px 146px; rotate: var(--turn); }
			[data-phase=rolling] .cue, [data-finished=true] .cue { opacity: 0; }
			.meter { stroke: var(--on-accent); opacity: 0; }
			[data-held] .meter { opacity: 1; }
			.meter text { fill: var(--on-accent); font: 750 22px 'Shantell Sans', cursive; }
			.fill { transform-origin: 406px 345px; scale: var(--charge) 1; }
			@media (prefers-reduced-motion: no-preference) {
				[data-phase=rolling] .cue { animation: strike 290ms ease-out; }
				@keyframes strike {
					0% { opacity: 1; translate: var(--pull); }
					27% { opacity: 1; translate: var(--contact); }
					100% { opacity: 0; translate: var(--pull); }
				}
			}
		</style>
	</figure>
}
