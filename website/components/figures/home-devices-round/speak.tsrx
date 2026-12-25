import { state } from '@markless/core';
import Stage from './stage.tsrx';
import INK from './speak.ink.svg?url';

function Play({ target }: { target:string }) @{
	let round = state(0);

	<button
		class="toy"
		type="button"
		style={'position:absolute;inset:0;visibility:var(--' + target + ')'}
		aria-label="Boop the puppy’s nose"
		data-round={round}
		data-beat={round % 2}

		onClick={() => round += 1}
		onKeyDown={(event) => {
			if (event.key === 'Escape') round = 0;
		}}
	>
		<svg viewBox="0 0 360 180" aria-hidden="true">
			<use href={INK+'#desk'} />
			<use class="ears" href={INK+'#ears'} />
			<use class="head" href={INK+'#face'} />
			<use class="bark" href={INK+'#bark'} />
		</svg>
		<span aria-live="polite">{round === 0 ? '' : round === 1 ? 'Woof!' : 'Woof! The puppy has barked ' + round + ' times.'}</span>
		<style>
			button { width:100%;height:100%;border:0;background:none;padding:0;cursor:pointer;touch-action:none;overflow:hidden; }
			button:focus-visible { outline:2px dashed var(--on-accent);outline-offset:-3px; }
			svg { width:100%;height:100%;display:block;pointer-events:none; }
			span { position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden; }
			.ears { transform-origin:180px 50px; }
			.head { transform-origin:180px 144px; }
			.bark { opacity:0; }
			[data-beat="1"] .head { rotate:-3deg; }
			[data-beat="1"] .bark { opacity:1; }
			@media (prefers-reduced-motion:no-preference) {
				[data-beat="1"] .ears { animation:flap 530ms; }
				[data-beat="0"]:not([data-round="0"]) .ears { animation:flapAgain 530ms; }
				@keyframes flap { 15% {scale:1.45 .28} 46% {scale:1.09 1.1} 68% {scale:1.21 .78} }
				@keyframes flapAgain { 15% {scale:1.45 .28} 46% {scale:1.09 1.1} 68% {scale:1.21 .78} }
				[data-beat="1"] .head { animation:nod 440ms; }
				[data-beat="0"]:not([data-round="0"]) .head { animation:nodAgain 440ms; }
				@keyframes nod { 21% {scale:1.12 1.05} 60% {scale:.98 .93} }
				@keyframes nodAgain { 21% {scale:1.12 1.05} 60% {scale:.98 .93} }
				[data-beat="1"] .bark { animation:woof 550ms; }
				[data-beat="0"]:not([data-round="0"]) .bark { animation:woofAgain 550ms; }
				@keyframes woof { 0%,85% {opacity:1} }
				@keyframes woofAgain { 0%,85% {opacity:1} }
			}
		</style>
	</button>
}

export default function Speak() @{
	<Stage app="speak" first="phone">
		<Play target="browser" />
		<Play target="phone" />
		<Play target="mac" />
	</Stage>
}
