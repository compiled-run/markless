// A spell book: the left page is the .mdx file in plain text, the right page is what readers see; a wax seal writes a component tag into the text, and its charm comes alive on the page.
import { state } from '@markless/core';

const CHARMS = [
	{ name: 'cauldron', tag: '<Cauldron />', poke: 'Stir the cauldron' },
	{ name: 'candle', tag: '<Candle />', poke: 'Blow on the candle' },
	{ name: 'crystal', tag: '<Crystal />', poke: 'Rub the crystal ball' },
];

const tagOf = (name: string) => CHARMS.find((charm) => charm.name === name)?.tag ?? '';
const pokeOf = (name: string) => CHARMS.find((charm) => charm.name === name)?.poke ?? '';

export default function MarkdownSpell() @{
	let charm = state('cauldron');
	let pokes = state(0);
	let beat = state('rest');
	let said = state('');

	function seal(name: string) {
		charm = name;
		pokes = 0;
		beat = beat === 'seal-a' ? 'seal-b' : 'seal-a';
		said = `The file now says ${tagOf(name)}, and the page shows a live ${name}.`;
	}

	function poke() {
		pokes = pokes + 1;
		beat = beat === 'poke-a' ? 'poke-b' : 'poke-a';
		said = `The ${charm} on the page answers: it is a component, alive inside the Markdown.`;
	}

	<figure class="pages-run markdown3-spell" data-charm={charm} data-beat={beat} data-brew={pokes % 3}>
		<div class="book">
			<div class="source">
				<p class="file">pages/night.mdx</p>
				<p class="line">
					<b>#</b> Night spell
				</p>
				<p class="line">
					Whisper <b>**</b>three times<b>**</b>.
				</p>
				<p class="line tag">{tagOf(charm)}</p>
			</div>
			<div class="page">
				<p class="title">Night spell</p>
				<p class="text">
					Whisper <strong>three times</strong>.
				</p>
				<button class="charm" aria-label={pokeOf(charm)} onClick={poke}>
					<i class="body" />
					<i class="brew" />
					<i class="flame" />
					<i class="bubble one" />
					<i class="bubble two" />
					<i class="bubble three" />
				</button>
			</div>
		</div>

		<div class="seals">
			@for (const each of CHARMS; key each.name) {
				<button
					class="seal"
					data-seal={each.name}
					aria-pressed={charm === each.name ? 'true' : 'false'}
					aria-label={'Seal the page with ' + each.tag}
					onClick={() => seal(each.name)}
				>
					<i />
					<span>{each.tag}</span>
				</button>
			}
		</div>

		<figcaption class="sr">
			An open ink spell book. The left page is the file pages/night.mdx in plain text: a line starting with #, a line with two words between double stars, and a line that is a component tag, &lt;Cauldron /&gt;. The right page is what readers see: the # line is a big heading, the starred words are bold, and in place of the tag stands a live cauldron. Press the cauldron to stir it: it bubbles and its brew changes colour. Below the book are three wax seals, &lt;Cauldron /&gt;, &lt;Candle /&gt; and &lt;Crystal /&gt;: press one, and its tag is written into the file and its charm appears on the page, a candle that flares when blown on, or a crystal ball that glows when rubbed.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.markdown3-spell {
				margin: var(--space-m) auto;
				max-width: 640px;
				font-family: 'Shantell Sans', sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.markdown3-spell .book,
			.markdown3-spell .seals {
				--u: calc(100cqw / 200);
				position: relative;
				box-sizing: border-box;
				container-type: inline-size;
				margin: 0;
				background: 0 0 / 100% 100% no-repeat;
			}

			.markdown3-spell .book {
				aspect-ratio: 200 / 120;
				background-image: url(/examples/ink/pages-markdown3-book.svg);
				color: var(--on-accent);
			}

			.markdown3-spell p {
				margin: 0;
			}

			.markdown3-spell .source {
				position: absolute;
				left: calc(14 * var(--u));
				top: calc(14 * var(--u));
				width: calc(78 * var(--u));
				display: grid;
				gap: calc(5 * var(--u));
				font: calc(6 * var(--u)) / 1.3 var(--font-mono);
			}

			.markdown3-spell .file {
				font-size: calc(4.2 * var(--u));
				opacity: 0.7;
			}

			.markdown3-spell .source b {
				color: var(--figure-error);
			}

			.markdown3-spell .tag {
				justify-self: start;
				padding: 0 calc(1 * var(--u));
				background: color-mix(in oklch, var(--pink) 60%, var(--cream));
				font-weight: 700;
			}

			.markdown3-spell .page {
				position: absolute;
				left: calc(108 * var(--u));
				top: calc(14 * var(--u));
				width: calc(78 * var(--u));
				height: calc(94 * var(--u));
			}

			.markdown3-spell .title {
				font: 800 calc(10 * var(--u)) / 1.1 'Shantell Sans', sans-serif;
			}

			.markdown3-spell .text {
				margin-top: calc(3 * var(--u));
				font: calc(6 * var(--u)) / 1.3 'Shantell Sans', sans-serif;
			}

			.markdown3-spell button {
				padding: 0;
				border: 0;
				background: none;
				color: inherit;
				font: inherit;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			.markdown3-spell button:focus-visible {
				outline: 2px dashed var(--on-accent);
				outline-offset: 2px;
			}

			.markdown3-spell .charm {
				position: absolute;
				left: calc(11 * var(--u));
				top: calc(26 * var(--u));
				width: calc(56 * var(--u));
				height: calc(70 * var(--u));
				--glow: var(--yellow);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 4px var(--glow));
			}

			.markdown3-spell .charm:is(:hover, :focus-visible) {
				--glow: var(--pink);
			}

			.markdown3-spell .charm i {
				position: absolute;
				display: block;
				background-position: 0 0;
				background-size: 100% 100%;
				background-repeat: no-repeat;
			}

			.markdown3-spell .body {
				left: 0;
				top: calc(14 * var(--u));
				width: calc(56 * var(--u));
				height: calc(56 * var(--u));
			}

			.markdown3-spell[data-charm='cauldron'] .body {
				background-image: url(/examples/ink/pages-markdown3-cauldron.svg);
			}

			.markdown3-spell[data-charm='candle'] .body {
				background-image: url(/examples/ink/pages-markdown3-candle.svg);
			}

			.markdown3-spell[data-charm='crystal'] .body {
				background-image: url(/examples/ink/pages-markdown3-crystal.svg);
			}

			.markdown3-spell .brew {
				left: calc(8.4 * var(--u));
				top: calc(39 * var(--u));
				width: calc(39 * var(--u));
				height: calc(7 * var(--u));
				border-radius: 50%;
				opacity: 0.85;
			}

			.markdown3-spell:not([data-charm='cauldron']) .brew,
			.markdown3-spell:not([data-charm='cauldron']) .bubble,
			.markdown3-spell:not([data-charm='candle']) .flame {
				display: none;
			}

			.markdown3-spell[data-brew='1'] .brew {
				background: var(--purple);
			}

			.markdown3-spell[data-brew='2'] .brew {
				background: var(--pink);
			}

			.markdown3-spell .bubble {
				width: calc(5.6 * var(--u));
				height: calc(5.6 * var(--u));
				top: calc(34 * var(--u));
				background-image: url(/examples/ink/pages-markdown3-bubble.svg);
				opacity: 0;
			}

			.markdown3-spell .bubble.one {
				left: calc(17 * var(--u));
			}

			.markdown3-spell .bubble.two {
				left: calc(26 * var(--u));
			}

			.markdown3-spell .bubble.three {
				left: calc(35 * var(--u));
			}

			.markdown3-spell .flame {
				left: calc(21 * var(--u));
				top: calc(18 * var(--u));
				width: calc(14 * var(--u));
				height: calc(14 * var(--u));
				background-image: url(/examples/ink/pages-markdown3-flame.svg);
				transform-origin: 50% 100%;
			}

			.markdown3-spell[data-charm='crystal'][data-beat^='poke'] .body {
				filter: drop-shadow(0 0 calc(3 * var(--u)) var(--purple));
			}

			.markdown3-spell .seals {
				aspect-ratio: 200 / 26;
				display: grid;
				grid-template-columns: repeat(3, 1fr);
				margin-top: var(--space-2xs);
			}

			.markdown3-spell .seal {
				position: relative;
				display: grid;
				grid-template-columns: auto auto;
				justify-content: center;
				align-items: center;
				gap: calc(2 * var(--u));
			}

			.markdown3-spell .seal i {
				display: block;
				width: calc(18 * var(--u));
				height: calc(18 * var(--u));
				background: 0 0 / 100% 100% no-repeat;
			}

			.markdown3-spell .seal[data-seal='cauldron'] i {
				background-image: url(/examples/ink/pages-markdown3-seal-cauldron.svg);
			}

			.markdown3-spell .seal[data-seal='candle'] i {
				background-image: url(/examples/ink/pages-markdown3-seal-candle.svg);
			}

			.markdown3-spell .seal[data-seal='crystal'] i {
				background-image: url(/examples/ink/pages-markdown3-seal-crystal.svg);
			}

			.markdown3-spell .seal span {
				font: 700 calc(5 * var(--u)) var(--font-mono);
				color: var(--ink);
			}

			.markdown3-spell .seal[aria-pressed='false'] i {
				--glow: var(--yellow);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 4px var(--glow));
			}

			.markdown3-spell .seal:is(:hover, :focus-visible) i {
				--glow: var(--pink);
				filter: drop-shadow(0 0 1px var(--glow)) drop-shadow(0 0 4px var(--glow));
			}

			.markdown3-spell .seal[aria-pressed='true'] {
				cursor: default;
			}

			.markdown3-spell .seal[aria-pressed='true'] span {
				text-decoration: underline 2px var(--pink);
			}

			@media (prefers-reduced-motion: no-preference) {
				.markdown3-spell .flame {
					animation: markdown3-spell-flicker 900ms ease-in-out infinite alternate;
				}

				.markdown3-spell[data-beat^='seal'] .tag {
					animation: markdown3-spell-ink 420ms ease-out both;
				}

				.markdown3-spell[data-beat='seal-a'] .body {
					animation: markdown3-spell-summon-a 480ms ease-out both;
				}

				.markdown3-spell[data-beat='seal-b'] .body {
					animation: markdown3-spell-summon-b 480ms ease-out both;
				}

				.markdown3-spell[data-beat='poke-a'] .bubble {
					animation: markdown3-spell-rise-a 900ms ease-out both;
				}

				.markdown3-spell[data-beat='poke-b'] .bubble {
					animation: markdown3-spell-rise-b 900ms ease-out both;
				}

				.markdown3-spell .bubble.two {
					animation-delay: 150ms;
				}

				.markdown3-spell .bubble.three {
					animation-delay: 300ms;
				}

				.markdown3-spell[data-beat='poke-a'] .flame {
					animation: markdown3-spell-flare-a 700ms ease-out;
				}

				.markdown3-spell[data-beat='poke-b'] .flame {
					animation: markdown3-spell-flare-b 700ms ease-out;
				}

				.markdown3-spell[data-charm='crystal'][data-beat='poke-a'] .body {
					animation: markdown3-spell-wobble-a 500ms ease-in-out;
				}

				.markdown3-spell[data-charm='crystal'][data-beat='poke-b'] .body {
					animation: markdown3-spell-wobble-b 500ms ease-in-out;
				}
			}

			@keyframes markdown3-spell-flicker {
				to {
					scale: 0.9 1.08;
				}
			}

			@keyframes markdown3-spell-ink {
				from {
					clip-path: inset(0 100% 0 0);
				}
				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes markdown3-spell-summon-a {
				from {
					scale: 0.2;
					opacity: 0;
					rotate: -20deg;
				}
			}

			@keyframes markdown3-spell-summon-b {
				from {
					scale: 0.2;
					opacity: 0;
					rotate: -20deg;
				}
			}

			@keyframes markdown3-spell-rise-a {
				15% {
					opacity: 1;
				}
				to {
					opacity: 0;
					translate: 0 calc(-26 * var(--u));
				}
			}

			@keyframes markdown3-spell-rise-b {
				15% {
					opacity: 1;
				}
				to {
					opacity: 0;
					translate: 0 calc(-26 * var(--u));
				}
			}

			@keyframes markdown3-spell-flare-a {
				25% {
					scale: 1.3 0.45;
					rotate: 35deg;
				}
				60% {
					scale: 0.9 1.15;
					rotate: -8deg;
				}
			}

			@keyframes markdown3-spell-flare-b {
				25% {
					scale: 1.3 0.45;
					rotate: 35deg;
				}
				60% {
					scale: 0.9 1.15;
					rotate: -8deg;
				}
			}

			@keyframes markdown3-spell-wobble-a {
				30% {
					rotate: -8deg;
				}
				70% {
					rotate: 8deg;
				}
			}

			@keyframes markdown3-spell-wobble-b {
				30% {
					rotate: -8deg;
				}
				70% {
					rotate: 8deg;
				}
			}

			.pages-run .sr {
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
