import type { Children } from '@markless/core';
import { popover } from '@markless/ui';
import { art, BLANK_INK } from './term-art.ts';
import INK from './term-art.ink.svg?url';
import { liveTermInk } from './card-ink-picks.ts';
import { PICTURES, captionOf, glossaryHref, inGlossary, type Picture } from './term-glossary.ts';
import type { Mark } from './term-split.ts';

type Sketch = (typeof art)['events'];

const BLANK: Sketch = { paper: BLANK_INK, cover: BLANK_INK, pink: BLANK_INK, hatch: BLANK_INK, ink: BLANK_INK, fine: BLANK_INK, labels: [] };
const NO_PICTURE: Picture = { src: '', width: 0, ratio: 1, room: 0, origin: '', poses: [] };

const sketchOf = (word: string): Sketch | null =>
	word === 'events' ? art.events : word === 'values' ? art.values : word === 'instructions' ? art.instructions : word === 'elements' ? art.elements : word === 'component' ? art.component : word === 'pages folder' ? art.pagesFolder : word === 'middleware' ? art.middleware : null;

/** A word in running text that shows what it means: its one-line caption, with a small ink sketch for the words that have one, or the example's own drawing for a word from an example. `word` must be a key of `GLOSSARY`, `PICTURES` or `PLACES` in term-glossary.ts. Hover, keyboard focus or a tap opens it. */
export default function Term({ word }: { readonly word: string }) @{
	<popover.root class="term">
		<TermTip word={word} caption={captionOf(word)} sketch={sketchOf(word)}>{word}</TermTip>
		<style>
			.term {
				display: inline;
				font-family: inherit;
			}
		</style>
	</popover.root>
}

/** A `Term` whose words have code in them, shown as `marks`, the stretches `splitTerms` cuts. */
export function MarkedTerm({ word, marks }: { readonly word: string; readonly marks: readonly Mark[] }) @{
	<popover.root class="term">
		<TermTip word={word} caption={captionOf(word)} sketch={sketchOf(word)}>
			<Marks marks={marks} />
		</TermTip>
		<style>
			.term {
				display: inline;
				font-family: inherit;
			}
		</style>
	</popover.root>
}

// Popover gives tap, Escape and outside-press; hover and keyboard focus are added here, outside the headless family.
function TermTip({ word, caption, sketch, children }: { readonly word: string; readonly caption: string; readonly sketch: Sketch | null; readonly children: Children }) @{
	const tip = popover.state();

	<>
		<popover.trigger
			class="word"
			onPointerover={(event) => {
				if (event.pointerType !== 'touch') tip.open = true;
			}}
			onPointerout={(event) => {
				const went = event.relatedTarget as Node | null;
				if (event.pointerType !== 'touch' && (went === null || tip.contentEl?.contains(went) !== true)) tip.open = false;
			}}
			onFocus={(event) => {
				if ((event.target as HTMLElement).matches(':focus-visible')) tip.open = true;
			}}
			onBlur={(event) => {
				const went = event.relatedTarget as Node | null;
				if (went === null || tip.contentEl?.contains(went) !== true) tip.open = false;
			}}
			onClick={(event) => {
				if ((event as PointerEvent).pointerType === 'mouse') tip.open = true;
			}}
		>{children}</popover.trigger>
		<popover.content
			class="tip"
			data-term={word}
			aria-label={word}
			onPointerout={(event) => {
				const went = event.relatedTarget as Node | null;
				if (event.pointerType !== 'touch' && (went === null || (tip.contentEl?.contains(went) !== true && tip.triggerEl?.contains(went) !== true))) tip.open = false;
			}}
			onFocusout={(event) => {
				const went = event.relatedTarget as Node | null;
				if (went === null || (tip.contentEl?.contains(went) !== true && tip.triggerEl?.contains(went) !== true)) tip.open = false;
			}}
		>
			<TermCard word={word} caption={caption} sketch={sketch} />
		</popover.content>
		<style>
			.word {
				display: inline;
				padding: 0;
				border: 0;
				background: none;
				color: inherit;
				font: inherit;
				text-decoration: underline dotted var(--ink);
				text-decoration-thickness: 1.5px;
				text-underline-offset: 0.2em;
				cursor: help;
			}

			.word:hover,
			.word[ui-open] {
				text-decoration-style: solid;
			}

			.word:focus-visible {
				border-radius: 3px;
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.tip {
				z-index: 40;
				box-sizing: border-box;
				width: min(15rem, calc(100vw - 2rem));
				margin: 0;
				padding: 0.6rem 0.75rem 0.7rem;
				border: var(--tip-border);
				border-radius: var(--tip-radius);
				background: var(--paper);
				box-shadow: var(--tip-shadow);
				color: var(--ink);
				font-family: var(--tip-font);
				font-size: var(--step--1);
				line-height: 1.4;
				opacity: 1;
				text-align: start;
				position-area: block-end span-inline-end;
				position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
				margin-block: 0.4rem;
			}

			/* Hover waits the same short moment as the code tips; keyboard focus does not. */
			.word:hover:not(:focus-visible) + .tip {
				animation: tsrx-tip-wait 1ms var(--tip-delay) backwards;
			}

			/* Bridges the gap to the word, so a pointer crossing it never leaves the term. */
			.tip::before {
				content: '';
				position: absolute;
				inset: -0.6rem 0;
				z-index: -1;
			}

			.tip:is([ui-closed], [hidden]) {
				display: none;
			}
		</style>
	</>
}

/** Text cut into plain and code stretches, the code shown as inline code. */
export function Marks({ marks }: { readonly marks: readonly Mark[] }) @{
	<span>
		@for (const mark of marks; key mark.key) {
			@if (mark.code) {
				<code>{mark.text}</code>
			} @else {
				<span>{mark.text}</span>
			}
		}
		<style>
			/* Inline code is an inline box, which stops a term's underline from carrying through it. */
			span,
			code {
				text-decoration: inherit;
			}
		</style>
	</span>
}

function TermCard({ word, caption, sketch }: { readonly word: string; readonly caption: string; readonly sketch: Sketch | null }) @{
	const picture = PICTURES[word]?.picture ?? null;
	// An @if here could not be rebuilt when the props change, since its rows bind attributes; the empty card is hidden instead.
	const shown = picture ?? NO_PICTURE;
	const drawn = sketch ?? BLANK;
	const ink = liveTermInk(word) ?? '';

	<>
		<span class={picture ? 'picture' : 'picture none'} aria-hidden="true">
			@for (const pose of shown.poses; key pose.label) {
				<span class="pose">
					<span class="stage" style={{ height: shown.room + 'rem' }}>
						<img
							class="part"
							src={shown.src}
							alt=""
							style={{ width: shown.width + 'rem', aspectRatio: shown.ratio, transformOrigin: shown.origin, rotate: pose.rotate, translate: pose.translate }}
						/>
					</span>
					<span class="hand">{pose.label}</span>
				</span>
			}
		</span>
		<svg class={sketch ? 'sketch' : 'sketch none'} viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
			<use class="paper" href={INK + drawn.paper} />
			<use class="pink" href={INK + drawn.pink} />
			<use class="hatch" href={INK + drawn.hatch} />
			<use class="paper" href={INK + drawn.cover} />
			<use class="fine" href={INK + drawn.fine} />
			<use class="ink" href={INK + drawn.ink} />
			@for (const label of drawn.labels; key label.key) {
				<text class="hand" x={label.x} y={label.y} transform={'rotate(' + label.tilt + ' ' + label.x + ' ' + label.y + ')'}>{label.text}</text>
			}
		</svg>
		@if (ink) {
			<span class="ink-sheet" data-ink={ink} aria-hidden="true"></span>
		}
		<span class="caption">{caption}</span>
		@if (inGlossary(word)) {
			<a class="more" href={glossaryHref(word)}>
				In the glossary
			</a>
		}
		<style>
			.sketch {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.paper {
				fill: var(--paper);
				stroke: var(--paper);
			}

			.pink {
				fill: var(--pink);
				stroke: var(--pink);
				stroke-width: 1.2;
				opacity: 0.55;

				html.dark & {
					opacity: 0.85;
				}
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.8;
				stroke-linecap: round;
			}

			.ink {
				fill: var(--ink);
			}

			.fine {
				fill: var(--ink);
				opacity: 0.75;
			}

			.picture {
				display: flex;
				justify-content: space-around;
				gap: 0.5rem;
				margin-bottom: 0.4rem;
			}

			.pose {
				display: flex;
				flex-direction: column;
				align-items: center;
				gap: 0.2rem;
			}

			.stage {
				display: flex;
				align-items: center;
			}

			.part {
				display: block;
				height: auto;
			}

			.pose .hand {
				display: block;
				line-height: 1;
			}

			.hand {
				fill: var(--ink);
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: 12.5px;
				font-weight: 800;
			}

			.caption {
				margin: 0.4rem 0 0;
				color: var(--ink);
			}

			.more {
				display: block;
				margin-top: 0.35rem;
				color: var(--ink);
				font-size: 0.9em;
				text-decoration-color: var(--link-underline);
				text-decoration-thickness: 0.12em;
				text-underline-offset: 0.16em;
			}

			.none {
				display: none;
			}
		</style>
	</>
}
