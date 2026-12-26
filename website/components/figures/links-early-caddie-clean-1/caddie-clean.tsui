// The picked caddie scene drawn with one clean line per shape; the model and its behaviour are the picked figure's, only the club stands and the art differ.
import { computed, state } from '@markless/core';
import * as caddie from '../links-early-r6-caddie/caddie.ts';
import * as layout from './layout.ts';

const CADDIE_POSES = ['idle', 'grab', 'offer'] as const;
const GOLFER_POSES = ['idle', 'address', 'top', 'follow', 'ask-a', 'ask-b'] as const;

export default function CaddieClean() @{
	let round = state<caddie.Round>(caddie.START);
	const shot = computed(() => layout.clubOf(round.club) ?? layout.CLUBS[1]);
	const held = computed(() => layout.clubOf(round.held) ?? layout.CLUBS[1]);
	const out = computed(() => layout.clubOf(round.out) ?? layout.CLUBS[1]);
	const said = computed(() => caddie.say(round));

	function idOf(target: EventTarget | null) {
		return target instanceof HTMLElement ? (target.dataset.id ?? '') : '';
	}

	// The style block renames keyframes with a suffix, so match the start.
	function step(event: AnimationEvent) {
		const name = event.animationName;
		if (name.startsWith('caddie-beat-chase')) round = caddie.chase(round);
		else if (name.startsWith('caddie-beat')) round = caddie.gripped(round);
		else if (name.startsWith('caddie-shot')) round = caddie.shot(round);
		else if (name.startsWith('caddie-rest')) round = caddie.rested(round, idOf(event.target));
	}

	<figure class="links-caddie-clean-1">
		<div
			class="course"
			data-beat={round.beat}
			data-caddie={caddie.caddieOf(round)}
			data-chase={caddie.chaseOf(round) ? 'yes' : 'no'}
			data-golfer={caddie.golferOf(round)}
			data-phase={round.phase}
			data-shot={round.club}
			data-late={round.late ? 'yes' : 'no'}
			style={{
				'--dx': shot.land - 142,
				'--peak': shot.peak,
				'--lean': held.lean,
				'--arm': held.arm,
				'--arm-turn': held.armTurn,
				'--out-lean': out.lean,
				'--out-arm': out.arm,
				'--out-arm-turn': out.armTurn,
			}}
			onPointerMove={(event) => (round = caddie.point(round, idOf(event.target)))}
			onPointerDown={(event) => (round = caddie.rested(round, idOf(event.target)))}
			onPointerLeave={() => (round = caddie.point(round, ''))}
			onFocusIn={(event) => (round = caddie.rested(round, idOf(event.target)))}
			onAnimationEnd={step}
		>
			<div class="world">
				<i class="golfer">
					@for (const pose of GOLFER_POSES; key pose) {
						<i class="pose" data-pose={pose} />
					}
				</i>
				<i class="caddie">
					@for (const pose of CADDIE_POSES; key pose) {
						<i class="pose" data-pose={pose} />
					}
					<i class="arm" data-of="held" />
					<i class="arm" data-of="out" />
				</i>
				@for (const club of layout.CLUBS; key club.id) {
					<button
						class="club"
						data-id={club.id}
						data-resting={round.resting === club.id ? 'yes' : 'no'}
						data-place={caddie.placeOf(round, club.id)}
						aria-label={`/clubs/${club.id}`}
						style={{
							'--left': club.slot.left,
							'--top': club.slot.top,
							'--w': club.slot.width,
							'--h': club.slot.height,
							'--frame': club.frame,
							'--length': club.length,
							'--neck': club.neck,
							'--tip': club.tip,
							'--px': club.hold[0],
							'--py': club.hold[1],
							'--turn': club.turn,
							'--address': club.address,
							'--stow': club.early ? 6 : 0,
						}}
						onClick={() => (round = caddie.click(round, club.id))}
					>
						<i class="hit">
							<i class="head" data-id={club.id} />
							<i class="shaft" data-id={club.id} />
						</i>
						<i class="art">
							<i class="glove" />
							<i class="mitt" />
						</i>
					</button>
				}
				<i class="bag" />
				<i class="spare" data-ball={caddie.ballOf(round)} />
				<i class="ball" data-ball={caddie.ballOf(round)} />
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of a tee: a golfer, a caddie in a white bib, a golf bag with a driver, an iron, a putter and a rubber chicken, each a link, and a green with its pin. Rest the pointer on a club, or focus it, and the caddie reaches over and takes hold of it where it stands in the bag; click it then and he hands it to the golfer, who swings at once. Click a club he has not got hold of and the golfer holds out his hand and waits while the caddie takes hold of it first.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.links-caddie-clean-1 {
				margin: var(--space-m) 0;
				font-family: 'Shantell Sans', sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.links-caddie-clean-1 .course {
				--u: calc(100cqw / 280);
				position: relative;
				container-type: inline-size;
				aspect-ratio: 280 / 148;
				overflow: hidden;
				touch-action: manipulation;
				-webkit-touch-callout: none;
			}

			/* The drawing is 170 units tall; the sky above the highest swing is cut off. */
			.links-caddie-clean-1 .world {
				position: absolute;
				inset: calc(-22 * var(--u)) 0 auto;
				aspect-ratio: 280 / 170;
				background: url(/examples/ink/links-caddie-clean-1-course.light.svg) 0 0 / 100% 100% no-repeat;
			}

			html.dark .links-caddie-clean-1 .world {
				background-image: url(/examples/ink/links-caddie-clean-1-course.dark.svg);
			}

			.links-caddie-clean-1 .course i {
				position: absolute;
				pointer-events: none;
				background-repeat: no-repeat;
			}

			/* Each pose is its own layer: a new pose shows at once and the old one stays under it a moment, so a person never fades. */
			.links-caddie-clean-1 .course .pose {
				inset: 0;
				background-size: var(--frames) 100%;
				opacity: 0;
				transition: opacity 0s linear 0.1s;
			}

			.links-caddie-clean-1 .golfer {
				--frames: 600%;
				left: calc(108 * var(--u));
				top: calc(56 * var(--u));
				width: calc(56 * var(--u));
				aspect-ratio: 56 / 96;
			}

			.links-caddie-clean-1 .golfer .pose {
				background-image: url(/examples/ink/links-caddie-clean-1-golfer.svg);
			}

			.links-caddie-clean-1 .caddie {
				--frames: 300%;
				left: calc(60 * var(--u));
				top: calc(60 * var(--u));
				width: calc(56 * var(--u));
				aspect-ratio: 56 / 92;
			}

			.links-caddie-clean-1 .caddie .pose {
				background-image: url(/examples/ink/links-caddie-clean-1-caddie.svg);
			}

			/* He leans toward the club he has hold of. */
			.links-caddie-clean-1 [data-caddie='grab'] .caddie {
				translate: calc(var(--lean) * var(--u)) 0;
			}

			/* His reaching arm, from his shoulder to the club's grip point. */
			.links-caddie-clean-1 .caddie .arm {
				left: calc(16 * var(--u));
				top: calc(26 * var(--u));
				width: calc((var(--arm) + 6) * var(--u));
				height: calc(8 * var(--u));
				background: url(/examples/ink/links-caddie-clean-1-arm.svg) 0 0 / 100% 100%;
				transform-origin: calc(3 * var(--u)) 50%;
				rotate: calc(var(--arm-turn) * 1deg);
				scale: 0 1;
			}

			.links-caddie-clean-1 .caddie .arm[data-of='out'] {
				width: calc((var(--out-arm) + 6) * var(--u));
				rotate: calc(var(--out-arm-turn) * 1deg);
			}

			.links-caddie-clean-1 [data-caddie='grab'] .caddie .arm[data-of='held'] {
				scale: 1 1;
			}

			.links-caddie-clean-1 .golfer .pose[data-pose='address'] { background-position-x: 20%; }
			.links-caddie-clean-1 .golfer .pose[data-pose='top'] { background-position-x: 40%; }
			.links-caddie-clean-1 .golfer .pose[data-pose='follow'] { background-position-x: 60%; }
			.links-caddie-clean-1 .golfer .pose[data-pose='ask-a'] { background-position-x: 80%; }
			.links-caddie-clean-1 .golfer .pose[data-pose='ask-b'] { background-position-x: 100%; }
			.links-caddie-clean-1 .caddie .pose[data-pose='grab'] { background-position-x: 50%; }
			.links-caddie-clean-1 .caddie .pose[data-pose='offer'] { background-position-x: 100%; }

			/* Which pose each moment shows. */
			.links-caddie-clean-1 :is([data-golfer='idle'], [data-golfer='give']) .golfer .pose[data-pose='idle'],
			.links-caddie-clean-1 [data-golfer='ask'] .golfer .pose[data-pose='ask-b'],
			.links-caddie-clean-1 [data-golfer='hand'] .golfer .pose[data-pose='address'],
			.links-caddie-clean-1 :is([data-golfer='swing'], [data-golfer='follow']) .golfer .pose[data-pose='follow'],
			.links-caddie-clean-1 [data-caddie='idle'] .caddie .pose[data-pose='idle'],
			.links-caddie-clean-1 [data-caddie='grab'] .caddie .pose[data-pose='grab'],
			.links-caddie-clean-1 [data-caddie='offer'] .caddie .pose[data-pose='offer'] {
				opacity: 1;
				transition: none;
			}

			/* The clocks: they run with reduced motion too, and move nothing. */
			.links-caddie-clean-1 .caddie::after,
			.links-caddie-clean-1 .golfer::after,
			.links-caddie-clean-1 .club::after {
				content: '';
			}

			.links-caddie-clean-1 [data-beat='grip'] .caddie::after { animation: caddie-beat-grip 0.4s linear; }
			.links-caddie-clean-1 [data-beat='swap'] .caddie::after { animation: caddie-beat-swap 0.55s linear; }
			.links-caddie-clean-1 [data-beat='hold'][data-chase='yes'] .caddie::after { animation: caddie-beat-chase 0.06s linear; }
			.links-caddie-clean-1 [data-phase='pass'] .golfer::after { animation: caddie-shot-pass 0.2s linear; }
			.links-caddie-clean-1 [data-phase='pass'][data-late='yes'] .golfer::after { animation-duration: 0.4s; }
			.links-caddie-clean-1 [data-phase='hand'] .golfer::after { animation: caddie-shot-hand 0.3s linear; }
			.links-caddie-clean-1 [data-phase='swing'] .golfer::after { animation: caddie-shot-swing 1.68s linear; }
			.links-caddie-clean-1 [data-phase='land'] .golfer::after { animation: caddie-shot-land 0.5s linear; }
			.links-caddie-clean-1 [data-phase='give'] .golfer::after { animation: caddie-shot-give 0.45s linear; }
			.links-caddie-clean-1 [data-phase='stow'] .golfer::after { animation: caddie-shot-stow 0.3s linear; }
			.links-caddie-clean-1 .club[data-resting='yes']::after { animation: caddie-rest 20ms linear; }

			.links-caddie-clean-1 .bag {
				left: calc(18 * var(--u));
				top: calc(94 * var(--u));
				width: calc(62 * var(--u));
				aspect-ratio: 62 / 60;
				background: url(/examples/ink/links-caddie-clean-1-bag.light.svg) 0 0 / 100% 100%;
			}

			html.dark .links-caddie-clean-1 .bag {
				background-image: url(/examples/ink/links-caddie-clean-1-bag.dark.svg);
			}

			/* The bag covers the shafts, and a press on it picks no club. */
			.links-caddie-clean-1 .course .bag {
				pointer-events: auto;
			}

			.links-caddie-clean-1 .club {
				position: absolute;
				left: calc(var(--left) * var(--u));
				top: calc(var(--top) * var(--u));
				width: calc(var(--w) * var(--u));
				height: calc(var(--h) * var(--u));
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				outline: none;
				pointer-events: none;
				-webkit-tap-highlight-color: transparent;
			}

			/* The club itself, turning about the point where a hand holds it; `.hit` is its shape in the bag, which never moves, so it is what takes a press. */
			.links-caddie-clean-1 .course :is(.art, .hit) {
				left: calc(-1 * (var(--left) + 18) * var(--u));
				top: calc(-1 * (var(--top) + 47) * var(--u));
				width: calc(36 * var(--u));
				aspect-ratio: 36 / 92;
				background: url(/examples/ink/links-caddie-clean-1-clubs.light.svg) 0 0 / 400% 100% no-repeat;
				background-position-x: calc(var(--frame) * 100% / 3);
				transform-origin: calc(18 * var(--u)) calc(47 * var(--u));
				translate: calc(var(--px) * var(--u)) calc(var(--py) * var(--u));
				rotate: calc(var(--turn) * 1deg);
				/* Takes a press only on the drawn club: a strip down the shaft, then the head. */
				--top-of-head: calc((8 + var(--length) - var(--neck)) / 92 * 100%);
				--end-of-head: calc((10 + var(--length) + var(--tip)) / 92 * 100%);
				clip-path: polygon(36% 0, 64% 0, 64% var(--top-of-head), var(--toe) var(--top-of-head), var(--toe) var(--end-of-head), var(--heel) var(--end-of-head), var(--heel) var(--top-of-head), 36% var(--top-of-head));
			}

			.links-caddie-clean-1 .course .hit {
				background: none;
				clip-path: none;
			}

			/* Plain boxes, not a clip-path, so a finger's touch area is judged against the drawn club only. */
			.links-caddie-clean-1 .course .hit > i {
				pointer-events: auto;
				cursor: pointer;
			}

			.links-caddie-clean-1 .course .hit .shaft {
				left: 36%;
				width: 28%;
				top: 0;
				height: var(--top-of-head);
			}

			.links-caddie-clean-1 .course .hit .head {
				left: var(--heel);
				width: calc(var(--toe) - var(--heel));
				top: var(--top-of-head);
				height: calc(var(--end-of-head) - var(--top-of-head));
			}

			.links-caddie-clean-1 .course .art {
				clip-path: none;
			}

			/* How wide each drawn head is, as a share of its sprite. */
			.links-caddie-clean-1 .club[data-id='chicken'] { --heel: 24%; --toe: 76%; }
			.links-caddie-clean-1 .club[data-id='driver'] { --heel: 40%; --toe: 87%; }
			.links-caddie-clean-1 .club[data-id='iron'] { --heel: 41%; --toe: 87%; }
			.links-caddie-clean-1 .club[data-id='putter'] { --heel: 23%; --toe: 77%; }

			/* In the bag, the grip end and its glow stay hidden inside the bag. */
			.links-caddie-clean-1 .club:is([data-place='bag'], [data-place='grip'], [data-place='hold'], [data-place='swap-in'], [data-place='swap-out']) .art {
				clip-path: inset(33% 0 0 0);
			}

			html.dark .links-caddie-clean-1 .course .art {
				background-image: url(/examples/ink/links-caddie-clean-1-clubs.dark.svg);
			}

			.links-caddie-clean-1 .club:is([data-place='grip'], [data-place='hold'], [data-place='swap-in']) .art {
				translate: calc(var(--px) * var(--u)) calc((var(--py) - 6) * var(--u));
			}

			/* After a shot a club goes back to its place, still in his hand. */
			.links-caddie-clean-1 .club[data-place='stow'] .art {
				translate: calc(var(--px) * var(--u)) calc((var(--py) - var(--stow)) * var(--u));
			}

			.links-caddie-clean-1 .club:is([data-place='pass'], [data-place='give']) .art {
				translate: calc(98.53 * var(--u)) calc(117.82 * var(--u));
				rotate: 73.9deg;
			}

			.links-caddie-clean-1 .club[data-place='hand'] .art {
				translate: calc(136 * var(--u)) calc((106 + 39 * var(--address)) * var(--u));
				rotate: 0deg;
				scale: 1 var(--address);
			}

			.links-caddie-clean-1 .club:is([data-place='swing'], [data-place='follow']) .art {
				translate: calc(120.05 * var(--u)) calc(49.63 * var(--u));
				rotate: -235deg;
			}

			.links-caddie-clean-1 .club:is([data-place='bag'], [data-place='hold']):is(:hover, :focus-visible) .art {
				filter: drop-shadow(0 0 2px var(--pink)) drop-shadow(0 0 5px var(--pink));
			}

			.links-caddie-clean-1 .course :is(.glove, .mitt) {
				left: calc(12 * var(--u));
				width: calc(12 * var(--u));
				aspect-ratio: 12 / 14;
				background: url(/examples/ink/links-caddie-clean-1-hands.svg) 0 0 / 200% 100%;
				opacity: 0;
			}

			.links-caddie-clean-1 .course .glove {
				top: calc(1 * var(--u));
			}

			.links-caddie-clean-1 .course .mitt {
				top: calc(40 * var(--u));
				background-position-x: 100%;
			}

			.links-caddie-clean-1 .club:is([data-place='hand'], [data-place='swing'], [data-place='follow'], [data-place='give']) .glove,
			.links-caddie-clean-1 .club:is([data-place='grip'], [data-place='hold'], [data-place='swap-in'], [data-place='swap-out'], [data-place='pass'], [data-place='hand'], [data-place='stow']) .mitt {
				opacity: 1;
			}

			.links-caddie-clean-1 .spare,
			.links-caddie-clean-1 .ball {
				left: calc(134 * var(--u));
				top: calc(140 * var(--u));
				width: calc(8 * var(--u));
				aspect-ratio: 1;
			}

			.links-caddie-clean-1 .ball::before,
			.links-caddie-clean-1 .spare {
				background: url(/examples/ink/links-caddie-clean-1-ball.svg) 0 0 / 100% 100%;
			}

			.links-caddie-clean-1 .ball::before {
				content: '';
				position: absolute;
				inset: 0;
			}

			.links-caddie-clean-1 .spare[data-ball]:not([data-ball='tee']),
			.links-caddie-clean-1 .ball[data-ball='tee'] {
				opacity: 0;
			}

			.links-caddie-clean-1 .ball[data-ball='down'] {
				translate: calc(var(--dx) * var(--u)) 0;
			}

			.links-caddie-clean-1 .ball[data-ball='down']::before {
				translate: 0 calc(3 * var(--u));
			}

			.links-caddie-clean-1 .sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
			}

			@media (prefers-reduced-motion: no-preference) {
				.links-caddie-clean-1 [data-beat='grip'] .caddie { animation: caddie-move-lean 0.4s ease-out both; }
				.links-caddie-clean-1 [data-beat='grip'] .caddie .arm[data-of='held'] { animation: caddie-move-reach 0.4s ease-out both; }
				.links-caddie-clean-1 .club[data-place='grip'] .art { animation: caddie-move-lift 0.4s ease-in-out both; }
				.links-caddie-clean-1 .club[data-place='grip'] .mitt { animation: caddie-move-hand-late 0.4s linear both; }

				.links-caddie-clean-1 [data-beat='swap'] .caddie { animation: caddie-move-shift 0.55s ease-in-out both; }
				.links-caddie-clean-1 [data-beat='swap'] .caddie .arm[data-of='out'] { animation: caddie-move-withdraw 0.55s ease-in both; }
				.links-caddie-clean-1 [data-beat='swap'] .caddie .arm[data-of='held'] { animation: caddie-move-reach-late 0.55s ease-out both; }
				.links-caddie-clean-1 .club[data-place='swap-out'] .art { animation: caddie-move-settle 0.55s ease-in-out both; }
				.links-caddie-clean-1 .club[data-place='swap-out'] .mitt { animation: caddie-move-hand-in 0.55s linear both; }
				.links-caddie-clean-1 .club[data-place='swap-in'] .art { animation: caddie-move-lift-late 0.55s ease-in-out both; }
				.links-caddie-clean-1 .club[data-place='swap-in'] .mitt { animation: caddie-move-hand-later 0.55s linear both; }

				.links-caddie-clean-1 [data-phase='pass'] .caddie { animation: caddie-move-unlean 0.2s ease-out both; }
				.links-caddie-clean-1 [data-phase='pass'][data-late='yes'] .caddie { animation-delay: 0.2s; }
				.links-caddie-clean-1 [data-phase='pass'] .caddie .arm[data-of='held'] { animation: caddie-move-withdraw 0.2s ease-in both; }
				.links-caddie-clean-1 [data-phase='pass'][data-late='yes'] .caddie .arm[data-of='held'] { animation-delay: 0.2s; }
				.links-caddie-clean-1 [data-phase='pass'] .caddie .pose[data-pose='grab'] { animation: caddie-move-leave 0.2s linear both; }
				.links-caddie-clean-1 [data-phase='pass'][data-late='yes'] .caddie .pose[data-pose='grab'] { animation-delay: 0.2s; }
				.links-caddie-clean-1 [data-phase='pass'] .caddie .pose[data-pose='offer'] { animation: caddie-move-arrive 0.2s linear both; }
				.links-caddie-clean-1 [data-phase='pass'][data-late='yes'] .caddie .pose[data-pose='offer'] { animation-delay: 0.2s; }
				.links-caddie-clean-1 .club[data-place='pass'] .art { animation: caddie-move-pass 0.2s ease-in-out both; }
				.links-caddie-clean-1 [data-late='yes'] .club[data-place='pass'] .art { animation-delay: 0.2s; }

				.links-caddie-clean-1 .club[data-place='hand'] .art { animation: caddie-hand 0.3s linear both; }
				.links-caddie-clean-1 .club[data-place='hand'] .mitt { animation: caddie-move-let-go 0.3s linear both; }
				.links-caddie-clean-1 .club[data-place='swing'] .art { animation: caddie-swing 0.8s linear both; }
				.links-caddie-clean-1 .club[data-place='give'] .art { animation: caddie-give 0.45s linear both; }
				.links-caddie-clean-1 .club[data-place='give'] .mitt { animation: caddie-move-take 0.45s linear both; }
				.links-caddie-clean-1 .club[data-place='give'] .glove { animation: caddie-move-let-go-late 0.45s linear both; }

				.links-caddie-clean-1 [data-phase='stow'] .caddie { animation: caddie-move-lean-late 0.3s ease-in-out both; }
				.links-caddie-clean-1 [data-phase='stow'] .caddie .pose[data-pose='offer'] { animation: caddie-move-leave 0.3s linear both; }
				.links-caddie-clean-1 [data-phase='stow'] .caddie .pose[data-pose='grab'] { animation: caddie-move-arrive 0.3s linear both; }
				.links-caddie-clean-1 [data-phase='stow'] .caddie .arm[data-of='held'] { animation: caddie-move-reach-late 0.3s ease-out both; }
				.links-caddie-clean-1 .club[data-place='stow'] .art { animation: caddie-move-stow 0.24s ease-in-out both; }

				.links-caddie-clean-1 [data-golfer='ask'] .golfer .pose[data-pose='ask-a'] { animation: caddie-move-tap-a 0.6s linear 1 both; }
				.links-caddie-clean-1 [data-golfer='ask'] .golfer .pose[data-pose='ask-b'] { animation: caddie-move-tap-b 0.6s linear 1 both; }
				.links-caddie-clean-1 [data-golfer='swing'] .golfer .pose[data-pose='address'] { animation: caddie-move-body-address 0.8s linear both; }
				.links-caddie-clean-1 [data-golfer='swing'] .golfer .pose[data-pose='top'] { animation: caddie-move-body-top 0.8s linear both; }
				.links-caddie-clean-1 [data-golfer='swing'] .golfer .pose[data-pose='follow'] { animation: caddie-move-body-follow 0.8s linear both; }
				.links-caddie-clean-1 [data-golfer='give'] .golfer .pose[data-pose='follow'] { animation: caddie-move-leave 0.45s linear both; }
				.links-caddie-clean-1 [data-golfer='give'] .golfer .pose[data-pose='idle'] { animation: caddie-move-arrive 0.45s linear both; }

				.links-caddie-clean-1 .ball[data-ball='fly'] { animation: caddie-move-carry-ball 1.1s 0.576s linear both; }
				.links-caddie-clean-1 .ball[data-ball='fly']::before { animation: caddie-move-arc 1.1s 0.576s linear both; }
				.links-caddie-clean-1 [data-phase='give'] .ball[data-ball='down'] { animation: caddie-move-fade-out 0.45s linear both; }
				.links-caddie-clean-1 [data-phase='give'] .spare { animation: caddie-move-fade-in 0.45s linear both; }
			}

			@keyframes caddie-beat-grip { to { opacity: 1; } }
			@keyframes caddie-beat-swap { to { opacity: 1; } }
			@keyframes caddie-beat-chase { to { opacity: 1; } }
			@keyframes caddie-shot-pass { to { opacity: 1; } }
			@keyframes caddie-shot-hand { to { opacity: 1; } }
			@keyframes caddie-shot-stow { to { opacity: 1; } }
			@keyframes caddie-shot-swing { to { opacity: 1; } }
			@keyframes caddie-shot-land { to { opacity: 1; } }
			@keyframes caddie-shot-give { to { opacity: 1; } }
			@keyframes caddie-rest { to { opacity: 1; } }

			/* He leans toward a club and his arm reaches it, then the club rises a little in his hand. */
			@keyframes caddie-move-lean {
				from { translate: 0 0; }
				45%, 100% { translate: calc(var(--lean) * var(--u)) 0; }
			}

			@keyframes caddie-move-lean-late {
				0%, 40% { translate: 0 0; }
				80%, 100% { translate: calc(var(--lean) * var(--u)) 0; }
			}

			@keyframes caddie-move-unlean {
				from { translate: calc(var(--lean) * var(--u)) 0; }
				to { translate: 0 0; }
			}

			@keyframes caddie-move-shift {
				0%, 35% { translate: calc(var(--out-lean) * var(--u)) 0; }
				65%, 100% { translate: calc(var(--lean) * var(--u)) 0; }
			}

			@keyframes caddie-move-reach {
				from { scale: 0 1; }
				45%, 100% { scale: 1 1; }
			}

			@keyframes caddie-move-reach-late {
				0%, 50% { scale: 0 1; }
				70%, 100% { scale: 1 1; }
			}

			@keyframes caddie-move-withdraw {
				0%, 30% { scale: 1 1; }
				55%, 100% { scale: 0 1; }
			}

			@keyframes caddie-move-lift {
				0%, 40% { translate: calc(var(--px) * var(--u)) calc(var(--py) * var(--u)); rotate: calc(var(--turn) * 1deg); }
				100% { translate: calc(var(--px) * var(--u)) calc((var(--py) - 6) * var(--u)); rotate: calc(var(--turn) * 1deg); }
			}

			@keyframes caddie-move-lift-late {
				0%, 70% { translate: calc(var(--px) * var(--u)) calc(var(--py) * var(--u)); rotate: calc(var(--turn) * 1deg); }
				100% { translate: calc(var(--px) * var(--u)) calc((var(--py) - 6) * var(--u)); rotate: calc(var(--turn) * 1deg); }
			}

			@keyframes caddie-move-settle {
				0% { translate: calc(var(--px) * var(--u)) calc((var(--py) - 6) * var(--u)); rotate: calc(var(--turn) * 1deg); }
				30%, 100% { translate: calc(var(--px) * var(--u)) calc(var(--py) * var(--u)); rotate: calc(var(--turn) * 1deg); }
			}

			@keyframes caddie-move-pass {
				from { translate: calc(var(--px) * var(--u)) calc((var(--py) - 6) * var(--u)); rotate: calc(var(--turn) * 1deg); }
				to { translate: calc(98.53 * var(--u)) calc(117.82 * var(--u)); rotate: 73.9deg; }
			}

			@keyframes caddie-move-stow {
				from { translate: calc(98.53 * var(--u)) calc(117.82 * var(--u)); rotate: 73.9deg; }
				to { translate: calc(var(--px) * var(--u)) calc((var(--py) - var(--stow)) * var(--u)); rotate: calc(var(--turn) * 1deg); }
			}

			/* His hand lets go of a club once it is back in the bag, and takes the next before it moves. */
			@keyframes caddie-move-hand-in {
				0%, 36% { opacity: 1; }
				37%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-hand-late {
				0%, 39% { opacity: 0; }
				40%, 100% { opacity: 1; }
			}

			@keyframes caddie-move-hand-later {
				0%, 66% { opacity: 0; }
				67%, 100% { opacity: 1; }
			}

			@keyframes caddie-move-let-go {
				0%, 45% { opacity: 1; }
				60%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-take {
				0%, 30% { opacity: 0; }
				40%, 100% { opacity: 1; }
			}

			@keyframes caddie-move-let-go-late {
				0%, 50% { opacity: 1; }
				60%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-tap-a {
				0%, 30% { opacity: 0; }
				31%, 60% { opacity: 1; }
				61%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-tap-b {
				0%, 31% { opacity: 1; }
				32%, 59% { opacity: 0; }
				60%, 100% { opacity: 1; }
			}

			@keyframes caddie-move-body-address {
				0%, 22% { opacity: 1; }
				23%, 56% { opacity: 0; }
				57%, 76% { opacity: 1; }
				77%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-body-top {
				0%, 17% { opacity: 0; }
				18%, 61% { opacity: 1; }
				62%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-body-follow {
				0%, 72% { opacity: 0; }
				73%, 100% { opacity: 1; }
			}

			@keyframes caddie-move-leave {
				0%, 70% { opacity: 1; }
				71%, 100% { opacity: 0; }
			}

			@keyframes caddie-move-arrive {
				0%, 64% { opacity: 0; }
				65%, 100% { opacity: 1; }
			}

			@keyframes caddie-move-fade-out {
				0%, 30% { opacity: 1; }
				100% { opacity: 0; }
			}

			@keyframes caddie-move-fade-in {
				0%, 30% { opacity: 0; }
				100% { opacity: 1; }
			}

			@keyframes caddie-move-carry-ball {
				from { translate: 0 0; }
				to { translate: calc(var(--dx) * var(--u)) 0; }
			}

			@keyframes caddie-move-arc {
				0% { translate: 0 0; animation-timing-function: cubic-bezier(0.3, 0.6, 0.6, 1); }
				50% { translate: 0 calc(-1 * var(--peak) * var(--u)); animation-timing-function: cubic-bezier(0.4, 0, 0.7, 0.4); }
				90% { translate: 0 calc(3 * var(--u)); animation-timing-function: ease-out; }
				95% { translate: 0 calc(1 * var(--u)); animation-timing-function: ease-in; }
				100% { translate: 0 calc(3 * var(--u)); }
			}

			@keyframes caddie-hand {
				0% { translate: calc(98.53 * var(--u)) calc(117.82 * var(--u)); rotate: 73.9deg; scale: 1 1; }
				16.67% { translate: calc((101.43 + -2.03 * var(--address)) * var(--u)) calc((119.67 + 0.75 * var(--address)) * var(--u)); rotate: 69.79deg; scale: 1 calc(0.94 + 0.06 * var(--address)); }
				33.33% { translate: calc((110.42 + -7.31 * var(--address)) * var(--u)) calc((123.09 + 4.66 * var(--address)) * var(--u)); rotate: 57.48deg; scale: 1 calc(0.78 + 0.22 * var(--address)); }
				50% { translate: calc((124.28 + -11.72 * var(--address)) * var(--u)) calc((122.08 + 15.58 * var(--address)) * var(--u)); rotate: 36.95deg; scale: 1 calc(0.5 + 0.5 * var(--address)); }
				66.67% { translate: calc((133.55 + -8.58 * var(--address)) * var(--u)) calc((114.54 + 29.1 * var(--address)) * var(--u)); rotate: 16.42deg; scale: 1 calc(0.22 + 0.78 * var(--address)); }
				83.33% { translate: calc((135.84 + -2.64 * var(--address)) * var(--u)) calc((108.22 + 36.74 * var(--address)) * var(--u)); rotate: 4.11deg; scale: 1 calc(0.06 + 0.94 * var(--address)); }
				100% { translate: calc(136 * var(--u)) calc((106 + 39 * var(--address)) * var(--u)); rotate: 0deg; scale: 1 var(--address); }
			}

			@keyframes caddie-swing {
				0% { translate: calc(136 * var(--u)) calc((106 + 39 * var(--address)) * var(--u)); rotate: 0deg; scale: 1 var(--address); }
				5% { translate: calc((135.56 + -4.83 * var(--address)) * var(--u)) calc((106.09 + 37.47 * var(--address)) * var(--u)); rotate: 7.34deg; scale: 1 calc(0.03 + 0.97 * var(--address)); }
				10% { translate: calc((132.72 + -16.74 * var(--address)) * var(--u)) calc((105.86 + 29.74 * var(--address)) * var(--u)); rotate: 29.38deg; scale: 1 calc(0.11 + 0.88 * var(--address)); }
				15% { translate: calc((124.66 + -25.63 * var(--address)) * var(--u)) calc((101.34 + 11.36 * var(--address)) * var(--u)); rotate: 66.09deg; scale: 1 calc(0.24 + 0.72 * var(--address)); }
				20% { translate: calc((116.3 + -17.3 * var(--address)) * var(--u)) calc((83.35 + -9 * var(--address)) * var(--u)); rotate: 117.5deg; scale: 1 calc(0.43 + 0.5 * var(--address)); }
				25% { translate: calc((124.23 + -2.11 * var(--address)) * var(--u)) calc((61.06 + -10.76 * var(--address)) * var(--u)); rotate: 168.91deg; scale: 1 calc(0.61 + 0.28 * var(--address)); }
				30% { translate: calc((139.79 + 2.11 * var(--address)) * var(--u)) calc((53.6 + -4.4 * var(--address)) * var(--u)); rotate: 205.63deg; scale: 1 calc(0.74 + 0.13 * var(--address)); }
				35% { translate: calc((150.05 + 0.9 * var(--address)) * var(--u)) calc((55.31 + -0.82 * var(--address)) * var(--u)); rotate: 227.66deg; scale: 1 calc(0.82 + 0.03 * var(--address)); }
				40% { translate: calc(153.15 * var(--u)) calc(56.99 * var(--u)); rotate: 235deg; scale: 1 0.85; }
				50% { translate: calc(153.15 * var(--u)) calc(56.99 * var(--u)); rotate: 235deg; scale: 1 0.85; }
				53.14% { translate: calc((151.15 + 0.61 * var(--address)) * var(--u)) calc((55.83 + -0.51 * var(--address)) * var(--u)); rotate: 230.2deg; scale: 1 calc(0.83 + 0.02 * var(--address)); }
				56.29% { translate: calc((144.63 + 1.86 * var(--address)) * var(--u)) calc((53.76 + -2.58 * var(--address)) * var(--u)); rotate: 215.82deg; scale: 1 calc(0.78 + 0.08 * var(--address)); }
				59.43% { translate: calc((133.39 + 1.47 * var(--address)) * var(--u)) calc((55.02 + -7.01 * var(--address)) * var(--u)); rotate: 191.84deg; scale: 1 calc(0.69 + 0.18 * var(--address)); }
				62.57% { translate: calc((121 + -4.72 * var(--address)) * var(--u)) calc((65.06 + -11.83 * var(--address)) * var(--u)); rotate: 158.27deg; scale: 1 calc(0.57 + 0.33 * var(--address)); }
				65.71% { translate: calc((116.4 + -18.02 * var(--address)) * var(--u)) calc((84.42 + -8.44 * var(--address)) * var(--u)); rotate: 115.1deg; scale: 1 calc(0.42 + 0.51 * var(--address)); }
				68.86% { translate: calc((125.56 + -25.38 * var(--address)) * var(--u)) calc((102.12 + 13.3 * var(--address)) * var(--u)); rotate: 62.35deg; scale: 1 calc(0.23 + 0.73 * var(--address)); }
				72% { translate: calc(136 * var(--u)) calc((106 + 39 * var(--address)) * var(--u)); rotate: 0deg; scale: 1 var(--address); }
				76% { translate: calc((149.41 + 25.38 * var(--address)) * var(--u)) calc((101.78 + 13.3 * var(--address)) * var(--u)); rotate: -62.35deg; scale: 1 calc(0.27 + 0.73 * var(--address)); }
				80% { translate: calc((161.13 + 18.02 * var(--address)) * var(--u)) calc((81.24 + -8.44 * var(--address)) * var(--u)); rotate: -115.1deg; scale: 1 calc(0.49 + 0.51 * var(--address)); }
				84% { translate: calc((156.5 + 4.72 * var(--address)) * var(--u)) calc((58.7 + -11.83 * var(--address)) * var(--u)); rotate: -158.27deg; scale: 1 calc(0.67 + 0.33 * var(--address)); }
				88% { translate: calc((142.53 + -1.47 * var(--address)) * var(--u)) calc((47.09 + -7.01 * var(--address)) * var(--u)); rotate: -191.84deg; scale: 1 calc(0.82 + 0.18 * var(--address)); }
				92% { translate: calc((129.73 + -1.86 * var(--address)) * var(--u)) calc((45.73 + -2.58 * var(--address)) * var(--u)); rotate: -215.82deg; scale: 1 calc(0.92 + 0.08 * var(--address)); }
				96% { translate: calc((122.32 + -0.61 * var(--address)) * var(--u)) calc((48.24 + -0.51 * var(--address)) * var(--u)); rotate: -230.2deg; scale: 1 calc(0.98 + 0.02 * var(--address)); }
				100% { translate: calc(120.05 * var(--u)) calc(49.63 * var(--u)); rotate: -235deg; scale: 1 1; }
			}

			@keyframes caddie-give {
				0% { translate: calc(120.05 * var(--u)) calc(49.63 * var(--u)); rotate: -235deg; scale: 1 1; }
				16.67% { translate: calc(118.1 * var(--u)) calc(53.18 * var(--u)); rotate: -237.84deg; scale: 1 1; }
				33.33% { translate: calc(112.72 * var(--u)) calc(64.14 * var(--u)); rotate: -246.36deg; scale: 1 1; }
				50% { translate: calc(105.53 * var(--u)) calc(83.1 * var(--u)); rotate: -260.55deg; scale: 1 1; }
				66.67% { translate: calc(100.69 * var(--u)) calc(102.45 * var(--u)); rotate: -274.74deg; scale: 1 1; }
				83.33% { translate: calc(98.93 * var(--u)) calc(114 * var(--u)); rotate: -283.26deg; scale: 1 1; }
				100% { translate: calc(98.53 * var(--u)) calc(117.82 * var(--u)); rotate: -286.1deg; scale: 1 1; }
			}
		</style>
	</figure>
}
