import { computed, state } from '@markless/core';
import { DEVICES, WROTE } from '../devices/model.ts';
import { advance, birdX, flap, initial, moving, scene, screens, switchTo } from './flight.ts';
import '../home-round/palette.css';
import ICON from '../home-devices-round/devices.ink.svg?url';
import CASE from '../home-devices-round/cases.ink.svg?url';
import INK from './flight.ink.svg?url';

const events = DEVICES.map(device => device.key === 'mac' ? 'button ' + device.press : device.press + ' event');
const labels = ['Browser', 'iOS', 'macOS'];

export default function Flight({
	course = 'coffee',
	art = INK,
	path = 0,
	goal = 'through the cups',
}: { course?: string; art?: string; path?: number; goal?: string }) @{
	let bird = state(initial);
	const view = computed(() => scene(bird, path));

	function fly() {
		const launch = !moving(bird);
		bird = flap(bird, performance.now(), path);
		if (launch) requestAnimationFrame(function tick(now) {
			if (!moving(bird)) return;
			bird = advance(bird, now, path);
			if (moving(bird)) requestAnimationFrame(tick);
		});
	}

	<figure class="anatomy cafe-ink flight" data-course={course} data-platform={bird.screen}>
		<div class="stage">
			<div class="frame">
				<svg viewBox="0 0 420 260" aria-hidden="true">
					<use href={CASE + '#' + bird.screen} />
					@if (bird.screen === 'browser') {
						<text class="address" x="221" y="26">coffeebird.example</text>
					}
				</svg>
				<button type="button" class="sky" onClick={fly}
					onKeyDown={(event) => {
						if (event.repeat && (event.key === ' ' || event.key === 'Enter')) event.preventDefault();
					}}
					data-phase={bird.phase} data-beat={bird.beats} data-score={bird.score}
					data-lost={bird.phase === 'over' || bird.phase === 'falling' ? 'yes' : 'no'}
					data-stroke={bird.beats % 2}
					aria-label={bird.phase === 'ready' ? 'Tap to fly. Keep tapping to flap ' + goal + '.' : bird.phase === 'flying' ? 'Flap' : 'Fly again'}
				>
					<svg viewBox="0 0 600 304" preserveAspectRatio="xMidYMid slice" style={view} aria-hidden="true">
						<use class="sun" href={INK + '#sun'} />
						<use class="moon" href={INK + '#moon'} />
						<g class="far">
							@for (const start of [0, 600]; key start) {
								<g transform={'translate(' + start + ' 0)'}>
									<use href={INK + '#cloud'} transform="translate(47 115) scale(.7)" />
									<use href={INK + '#cloud'} transform="translate(253 53) scale(.6)" />
									<use href={INK + '#cloud'} transform="translate(478 143)" />
									<use href={art + '#far'} />
								</g>
							}
						</g>
						<g class="near">
							<use href={art + '#near'} />
							<use href={art + '#near'} x="600" />
						</g>
						@for (const slot of [0, 1, 2, 3]; key slot) {
							<g style={'translate:var(--x' + slot + ') 0'}>
								<g style={'translate:0 var(--top' + slot + ')'}>
									<use href={art + (course === 'coffee' ? '#cups' : '#top')} transform="rotate(180)" />
								</g>
								<use href={art + (course === 'coffee' ? '#cups' : '#base')} style={'translate:0 var(--base' + slot + ')'} />
							</g>
						}
						<use href={art + '#floor'} />
						<g transform={'translate(' + birdX + ' 0)'}>
							<g class="height">
								<g class="courier">
									<use href={INK + '#bird'} />
									<g transform="translate(-6 -1)">
										<use class="wing" href={INK + '#wing'} />
									</g>
									<g transform="translate(1 19)">
										<use class="cup" href={INK + '#delivery'} />
									</g>
								</g>
							</g>
						</g>
						@if (bird.phase === 'ready') {
							<g>
								<text class="prompt" x="136" y="73">Tap to fly</text>
								<path class="route" d="M196 146Q245 98 302 144" stroke-dasharray="5 10" />
								<path class="route" d="M296 129L308 149 286 147" />
							</g>
						}
						@if (bird.phase === 'over' || bird.phase === 'falling') {
							<g class="again">
								<path d="M29 93Q31 81 48 82L226 80Q244 80 245 95L244 155Q242 166 227 166L44 168Q26 168 28 151Z" fill="#fff1d5" stroke="#43291e" stroke-width="3"/>
								<text x="137" y="117">Fly again</text>
								<text class="record" x="137" y="149">{'Score ' + bird.score + '  ·  Best ' + bird.best[bird.screen]}</text>
							</g>
						} @else {
							@if (bird.phase === 'flying') {
								<g>
									<path d="M40 14L104 13Q114 13 114 23L113 52Q113 60 103 60L39 61Q30 60 30 51L31 24Q31 15 40 14Z" fill="#fff1d5" stroke="#43291e" stroke-width="2.5" />
									<text x="72" y="48">{bird.score}</text>
								</g>
							}
						}
					</svg>
				</button>
			</div>
			<div role="group" class="targets" aria-label="Choose a device">
				@for (const target of screens; key target) {
					<button type="button" class="device" aria-pressed={target === bird.screen}
						onClick={() => bird = switchTo(bird, target)}>
						<svg viewBox="0 0 60 48" aria-hidden="true">
							<use href={ICON + '#' + target} />
						</svg>
						<span>{labels[screens.indexOf(target)]}</span>
					</button>
				}
			</div>
		</div>
		<figcaption>
			<code>{WROTE}</code>
			<svg viewBox="0 0 65 24" aria-label="becomes">
				<path d="M2 15 Q28 3 59 13 M47 3 Q53 10 61 13 L46 20" stroke="currentColor" fill="none" stroke-width="2.5" stroke-linecap="round" />
			</svg>
			<code aria-live="polite">{events[screens.indexOf(bird.screen)]}</code>
			<span class="result" aria-live="polite">{bird.phase === 'over' ? 'Score ' + bird.score + ', best ' + bird.best[bird.screen] : ''}</span>
		</figcaption>
		<style>
			figure {
				--cloud: #fff8e7;
				--horizon: #ecc09b;
				--sun: #ffd671;
				--sun-edge: #cf8548;
				--pane: #f9debf;
				--roof: #c98162;
				--line: #794734;
				--wall: #f7c897;
				--lit: #ffe8be;
				--handle: #ffebd1;
				--ground: #cb8864;
				--sky: var(--day-sky, linear-gradient(#ffdebb, #fff1d6 60%, #f6bc83));
				--letter: #39281e;
				max-width: 48rem;
				margin: 1.4rem auto 1.7rem;
				user-select: none;
				-webkit-user-select: none;
			}
			html.dark figure {
				--sky: var(--night-sky, linear-gradient(#332639, #654357 56%, #d2896b));
				--cloud: #876470;
				--horizon: #795164;
				--pane: #da9963;
				--wall: #5b3944;
				--roof: #472f37;
				--line: #311e2a;
				--lit: #ffda7b;
				--ground: #865349;
				--handle: #684555;
				--letter: #fff2d5;
			}
			.stage { display:flex; align-items:center; gap:1.45rem; }
			.frame { flex:1; width:100%; position:relative; }
			svg { width:100%; display:block; pointer-events:none; }
			text { font:750 32px 'Shantell Sans',cursive; text-anchor:middle; fill:#39281e; }
			.address { font-size:11.5px; font-weight:500; }
			button {
				padding:0; margin:0; background:none; border:0; cursor:pointer;
				-webkit-tap-highlight-color:transparent;
			}
			button:focus-visible { outline: 2px dashed var(--ink); outline-offset: 2px; }
			.sky {
				position:absolute; top:15%; left:1.7%; width:93.7%; height:75.8%; border-radius:0 0 2.4% 2.4% / 0 0 4.7% 4.7%;
				overflow:hidden; touch-action:manipulation; background:var(--sky);
			}
			.sky svg { height:100%; }
			[data-platform="phone"] .sky { left:2.98%; width:93.57%; top:10.58%; height:74.23%; border-radius:6.2% / 12.6%; }
			[data-platform="phone"] .sky::after {
				content:""; position:absolute; left:1.5%; top:36%; width:2.55%; height:28%; border-radius:50% / 10%;
				background:radial-gradient(circle closest-side at 50% 83%,#c9bba6 38%,#322923 46%); pointer-events:none;
			}
			[data-platform="mac"] .sky { left:5.1%; width:89.05%; top:4.8%; height:72%; border-radius:2.3% / 4.5%; }
			.sun, html.dark .moon { display:inline; }
			.moon, html.dark .sun { display:none; }
			.far { translate:var(--far) 0; }
			.near { translate:var(--near) 0; }
			.height { translate:0 var(--lift); }
			.courier { rotate:var(--tilt); }
			[data-phase="ready"] .courier { scale:1.58; rotate:-8deg; }
			[data-phase="flying"] .cup { rotate:calc(-.65 * var(--tilt)); }
			[data-phase="over"] .courier { rotate:60deg; }
			.prompt { fill:var(--letter); }
			.route { fill:none; stroke:var(--letter); stroke-width:3; stroke-linecap:round; stroke-linejoin:round; }
			.record { font-size:21px; font-weight:600; }
			.result { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden; }
			.targets { display:flex; flex-direction:column; align-items:center; gap:1.1rem; }
			.device { display:grid; place-items:center; color:var(--ink); font:650 1rem/1.6 'Shantell Sans',cursive; }
			.device svg { width:3.1rem; }
			.device span { padding-inline:.42em; }
			.device[aria-pressed="true"] span { background:var(--yellow); color:var(--on-accent); border-radius:46% 28% 41% 33%; }
			figcaption { display:flex; gap:.65rem; justify-content:center; align-items:center; margin:.55rem 0 0; }
			figcaption svg { width:2.7rem; }
			figcaption code { color:var(--ink); background:none; font:650 1rem/1.6 'Shantell Sans',cursive; padding:0 .16rem; }
			figcaption code:last-of-type { background:linear-gradient(transparent 65%,#ce795775 65% 94%,transparent 94%); }
			@media (prefers-reduced-motion:no-preference) {
				[data-phase="flying"][data-stroke="1"] .wing { animation:stroke .38s ease-out; }
				[data-phase="flying"][data-stroke="0"] .wing { animation:sweep .38s ease-out; }
				@keyframes stroke { 0% { rotate:29deg } 34% { rotate:-74deg } 65% { rotate:10deg } 78% { rotate:-29deg } }
				@keyframes sweep { 0% { rotate:29deg } 34% { rotate:-74deg } 65% { rotate:10deg } 78% { rotate:-29deg } }
			}
			@media (prefers-reduced-motion:reduce) {
				.far, .near { translate:none; }
				.courier, .cup { rotate:none; }
			}
			@media (max-width:640px) {
				.stage { flex-direction:column; gap:.4rem; }
				.targets { flex-direction:row; gap:1.25rem; }
				.device svg { width:2.45rem; }
				figcaption { margin-top:1.1rem; gap:.3rem; }
				figcaption code { font-size:clamp(.74rem, 3.6vw, .94rem); }
				figcaption svg { width:1.8rem; }
			}
		</style>
	</figure>
}
