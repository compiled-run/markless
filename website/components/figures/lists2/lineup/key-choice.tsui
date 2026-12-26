// The question under every lineup figure: tell the men apart by who he is (key suspect.id) or by where he stands (key i). Two real radio buttons, so arrow keys move between them and Tab passes through.
import { computed, element } from '@markless/core';
import type { Key } from './model.ts';
import { art } from './choice.art.ts';

export default function KeyChoice({
	value,
	onChoose,
}: {
	/** The key the line uses now. */
	readonly value: Key;
	/** Called with the answer the reader picked; return false to keep the old answer (the scene is busy). */
	readonly onChoose: (key: Key) => boolean | Promise<boolean>;
}) @{
	const byWho = computed(() => value === 'id');
	const byWhere = computed(() => value === 'i');
	const who = element<HTMLInputElement>();
	const where = element<HTMLInputElement>();

	async function changed(event: Event) {
		const box = event.target;
		if (!(box instanceof HTMLInputElement)) return;
		const next: Key = box.value === 'i' ? 'i' : 'id';
		const kept = next === 'i' ? who : where;
		const ok = await onChoose(next);
		if (ok) return;
		if (kept) kept.checked = true;
	}

	<form class="key-choice" onChange={changed}>
		<fieldset>
			<legend>Tell the men apart by</legend>
			<label class="option">
				<input el={who} type="radio" name="key" value="id" checked={byWho} aria-label="Tell the men apart by who he is, key suspect.id" />
				<svg class="card" viewBox={art.card} preserveAspectRatio="none" aria-hidden="true">
					<path class="paper" d={art.who.paper} />
					<path class="wash" d={art.who.wash} />
					<path class="ink" d={art.who.ink} />
				</svg>
				<svg class="mark" viewBox={art.mark} aria-hidden="true">
					<path class="paper" d={art.who.ring} />
					<path class="ink" d={art.who.ringInk} />
					<path class="tick" d={art.who.tick} />
				</svg>
				<span class="words" aria-hidden="true">
					<span class="say">who he is</span>
					<code>key suspect.id</code>
				</span>
			</label>
			<label class="option">
				<input el={where} type="radio" name="key" value="i" checked={byWhere} aria-label="Tell the men apart by where he stands, key i" />
				<svg class="card" viewBox={art.card} preserveAspectRatio="none" aria-hidden="true">
					<path class="paper" d={art.where.paper} />
					<path class="wash" d={art.where.wash} />
					<path class="ink" d={art.where.ink} />
				</svg>
				<svg class="mark" viewBox={art.mark} aria-hidden="true">
					<path class="paper" d={art.where.ring} />
					<path class="ink" d={art.where.ringInk} />
					<path class="tick" d={art.where.tick} />
				</svg>
				<span class="words" aria-hidden="true">
					<span class="say">where he stands</span>
					<code>key i</code>
				</span>
			</label>
		</fieldset>
		<style>
			.key-choice {
				container-type: inline-size;
				width: 100%;
				margin: 0;
			}

			fieldset {
				display: flex;
				justify-content: center;
				gap: 0.5rem;
				min-width: 0;
				margin: 0;
				padding: 0;
				border: 0;
			}

			legend {
				width: 100%;
				margin-bottom: 0.35rem;
				padding: 0;
				color: var(--ink);
				font: 700 0.95rem/1.2 'Shantell Sans', system-ui, sans-serif;
				text-align: center;
			}

			.option {
				position: relative;
				display: flex;
				align-items: center;
				gap: 0.45rem;
				flex: 0 1 12.5rem;
				min-width: 0;
				min-height: 3.4rem;
				padding: 0.35rem 0.7rem 0.4rem 0.6rem;
				color: var(--ink);
				cursor: pointer;
				touch-action: manipulation;
				-webkit-tap-highlight-color: transparent;
			}

			.option input {
				position: absolute;
				inset: 0;
				z-index: 1;
				width: 100%;
				height: 100%;
				margin: 0;
				opacity: 0;
				cursor: inherit;
			}

			.option:has(:focus-visible) {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
				border-radius: 10px;
			}

			svg {
				display: block;
				overflow: visible;
			}

			.card {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
			}

			.mark {
				position: relative;
				flex: none;
				width: 1.5rem;
				height: 1.5rem;
			}

			.words {
				position: relative;
				display: grid;
				gap: 0.1rem;
				min-width: 0;
				line-height: 1.15;
			}

			.say {
				font: 700 0.95rem/1.15 'Shantell Sans', system-ui, sans-serif;
				white-space: nowrap;
			}

			code {
				justify-self: start;
				padding: 0;
				border: 0;
				background: none;
				color: inherit;
				font-size: 0.78rem;
				white-space: nowrap;
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.ink,
			.tick {
				fill: var(--ink);
			}

			.wash,
			.tick {
				opacity: 0;
			}

			.option:has(:checked) {
				color: var(--on-accent);
			}

			.option:has(:checked) .wash {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
				opacity: 1;
			}

			.option:has(:checked) .tick {
				opacity: 1;
			}

			@container (max-width: 25rem) {
				fieldset {
					gap: 0.4rem;
				}

				.option {
					gap: 0.35rem;
					padding-inline: 0.5rem;
				}

				.mark {
					width: 1.3rem;
					height: 1.3rem;
				}

				.say {
					font-size: 0.86rem;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.wash,
				.tick {
					transition: opacity 160ms ease-out;
				}

				.option:active .card,
				.option:active .mark,
				.option:active .words {
					translate: 0 1px;
				}
			}
		</style>
	</form>
}
