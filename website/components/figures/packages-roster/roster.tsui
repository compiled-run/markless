// The Markless packages as a deck of character cards: search and filters send cards away and bring them back; press a card to turn it over.
import { state } from '@markless/core';
import { asset } from '../../../site-base.ts';
import { INK_MARKS } from '../../docs/ink-marks.ts';
import { CAST, CORNER, GETS, GROUND, KINDS, NOBODY, slots, tagOf } from './cast.ts';

const ALL = CAST.length;

export default function PackagesRoster() @{
	const marks = asset(INK_MARKS) + '#';
	let query = state('');
	let get = state('any');
	let kind = state('any');
	let at = state(CAST.map((member) => member.key));
	let gone = state(CAST.map(() => false));
	let shown = state(ALL);
	let turned = state(-1);
	let copied = state(-1);
	let said = state('');

	const sort = () => {
		const next = slots(query, get, kind);
		at = next.map((slot, i) => (slot >= 0 ? slot : at[i] ?? i));
		gone = next.map((slot) => slot < 0);
		shown = next.filter((slot) => slot >= 0).length;
		if (turned >= 0 && next[turned] === -1) turned = -1;
		said = shown === 0 ? 'No package matches.' : 'Showing ' + shown + ' of ' + ALL + ' packages.';
	};
	const isGone = (key: number) => gone[key] === true;
	const placeOf = (key: number) => at[key] ?? key;
	const everyone = () => {
		query = '';
		get = 'any';
		kind = 'any';
		sort();
	};
	const turn = (key: number) => {
		turned = turned === key ? -1 : key;
		if (copied !== -1) copied = -1;
	};
	const copy = (key: number, command: string) => {
		void navigator.clipboard?.writeText(command).then(
			() => {
				copied = key;
				said = 'Copied ' + command;
			},
			() => {
				said = 'Copying is blocked here. Select the command instead.';
			},
		);
	};

	<figure
		class="anatomy packages-roster"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			turned = -1;
		}}
	>
		<div class="finder">
			<label class="search">
				<svg viewBox="0 0 24 24" aria-hidden="true">
					<use href={marks + 'lens'} />
				</svg>
				<input
					type="search"
					placeholder="Search packages"
					aria-label="Search packages by name or job"
					value={query}
					onInput={(event) => {
						if (!(event.currentTarget instanceof HTMLInputElement)) return;
						query = event.currentTarget.value;
						sort();
					}}
				/>
			</label>
			<div class="chips" role="group" aria-labelledby="roster-get">
				<span class="legend" id="roster-get">How you get it</span>
				@for (const option of GETS; key option.value) {
					<button
						class="chip"
						type="button"
						aria-pressed={get === option.value ? 'true' : 'false'}
						onClick={() => {
							get = option.value;
							sort();
						}}
					>
						{option.label}
					</button>
				}
			</div>
			<div class="chips" role="group" aria-labelledby="roster-kind">
				<span class="legend" id="roster-kind">What it is</span>
				@for (const option of KINDS; key option.value) {
					<button
						class="chip"
						type="button"
						aria-pressed={kind === option.value ? 'true' : 'false'}
						onClick={() => {
							kind = option.value;
							sort();
						}}
					>
						{option.label}
					</button>
				}
			</div>
		</div>

		<ul class="deck" data-count={shown} style={'--n:' + shown}>
			@for (const member of CAST; key member.key) {
				<li
					class="card"
					data-gone={isGone(member.key) ? 'true' : 'false'}
					data-turned={turned === member.key ? 'true' : 'false'}
					data-get={member.get}
					style={'--at:' + placeOf(member.key) + ';--k:' + member.key}
					aria-hidden={isGone(member.key) ? 'true' : 'false'}
				>
					<button
						class="turn"
						type="button"
						tabindex={isGone(member.key) ? -1 : 0}
						aria-expanded={turned === member.key ? 'true' : 'false'}
						onClick={() => turn(member.key)}
					>
						<span class="faces">
							<span class="front">
								<img src={member.art} alt={member.who} width="120" height="120" draggable="false" />
								<span class="scope">{member.scope}</span>
								<span class="short">{member.short}</span>
								<span class="tag">{tagOf(member)}</span>
								<img class="corner" src={CORNER} alt="" width="40" height="40" />
							</span>
							<span class="back">
								<span class="name">{member.name}</span>
								<span class="job">{member.job}</span>
								<img class="mini" src={member.art} alt="" width="120" height="120" />
								@if (member.command !== '') {
									<code class="line">{member.command}</code>
								} @else {
									<span class="note">{member.note}</span>
								}
							</span>
						</span>
					</button>
					<span class="extras">
						<button
							class="copy"
							type="button"
							hidden={member.command === ''}
							tabindex={turned === member.key ? 0 : -1}
							aria-label={'Copy the command: ' + member.command}
							onClick={() => copy(member.key, member.command)}
						>
							<svg viewBox="0 0 24 24" aria-hidden="true">
								<use href={marks + (copied === member.key ? 'copied' : 'copy')} />
							</svg>
							{copied === member.key ? 'Copied' : 'Copy'}
						</button>
						<a
							class="more"
							href={member.href === '' ? '#' : member.href}
							hidden={member.href === ''}
							tabindex={turned === member.key ? 0 : -1}
						>
							More
						</a>
					</span>
				</li>
			}
		</ul>

		<p class="nobody" data-shown={shown === 0 ? 'true' : 'false'}>
			<span class="field">
				<img class="weed" src={NOBODY} alt="" width="40" height="40" />
				<img class="land" src={GROUND} alt="" width="240" height="16" />
			</span>
			<span>No package matches.</span>
			<button class="everyone" type="button" onClick={everyone}>Show every package</button>
		</p>
		<p class="said" aria-live="polite">{said}</p>

		<style>
			.packages-roster {
				container-type: inline-size;
				margin: 1.5rem 0 2rem;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				color: var(--ink);
			}
			.packages-roster .finder {
				display: grid;
				gap: 0.6rem;
				margin-bottom: 1.1rem;
			}
			.packages-roster .search {
				display: flex;
				align-items: center;
				gap: 0.5rem;
				padding: 0.35rem 0.7rem;
				border: 2px solid var(--ink);
				border-radius: 0.6rem 0.8rem 0.7rem 0.9rem;
				background: var(--raised);
			}
			.packages-roster .search svg {
				flex: none;
				width: 1.3rem;
				height: 1.3rem;
				color: var(--ink);
			}
			.packages-roster .search input::-webkit-search-cancel-button {
				appearance: none;
			}
			.packages-roster .search input {
				flex: 1;
				min-width: 0;
				border: 0;
				background: none;
				color: inherit;
				font: inherit;
				font-size: 1rem;
				outline: none;
			}
			.packages-roster .search:focus-within {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
			}
			.packages-roster .chips {
				display: flex;
				flex-wrap: wrap;
				align-items: center;
				gap: 0.4rem;
			}
			.packages-roster .legend {
				margin-right: 0.3rem;
				font-size: 0.85rem;
				font-weight: 700;
			}
			.packages-roster .chip {
				padding: 0.1rem 0.65rem;
				border: 2px solid var(--ink);
				border-radius: 999px;
				background: none;
				color: inherit;
				font: inherit;
				font-size: 0.85rem;
				cursor: pointer;
				user-select: none;
			}
			.packages-roster .chip[aria-pressed='true'] {
				background: var(--yellow);
				color: var(--on-accent);
			}
			.packages-roster .chip:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}
			@container (max-width: 429px) {
				.packages-roster .legend {
					width: 100%;
				}
			}

			.packages-roster .deck {
				--cols: 2;
				--gap: 0.7rem;
				--cw: calc((100cqw - (var(--cols) - 1) * var(--gap)) / var(--cols));
				--ch: calc(var(--cw) * 1.3);
				position: relative;
				height: max(0px, calc(round(up, var(--n) / var(--cols), 1) * (var(--ch) + var(--gap)) - var(--gap)));
				margin: 0;
				padding: 0;
				list-style: none;
			}
			@container (min-width: 430px) {
				.packages-roster .deck {
					--cols: 3;
				}
			}
			@container (min-width: 600px) {
				.packages-roster .deck {
					--cols: 4;
					--gap: 0.9rem;
				}
			}
			.packages-roster .card {
				position: absolute;
				top: 0;
				left: 0;
				width: var(--cw);
				height: var(--ch);
				margin: 0;
				translate: calc(mod(var(--at), var(--cols)) * (var(--cw) + var(--gap))) calc(round(down, var(--at) / var(--cols), 1) * (var(--ch) + var(--gap)));
			}
			.packages-roster .card[data-gone='true'] {
				opacity: 0;
				transform: translateY(2.5rem) rotate(calc((mod(var(--k), 3) - 1) * 9deg)) scale(0.55);
				pointer-events: none;
			}
			.packages-roster .turn {
				display: block;
				width: 100%;
				height: 100%;
				padding: 0;
				border: 0;
				background: none;
				color: inherit;
				font: inherit;
				text-align: left;
				cursor: pointer;
				perspective: 900px;
			}
			.packages-roster .turn:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 4px;
				border-radius: 0.7rem;
			}
			.packages-roster .faces {
				position: relative;
				display: block;
				width: 100%;
				height: 100%;
				transform-style: preserve-3d;
			}
			.packages-roster .card[data-turned='true'] .faces {
				transform: rotateY(180deg);
			}
			.packages-roster .back,
			.packages-roster .card[data-turned='true'] .front {
				visibility: hidden;
			}
			.packages-roster .card[data-turned='true'] .back {
				visibility: visible;
			}
			.packages-roster .front,
			.packages-roster .back {
				position: absolute;
				inset: 0;
				display: flex;
				flex-direction: column;
				border: 2px solid var(--ink);
				border-radius: 0.55rem 0.75rem 0.6rem 0.8rem;
				background: var(--figure-sheet);
				box-shadow: 3px 4px 0 var(--figure-shade);
				-webkit-backface-visibility: hidden;
				backface-visibility: hidden;
				overflow: hidden;
			}
			.packages-roster .front {
				overflow: visible;
				border-bottom-right-radius: 0.2rem;
				align-items: center;
				padding: 0.35rem 0.4rem 0.5rem;
				text-align: center;
			}
			.packages-roster .front img {
				display: block;
				width: min(100%, calc(var(--ch) - 4.4rem));
				height: auto;
				aspect-ratio: 1;
				border-radius: 0.35rem;
				background: color-mix(in oklch, var(--paper) 70%, transparent);
			}
			.packages-roster .front .corner {
				position: absolute;
				right: -2px;
				bottom: -2px;
				width: 2.3rem;
				height: auto;
				aspect-ratio: 1;
				border-radius: 0;
				background: none;
			}
			.packages-roster .mini {
				display: none;
			}
			@container (min-width: 600px) {
				.packages-roster .mini {
					display: block;
					align-self: flex-end;
					width: 3.6rem;
					height: auto;
					margin-top: auto;
					margin-bottom: -0.2rem;
				}
				.packages-roster .mini + .line,
				.packages-roster .mini + .line + .note,
				.packages-roster .mini ~ .note {
					margin-top: 0;
				}
			}
			.packages-roster .scope {
				margin-top: 0.15rem;
				min-height: 1.1em;
				font-family: var(--font-mono);
				font-size: 0.68rem;
				line-height: 1.1;
				opacity: 0.7;
			}
			.packages-roster .short {
				font-family: var(--font-mono);
				font-size: clamp(0.7rem, calc(var(--cw) / 12), 0.95rem);
				font-weight: 700;
				line-height: 1.15;
				overflow-wrap: anywhere;
			}
			.packages-roster .tag {
				margin-top: auto;
				font-size: 0.68rem;
				line-height: 1.2;
				opacity: 0.75;
			}
			.packages-roster .back {
				gap: 0.35rem;
				padding: 0.55rem 0.6rem 2.8rem;
				transform: rotateY(180deg);
			}
			.packages-roster .back .name {
				font-family: var(--font-mono);
				font-size: 0.72rem;
				font-weight: 700;
				line-height: 1.2;
				overflow-wrap: anywhere;
			}
			.packages-roster .job {
				font-size: clamp(0.72rem, calc(var(--cw) / 13.5), 0.88rem);
				line-height: 1.3;
			}
			.packages-roster .line,
			.packages-roster .note {
				margin-top: auto;
				padding: 0.25rem 0.35rem;
				border-radius: 0.3rem;
				font-size: 0.66rem;
				line-height: 1.25;
				overflow-wrap: anywhere;
			}
			.packages-roster .line {
				background: var(--slab);
				color: var(--slab-ink);
				font-family: var(--font-mono);
			}
			.packages-roster .note {
				border: 1.5px dashed var(--ink);
			}
			.packages-roster .extras {
				position: absolute;
				right: 0.5rem;
				bottom: 0.45rem;
				left: 0.5rem;
				display: flex;
				justify-content: space-between;
				gap: 0.4rem;
				visibility: hidden;
			}
			.packages-roster .card[data-turned='true'] .extras {
				visibility: visible;
			}
			.packages-roster .copy,
			.packages-roster .more,
			.packages-roster .everyone {
				display: inline-flex;
				align-items: center;
				gap: 0.2rem;
				padding: 0.05rem 0.45rem;
				border: 2px solid var(--ink);
				border-radius: 0.4rem;
				background: none;
				color: inherit;
				font: inherit;
				font-size: 0.75rem;
				text-decoration: none;
				cursor: pointer;
				user-select: none;
			}
			.packages-roster .more {
				margin-left: auto;
			}
			.packages-roster .extras [hidden] {
				display: none;
			}
			.packages-roster .copy svg {
				width: 0.95rem;
				height: 0.95rem;
			}
			.packages-roster .everyone {
				margin-top: 0.3rem;
				padding: 0.2rem 0.8rem;
				font-size: 0.9rem;
			}
			.packages-roster .everyone:focus-visible,
			.packages-roster .copy:focus-visible,
			.packages-roster .more:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}
			.packages-roster .nobody {
				display: none;
				justify-items: center;
				gap: 0.3rem;
				margin: 0.5rem 0 0;
				font-weight: 700;
			}
			.packages-roster .nobody[data-shown='true'] {
				display: grid;
			}
			.packages-roster .field {
				display: grid;
				justify-items: center;
				width: min(100%, 18rem);
			}
			.packages-roster .weed {
				width: 3.2rem;
				height: auto;
				margin-bottom: -0.45rem;
			}
			.packages-roster .land {
				width: 100%;
				height: auto;
			}
			.packages-roster .said {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
			}
			@media (prefers-reduced-motion: no-preference) {
				.packages-roster .card {
					transition:
						translate 0.5s cubic-bezier(0.3, 1.35, 0.5, 1) calc(var(--at) * 22ms),
						transform 0.45s cubic-bezier(0.3, 1.3, 0.5, 1) calc(var(--at) * 22ms),
						opacity 0.3s ease calc(var(--at) * 22ms);
				}
				.packages-roster .card[data-gone='true'] {
					transition:
						transform 0.35s cubic-bezier(0.5, 0, 0.9, 0.5),
						opacity 0.3s ease 0.05s;
				}
				.packages-roster .deck {
					transition: height 0.4s ease;
				}
				.packages-roster .faces {
					transition: transform 0.5s cubic-bezier(0.3, 1.25, 0.5, 1);
				}
				.packages-roster .front,
				.packages-roster .back {
					transition: visibility 0s linear 0.12s;
				}
				.packages-roster .card[data-turned='true'] .extras {
					transition: visibility 0s linear 0.35s;
				}
				.packages-roster .nobody[data-shown='true'] .weed {
					animation: packages-roster-roll 1.6s cubic-bezier(0.2, 0.6, 0.4, 1) both;
				}
			}
			@keyframes packages-roster-roll {
				from {
					translate: -7rem 0;
					rotate: -400deg;
					opacity: 0;
				}
				20% {
					opacity: 1;
				}
			}
		</style>
	</figure>
}
