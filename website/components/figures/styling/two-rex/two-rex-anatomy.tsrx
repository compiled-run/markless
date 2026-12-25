// A dog park with two dogs both called Rex: press an owner and she whistles; only her own Rex comes, and its tag and her rule show the class Markless added for her file.
import { computed, state } from '@markless/core';
import { describeCall, ruleOf, tagOf } from './model.ts';
import type { Owner } from './model.ts';
import { art } from './two-rex.art.ts';

const { ann: annSpot, bo: boSpot } = art.owners;
const { ann: annDog, bo: boDog } = art.dogs;

export default function TwoRexAnatomy() @{
	let annHome = state(false);
	let boHome = state(false);
	let annHeard = state(false);
	let boHeard = state(false);
	let annSays = state('');
	let boSays = state('');
	let said = state('');
	const annRule = computed(() => ruleOf('ann', art.scopes, annHeard));
	const boRule = computed(() => ruleOf('bo', art.scopes, boHeard));
	const annTag = computed(() => tagOf('ann', art.scopes, annHeard));
	const boTag = computed(() => tagOf('bo', art.scopes, boHeard));

	function call(owner: Owner) {
		if (owner === 'ann') {
			annHome = !annHome;
			annHeard = true;
			annSays = annHome ? 'Rex!' : 'Go play!';
			said = describeCall('ann', art.scopes, annHome);
			return;
		}
		boHome = !boHome;
		boHeard = true;
		boSays = boHome ? 'Rex!' : 'Go play!';
		said = describeCall('bo', art.scopes, boHome);
	}
	function keys(owner: Owner, event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		call(owner);
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		annHome = false;
		boHome = false;
		annHeard = false;
		boHeard = false;
		annSays = '';
		boSays = '';
		said = 'Both dogs are back at the stick, and nobody has whistled yet.';
	}

	<figure
		class="anatomy two-rex"
		data-ann={annHome ? 'home' : 'play'}
		data-bo={boHome ? 'home' : 'play'}
		data-ann-heard={annHeard ? 'yes' : 'no'}
		data-bo-heard={boHeard ? 'yes' : 'no'}
		data-ann-says={annSays ? 'yes' : 'no'}
		data-bo-says={boSays ? 'yes' : 'no'}
		onKeyDown={reset}
	>
		<svg class="scene" viewBox={art.view} role="group" aria-label="A dog park with two dogs called Rex and an owner at each gate">
			<g aria-hidden="true">
				<path class="paper" d={art.park.sky} />
				<path class="pencil" d={art.park.guides} />
				<path class="hatch" d={art.park.ground} />
				<path class="wood" d={art.park.fence} />
				<path class="hatch" d={art.park.fenceTone} />
				<path class="ink" d={art.park.ink} />
			</g>
			<g class="owner ann" role="button" tabindex="0" aria-label="Ann at the left gate. Whistle for Rex" onClick={() => call('ann')} onKeyDown={(event) => keys('ann', event)}>
				<path class="hit" d={annSpot.hit} />
				<path class="wood" d={annSpot.sign} />
				<path class="hatch" d={annSpot.signGrain} />
				<path class="shade" d={annSpot.shadow} />
				<path class="paper" d={annSpot.fill} />
				<path class="pink" d={annSpot.pink} />
				<path class="hatch" d={annSpot.tone} />
				<path class="ink" d={annSpot.dark} />
				<path class="ink" d={annSpot.ink} />
				<path class="ink calm" d={annSpot.calm} />
				<path class="ink pucker" d={annSpot.pucker} />
				<text class="file" x={annSpot.fileText[0]} y={annSpot.fileText[1]}>ann.tsrx</text>
				<text class="rule" x={annSpot.ruleText[0]} y={annSpot.ruleText[1]}>{annRule}</text>
				<g class="bubble">
					<path class="bubble-paper" d={annSpot.bubble} />
					<path class="ink" d={annSpot.bubbleInk} />
					<text class="call" x={annSpot.callText[0]} y={annSpot.callText[1]}>{annSays}</text>
				</g>
			</g>
			<g class="owner bo" role="button" tabindex="0" aria-label="Bo at the right gate. Whistle for Rex" onClick={() => call('bo')} onKeyDown={(event) => keys('bo', event)}>
				<path class="hit" d={boSpot.hit} />
				<path class="wood" d={boSpot.sign} />
				<path class="hatch" d={boSpot.signGrain} />
				<path class="shade" d={boSpot.shadow} />
				<path class="paper" d={boSpot.fill} />
				<path class="pink" d={boSpot.pink} />
				<path class="hatch" d={boSpot.tone} />
				<path class="ink" d={boSpot.dark} />
				<path class="ink" d={boSpot.ink} />
				<path class="ink calm" d={boSpot.calm} />
				<path class="ink pucker" d={boSpot.pucker} />
				<text class="file" x={boSpot.fileText[0]} y={boSpot.fileText[1]}>bo.tsrx</text>
				<text class="rule" x={boSpot.ruleText[0]} y={boSpot.ruleText[1]}>{boRule}</text>
				<g class="bubble">
					<path class="bubble-paper" d={boSpot.bubble} />
					<path class="ink" d={boSpot.bubbleInk} />
					<text class="call" x={boSpot.callText[0]} y={boSpot.callText[1]}>{boSays}</text>
				</g>
			</g>
			<g aria-hidden="true">
				<path class="ink stick" d={art.dogs.stick} />
				<path class="ink dropped" d={art.dogs.dropped} />
			</g>
			<g class="dog bo" aria-hidden="true" style={'--run:' + boDog.run + 'px'}>
				<g class="play">
					<g class="chew">
						<path class="shade" d={boDog.play.shadow} />
						<path class="fur" d={boDog.play.fill} />
						<path class="hatch" d={boDog.play.tone} />
						<path class="ink" d={boDog.play.dark} />
						<path class="ink" d={boDog.play.ink} />
						<g class="tag">
							<path class="tag-paper" d={boDog.play.tag} />
							<path class="wash" d={boDog.play.tagWash} />
							<path class="ink on-wash" d={boDog.play.tagInk} />
							<text class="name" x={boDog.play.nameText[0]} y={boDog.play.nameText[1]}>rex</text>
							<text class="added" x={boDog.play.classText[0]} y={boDog.play.classText[1]}>{boTag}</text>
						</g>
					</g>
				</g>
				<g class="home">
					<path class="shade" d={boDog.home.shadow} />
					<path class="fur" d={boDog.home.fill} />
					<path class="hatch" d={boDog.home.tone} />
					<path class="ink" d={boDog.home.dark} />
					<path class="ink" d={boDog.home.ink} />
					<g class="tag">
						<path class="tag-paper" d={boDog.home.tag} />
						<path class="wash" d={boDog.home.tagWash} />
						<path class="ink on-wash" d={boDog.home.tagInk} />
						<text class="name" x={boDog.home.nameText[0]} y={boDog.home.nameText[1]}>rex</text>
						<text class="added" x={boDog.home.classText[0]} y={boDog.home.classText[1]}>{boTag}</text>
					</g>
				</g>
			</g>
			<g class="dog ann" aria-hidden="true" style={'--run:' + annDog.run + 'px'}>
				<g class="play">
					<g class="chew">
						<path class="shade" d={annDog.play.shadow} />
						<path class="fur" d={annDog.play.fill} />
						<path class="hatch" d={annDog.play.tone} />
						<path class="ink" d={annDog.play.dark} />
						<path class="ink" d={annDog.play.ink} />
						<g class="tag">
							<path class="tag-paper" d={annDog.play.tag} />
							<path class="wash" d={annDog.play.tagWash} />
							<path class="ink on-wash" d={annDog.play.tagInk} />
							<text class="name" x={annDog.play.nameText[0]} y={annDog.play.nameText[1]}>rex</text>
							<text class="added" x={annDog.play.classText[0]} y={annDog.play.classText[1]}>{annTag}</text>
						</g>
					</g>
				</g>
				<g class="home">
					<path class="shade" d={annDog.home.shadow} />
					<path class="fur" d={annDog.home.fill} />
					<path class="hatch" d={annDog.home.tone} />
					<path class="ink" d={annDog.home.dark} />
					<path class="ink" d={annDog.home.ink} />
					<g class="tag">
						<path class="tag-paper" d={annDog.home.tag} />
						<path class="wash" d={annDog.home.tagWash} />
						<path class="ink on-wash" d={annDog.home.tagInk} />
						<text class="name" x={annDog.home.nameText[0]} y={annDog.home.nameText[1]}>rex</text>
						<text class="added" x={annDog.home.classText[0]} y={annDog.home.classText[1]}>{annTag}</text>
					</g>
				</g>
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a dog park. Two identical scruffy dogs, both with the name tag rex, tug one stick in the middle. Ann stands at the left gate under a sign reading ann.tsrx and .rex, and Bo at the
			right gate under a sign reading bo.tsrx and .rex. Ann's Rex is the dog on the right, nearer Bo. Press an owner and she whistles: only her own Rex runs to her and sits, and its tag and her sign show
			the class Markless added for her file. Press her again to send it back to the stick.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.two-rex {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.paper,
			.bubble-paper,
			.tag-paper {
				fill: var(--figure-sheet);
			}

			.wood {
				fill: var(--figure-kraft);
			}

			.fur {
				fill: color-mix(in oklch, var(--figure-kraft) 55%, var(--figure-sheet));
			}

			.pink {
				fill: color-mix(in oklch, var(--pink) 75%, var(--cream));
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.7;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.wash {
				fill: var(--yellow);
				mix-blend-mode: multiply;
				opacity: 0;
			}

			.file,
			.rule,
			.name,
			.added {
				fill: var(--ink);
				font-family: var(--font-mono);
				font-weight: 700;
				text-anchor: middle;
			}

			.file {
				font-size: 6.4px;
			}

			.rule {
				font-size: 6px;
			}

			.name {
				font-size: 6.4px;
			}

			.added {
				font-size: 5.2px;
			}

			.call {
				fill: var(--ink);
				font: 700 9px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.owner {
				cursor: pointer;
				outline: none;
			}

			.hit {
				fill: transparent;
			}

			.owner:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.8;
				stroke-dasharray: 2 2;
			}

			.bubble,
			.pucker,
			.dropped,
			.dog .home {
				visibility: hidden;
			}

			.two-rex[data-ann-says='yes'] .owner.ann .bubble,
			.two-rex[data-bo-says='yes'] .owner.bo .bubble,
			.two-rex[data-ann='home'] .owner.ann .pucker,
			.two-rex[data-bo='home'] .owner.bo .pucker,
			.two-rex[data-ann='home'][data-bo='home'] .dropped,
			.two-rex[data-ann='home'] .dog.ann .home,
			.two-rex[data-bo='home'] .dog.bo .home {
				visibility: visible;
			}

			.two-rex[data-ann-heard='yes'] .dog.ann .wash,
			.two-rex[data-bo-heard='yes'] .dog.bo .wash {
				opacity: 1;
			}

			.two-rex[data-ann='home'] .owner.ann .calm,
			.two-rex[data-bo='home'] .owner.bo .calm,
			.two-rex[data-ann='home'][data-bo='home'] .stick,
			.two-rex[data-ann='home'] .dog.ann .play,
			.two-rex[data-bo='home'] .dog.bo .play {
				visibility: hidden;
			}

			html.dark .fur {
				fill: var(--raised);
			}

			html.dark .wash {
				fill: color-mix(in oklch, var(--yellow) 80%, var(--cream));
				mix-blend-mode: normal;
			}

			html.dark .two-rex[data-ann-heard='yes'] .dog.ann :is(.on-wash, .name, .added),
			html.dark .two-rex[data-bo-heard='yes'] .dog.bo :is(.on-wash, .name, .added) {
				fill: var(--on-accent);
			}

			@media (prefers-reduced-motion: no-preference) {
				.dog .play,
				.chew,
				.bubble {
					transform-box: fill-box;
					transform-origin: 50% 100%;
				}

				.tag {
					transform-box: fill-box;
					transform-origin: center;
				}

				.two-rex[data-ann='home'] .dog.ann .play,
				.two-rex[data-bo='home'] .dog.bo .play {
					animation: two-rex-leave 220ms ease-in;
				}

				.two-rex[data-ann='home'] .dog.ann .home,
				.two-rex[data-bo='home'] .dog.bo .home {
					animation: two-rex-arrive 220ms step-end;
				}

				.two-rex[data-ann='play'][data-ann-heard='yes'] .dog.ann .play,
				.two-rex[data-bo='play'][data-bo-heard='yes'] .dog.bo .play {
					animation: two-rex-back 220ms ease-in;
				}

				.two-rex[data-ann='home'] .dog.bo .chew,
				.two-rex[data-bo='home'] .dog.ann .chew {
					animation: two-rex-chew 160ms ease-in-out 2;
				}

				.two-rex[data-ann='home'] .dog.ann .home .tag,
				.two-rex[data-bo='home'] .dog.bo .home .tag {
					animation: two-rex-flip 200ms ease-out 220ms;
				}

				.two-rex[data-ann='play'][data-ann-heard='yes'] .dog.ann .play .tag,
				.two-rex[data-bo='play'][data-bo-heard='yes'] .dog.bo .play .tag {
					animation: two-rex-unmirror 220ms;
				}

				.two-rex[data-ann='home'] .owner.ann .bubble,
				.two-rex[data-ann='play'][data-ann-says='yes'] .owner.ann .bubble,
				.two-rex[data-bo='home'] .owner.bo .bubble,
				.two-rex[data-bo='play'][data-bo-says='yes'] .owner.bo .bubble {
					animation: two-rex-pop 180ms ease-out;
				}
			}

			@keyframes two-rex-leave {
				0% {
					visibility: visible;
					translate: 0 0;
				}
				50% {
					visibility: visible;
					translate: calc(var(--run) * -0.5) -6px;
				}
				100% {
					visibility: visible;
					translate: calc(var(--run) * -1) 0;
				}
			}

			@keyframes two-rex-back {
				0% {
					translate: calc(var(--run) * -1) 0;
					scale: -1 1;
				}
				50% {
					translate: calc(var(--run) * -0.5) -6px;
					scale: -1 1;
				}
				99% {
					scale: -1 1;
				}
				100% {
					translate: 0 0;
					scale: 1 1;
				}
			}

			@keyframes two-rex-arrive {
				0% {
					visibility: hidden;
				}
				100% {
					visibility: visible;
				}
			}

			@keyframes two-rex-chew {
				50% {
					rotate: -3deg;
				}
			}

			@keyframes two-rex-flip {
				0% {
					scale: 1 1;
				}
				50% {
					scale: 0 1;
				}
				100% {
					scale: 1 1;
				}
			}

			@keyframes two-rex-unmirror {
				0%,
				99% {
					scale: -1 1;
				}
				100% {
					scale: 1 1;
				}
			}

			@keyframes two-rex-pop {
				from {
					opacity: 0;
					scale: 0.6;
				}
				to {
					opacity: 1;
					scale: 1;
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
