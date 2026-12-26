// A person object drawn as a paper ID card or a stamped form: a press changes one field, which is struck and written again; the other field is left as it was.
import { computed, state } from '@markless/core';
import { ALIASES, crossedAge, describe, disguised, droppedAge, gapOf, isAlias, NAMES, press, startOf, trailSlots, type Field, type Variant, type View } from './model.ts';
import { art } from './object.art.ts';
import INK from './object.ink.svg?url';

const { ROWS, SIZES, SLOTS, LINES, TRAIL_SIZES, ALIAS_ROWS } = art.layout;

export default function ObjectAnatomy({
	variant,
}: {
	/** Which drawing: one card and Birthday, one card with Birthday and Rename, two cards compared, or a stamped form. */
	readonly variant: Variant;
}) @{
	const kind: Variant = variant;
	const start = startOf(kind);
	const names = isAlias(kind) ? ALIASES : NAMES;
	let view = state<View>(start);
	let said = state('');
	const oldAge = computed(() => crossedAge(view));
	const oldName = computed(() => view.pastName);
	const sameName = computed(() => (view.field === 'none' ? '' : view.name));
	const nameMark = computed(() => (oldName === '' ? 'none' : 'set'));
	const sameMark = computed(() => (sameName === '' ? 'none' : 'set'));
	const ageMark = computed(() => (oldAge === '' ? 'none' : 'set'));
	const slots = computed(() => trailSlots(view));
	const first = computed(() => slots.first);
	const second = computed(() => slots.second);
	const gone = computed(() => droppedAge(view));
	const firstMark = computed(() => (first === '' ? 'none' : 'set'));
	const secondMark = computed(() => (second === '' ? 'none' : 'set'));
	const aliasStrike = computed(() => (oldName === ALIASES[1] ? art.alias.strikes.long : art.alias.strikes.short));
	const cover = computed(() => (disguised(view) ? 'on' : 'off'));
	const aliasWash = computed(() => (view.name === ALIASES[1] ? art.alias.washes.long : art.alias.washes.short));
	const aliasRise = ALIAS_ROWS.name - ALIAS_ROWS.nameLabel;
	const caption =
		kind === 'alias'
			? 'An ink drawing of a paper ID card: a photo of a smiling man, the name Lalo and the age 41. Press Go undercover: Lalo is struck out, Jorge de Guzman is written in over a yellow wash, and joke-shop glasses with a huge moustache drop onto his face; his face, hair, shirt and the age stay exactly the same. Press Blow his cover to take the disguise off and go back to Lalo.'
			: kind === 'alias-two'
				? 'An ink drawing of a paper ID card: a photo of a smiling man, the name Lalo and the age 41. Go undercover strikes out the name, writes the other one and puts joke-shop glasses and a moustache on his face; Birthday changes the age only and leaves the name and the disguise alone.'
				: kind === 'stamp'
			? 'An ink drawing of a paper form with a name line and an age line, and a rubber stamp beside it. Press Birthday: the stamp comes down on the age line only, the old age is struck out and stays beside the new one, and the name line stays clean.'
			: kind === 'compare'
				? 'Two identical paper ID cards side by side. Press Birthday: on the left card both the name and the age are struck out and written again; on the right card only the age is.'
				: kind === 'rename'
					? 'An ink drawing of a paper ID card with a name line and an age line. Birthday strikes out the age and writes the new one; Rename does the same to the name only.'
					: 'An ink drawing of a paper ID card with a name line and an age line. Press Birthday: the age is struck out and the new one written in over a yellow wash; the name is untouched.';
	const box = kind === 'compare' ? '-24 -56 460 306' : isAlias(kind) ? '-24 -24 560 282' : '-30 -24 470 282';

	function go(field: Field) {
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const moved = press(view, field, performance.now(), calm ? 0 : gapOf(kind), names);
		if (moved === view) return;
		view = moved;
		said = describe(moved, kind);
	}

	<figure
		class="anatomy object"
		data-variant={kind}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			view = start;
			said = describe(start, kind);
		}}
	>
		@if (isAlias(kind)) {
			<svg class="scene" viewBox={box} aria-hidden="true">
				<g class="card alias-card" data-field={view.field} data-beat={view.beat} data-all="one">
					<use class="pencil" href={INK + art.alias.pencil} />
					<use class="shade" href={INK + art.alias.shadow} />
					<use class="hatch deep" href={INK + art.alias.shadowHatch} />
					<use class="paper" href={INK + art.alias.body} />
					<use class="hatch faint" href={INK + art.alias.band} />
					<g class="portrait">
						<use class="backdrop" href={INK + art.alias.portrait.photo} />
						<use class="hatch faint" href={INK + art.alias.portrait.backdrop} />
						<use class="shirt" href={INK + art.alias.portrait.shirt} />
						<use class="skin" href={INK + art.alias.portrait.skin} />
						<use class="hair" href={INK + art.alias.portrait.hair} />
						<use class="hatch" href={INK + art.alias.portrait.hatch} />
						<use class="ink" href={INK + art.alias.portrait.ink} />
						<g class="disguise" data-cover={cover}>
							<use class="hatch" href={INK + art.alias.portrait.disguise.hatch} />
							<use class="skin" href={INK + art.alias.portrait.disguise.skin} />
							<use class="hair" href={INK + art.alias.portrait.disguise.dark} />
							<use class="ink" href={INK + art.alias.portrait.disguise.ink} />
						</g>
					</g>
					<use class="ink" href={INK + art.alias.portrait.frame} />
					<use class="ink" href={INK + art.alias.rules} />
					<use class="ink" href={INK + art.alias.ink} />
					<g class="row name-row" data-mark={nameMark}>
						<g class="spot">
							<use class="wash" href={INK + aliasWash.wash} />
							<use class="wash pool" href={INK + aliasWash.pool} />
							<use class="wash-edge" href={INK + aliasWash.edge} />
						</g>
						<text class="label" x={ALIAS_ROWS.x} y={ALIAS_ROWS.nameLabel}>name</text>
						<g transform={'translate(' + ALIAS_ROWS.old + ' ' + ALIAS_ROWS.nameLabel + ')'}>
							<g class="crossed" style={'--step:' + (ALIAS_ROWS.x - ALIAS_ROWS.old) + 'px; --rise:' + aliasRise + 'px; --k:' + SIZES.now / SIZES.old}>
								<text class="old">{oldName}</text>
								<use class="strike" href={INK + aliasStrike.d} style={'--l:' + aliasStrike.length} />
							</g>
						</g>
						<text class="now" x={ALIAS_ROWS.x} y={ALIAS_ROWS.name}>{view.name}</text>
					</g>
					<g class="row age-row" data-mark={ageMark}>
						<g class="spot">
							<use class="wash" href={INK + art.alias.washes.age.wash} />
							<use class="wash pool" href={INK + art.alias.washes.age.pool} />
							<use class="wash-edge" href={INK + art.alias.washes.age.edge} />
						</g>
						<text class="label" x={ALIAS_ROWS.x} y={ALIAS_ROWS.ageLabel}>age</text>
						<g transform={'translate(' + ALIAS_ROWS.ageOld + ' ' + ALIAS_ROWS.ageLabel + ')'}>
							<g class="crossed" style={'--step:' + (ALIAS_ROWS.x - ALIAS_ROWS.ageOld) + 'px; --rise:' + aliasRise + 'px; --k:' + SIZES.now / SIZES.old}>
								<text class="old">{oldAge}</text>
								<use class="strike" href={INK + art.alias.strikes.age.d} style={'--l:' + art.alias.strikes.age.length} />
							</g>
						</g>
						<text class="now" x={ALIAS_ROWS.x} y={ALIAS_ROWS.age}>{view.age}</text>
					</g>
				</g>
			</svg>
		} @else if (kind === 'stamp') {
			<svg class="scene" viewBox="0 0 600 300" aria-hidden="true">
				<g class="form" data-field={view.field} data-beat={view.beat}>
					<use class="pencil" href={INK + art.form.pencil} />
					<use class="shade" href={INK + art.form.shadow} />
					<use class="hatch deep" href={INK + art.form.shadowHatch} />
					<use class="paper" href={INK + art.form.sheet} />
					<use class="hatch faint" href={INK + art.form.band} />
					<use class="ink" href={INK + art.form.rules} />
					<use class="ink" href={INK + art.form.ink} />
					<use class="paper" href={INK + art.form.boxes.name} />
					<use class="ink" href={INK + art.form.boxInk.name} />
					<text class="label" x={LINES.label} y={LINES.name}>name</text>
					<text class="now still" x={LINES.value} y={LINES.name}>{view.name}</text>
					<g class="trail" data-mark={secondMark}>
						<g class="spot">
							<use class="wash" href={INK + art.form.wash.wash} />
							<use class="wash pool" href={INK + art.form.wash.pool} />
							<use class="wash-edge" href={INK + art.form.wash.edge} />
						</g>
						<g transform={'translate(' + SLOTS.gone + ' ' + LINES.age + ')'}>
							<g class="shift gone" style={'--step:' + (SLOTS.first - SLOTS.gone) + 'px'}>
								<text class="old trail-old">{gone}</text>
								<use class="strike set" href={INK + art.form.strike.d} style={'--l:' + art.form.strike.length} />
							</g>
						</g>
						<g transform={'translate(' + SLOTS.first + ' ' + LINES.age + ')'}>
							<g class="shift first" data-mark={firstMark} style={'--step:' + (SLOTS.second - SLOTS.first) + 'px'}>
								<text class="old trail-old">{first}</text>
								<use class="strike set" href={INK + art.form.strike.d} style={'--l:' + art.form.strike.length} />
							</g>
						</g>
						<g transform={'translate(' + SLOTS.second + ' ' + LINES.age + ')'}>
							<g class="crossed second" data-mark={secondMark} style={'--step:' + (SLOTS.newest - SLOTS.second) + 'px; --k:' + TRAIL_SIZES.now / TRAIL_SIZES.old}>
								<text class="old trail-old">{second}</text>
								<use class="strike" href={INK + art.form.strike.d} style={'--l:' + art.form.strike.length} />
							</g>
						</g>
						<g class="stamped">
							<use class="ink" href={INK + art.form.imprint} />
							<text class="now imprint" x={SLOTS.newest} y={LINES.age}>{view.age}</text>
						</g>
					</g>
					<use class="paper" href={INK + art.form.boxes.age} />
					<use class="ink" href={INK + art.form.boxInk.age} />
					<text class="label" x={LINES.label} y={LINES.age}>age</text>
					<g transform="translate(520 262) scale(1.15)">
						<use class="hatch deep contact" href={INK + art.stamp.contact} />
						<g class="stamp">
							<use class="wood" href={INK + art.stamp.wood} />
							<use class="hatch" href={INK + art.stamp.shade} />
							<use class="rubber" href={INK + art.stamp.rubber} />
							<use class="hatch" href={INK + art.stamp.rubberHatch} />
							<use class="ink" href={INK + art.stamp.ink} />
						</g>
					</g>
				</g>
			</svg>
		} @else if (kind === 'compare') {
			<div class="pair">
				<svg class="scene" viewBox={box} aria-hidden="true">
					<text class="hand" x="200" y="-20">ALL REWRITTEN</text>
					<g class="card" data-field={view.field} data-beat={view.beat} data-all="all">
						<use class="pencil" href={INK + art.card.pencil} />
						<use class="shade" href={INK + art.card.shadow} />
						<use class="hatch deep" href={INK + art.card.shadowHatch} />
						<use class="paper" href={INK + art.card.body} />
						<use class="hatch faint" href={INK + art.card.band} />
						<use class="photo" href={INK + art.card.photo} />
						<use class="hatch faint" href={INK + art.card.photoHatch} />
						<use class="paper" href={INK + art.card.face} />
						<use class="ink" href={INK + art.card.photoInk} />
						<use class="ink" href={INK + art.card.rules} />
						<use class="ink" href={INK + art.card.ink} />
						<g class="row name-row" data-mark={sameMark}>
							<g class="spot">
								<use class="wash" href={INK + art.card.washes.name.wash} />
								<use class="wash pool" href={INK + art.card.washes.name.pool} />
								<use class="wash-edge" href={INK + art.card.washes.name.edge} />
							</g>
							<text class="label" x={ROWS.label} y={ROWS.name}>name</text>
							<g transform={'translate(' + ROWS.old + ' ' + ROWS.name + ')'}>
								<g class="crossed" style={'--step:' + (ROWS.now - ROWS.old) + 'px; --k:' + SIZES.now / SIZES.old}>
									<text class="old">{sameName}</text>
									<use class="strike" href={INK + art.card.strikes.name.d} style={'--l:' + art.card.strikes.name.length} />
								</g>
							</g>
							<text class="now" x={ROWS.now} y={ROWS.name}>{view.name}</text>
						</g>
						<g class="row age-row" data-mark={ageMark}>
							<g class="spot">
								<use class="wash" href={INK + art.card.washes.age.wash} />
								<use class="wash pool" href={INK + art.card.washes.age.pool} />
								<use class="wash-edge" href={INK + art.card.washes.age.edge} />
							</g>
							<text class="label" x={ROWS.label} y={ROWS.age}>age</text>
							<g transform={'translate(' + ROWS.old + ' ' + ROWS.age + ')'}>
								<g class="crossed" style={'--step:' + (ROWS.now - ROWS.old) + 'px; --k:' + SIZES.now / SIZES.old}>
									<text class="old">{oldAge}</text>
									<use class="strike" href={INK + art.card.strikes.age.d} style={'--l:' + art.card.strikes.age.length} />
								</g>
							</g>
							<text class="now" x={ROWS.now} y={ROWS.age}>{view.age}</text>
						</g>
					</g>
				</svg>
				<svg class="scene" viewBox={box} aria-hidden="true">
					<text class="hand" x="200" y="-20">ONLY AGE</text>
					<g class="card" data-field={view.field} data-beat={view.beat} data-all="one">
						<use class="pencil" href={INK + art.card.pencil} />
						<use class="shade" href={INK + art.card.shadow} />
						<use class="hatch deep" href={INK + art.card.shadowHatch} />
						<use class="paper" href={INK + art.card.body} />
						<use class="hatch faint" href={INK + art.card.band} />
						<use class="photo" href={INK + art.card.photo} />
						<use class="hatch faint" href={INK + art.card.photoHatch} />
						<use class="paper" href={INK + art.card.face} />
						<use class="ink" href={INK + art.card.photoInk} />
						<use class="ink" href={INK + art.card.rules} />
						<use class="ink" href={INK + art.card.ink} />
						<g class="row name-row" data-mark={nameMark}>
							<g class="spot">
								<use class="wash" href={INK + art.card.washes.name.wash} />
								<use class="wash pool" href={INK + art.card.washes.name.pool} />
								<use class="wash-edge" href={INK + art.card.washes.name.edge} />
							</g>
							<text class="label" x={ROWS.label} y={ROWS.name}>name</text>
							<g transform={'translate(' + ROWS.old + ' ' + ROWS.name + ')'}>
								<g class="crossed" style={'--step:' + (ROWS.now - ROWS.old) + 'px; --k:' + SIZES.now / SIZES.old}>
									<text class="old">{oldName}</text>
									<use class="strike" href={INK + art.card.strikes.name.d} style={'--l:' + art.card.strikes.name.length} />
								</g>
							</g>
							<text class="now" x={ROWS.now} y={ROWS.name}>{view.name}</text>
						</g>
						<g class="row age-row" data-mark={ageMark}>
							<g class="spot">
								<use class="wash" href={INK + art.card.washes.age.wash} />
								<use class="wash pool" href={INK + art.card.washes.age.pool} />
								<use class="wash-edge" href={INK + art.card.washes.age.edge} />
							</g>
							<text class="label" x={ROWS.label} y={ROWS.age}>age</text>
							<g transform={'translate(' + ROWS.old + ' ' + ROWS.age + ')'}>
								<g class="crossed" style={'--step:' + (ROWS.now - ROWS.old) + 'px; --k:' + SIZES.now / SIZES.old}>
									<text class="old">{oldAge}</text>
									<use class="strike" href={INK + art.card.strikes.age.d} style={'--l:' + art.card.strikes.age.length} />
								</g>
							</g>
							<text class="now" x={ROWS.now} y={ROWS.age}>{view.age}</text>
						</g>
					</g>
				</svg>
			</div>
		} @else {
			<svg class="scene" viewBox={box} aria-hidden="true">
				<g class="card" data-field={view.field} data-beat={view.beat} data-all="one">
					<use class="pencil" href={INK + art.card.pencil} />
					<use class="shade" href={INK + art.card.shadow} />
					<use class="hatch deep" href={INK + art.card.shadowHatch} />
					<use class="paper" href={INK + art.card.body} />
					<use class="hatch faint" href={INK + art.card.band} />
					<use class="photo" href={INK + art.card.photo} />
					<use class="hatch faint" href={INK + art.card.photoHatch} />
					<use class="paper" href={INK + art.card.face} />
					<use class="ink" href={INK + art.card.photoInk} />
					<use class="ink" href={INK + art.card.rules} />
					<use class="ink" href={INK + art.card.ink} />
					<g class="row name-row" data-mark={nameMark}>
						<g class="spot">
							<use class="wash" href={INK + art.card.washes.name.wash} />
							<use class="wash pool" href={INK + art.card.washes.name.pool} />
							<use class="wash-edge" href={INK + art.card.washes.name.edge} />
						</g>
						<text class="label" x={ROWS.label} y={ROWS.name}>name</text>
						<g transform={'translate(' + ROWS.old + ' ' + ROWS.name + ')'}>
							<g class="crossed" style={'--step:' + (ROWS.now - ROWS.old) + 'px; --k:' + SIZES.now / SIZES.old}>
								<text class="old">{oldName}</text>
								<use class="strike" href={INK + art.card.strikes.name.d} style={'--l:' + art.card.strikes.name.length} />
							</g>
						</g>
						<text class="now" x={ROWS.now} y={ROWS.name}>{view.name}</text>
					</g>
					<g class="row age-row" data-mark={ageMark}>
						<g class="spot">
							<use class="wash" href={INK + art.card.washes.age.wash} />
							<use class="wash pool" href={INK + art.card.washes.age.pool} />
							<use class="wash-edge" href={INK + art.card.washes.age.edge} />
						</g>
						<text class="label" x={ROWS.label} y={ROWS.age}>age</text>
						<g transform={'translate(' + ROWS.old + ' ' + ROWS.age + ')'}>
							<g class="crossed" style={'--step:' + (ROWS.now - ROWS.old) + 'px; --k:' + SIZES.now / SIZES.old}>
								<text class="old">{oldAge}</text>
								<use class="strike" href={INK + art.card.strikes.age.d} style={'--l:' + art.card.strikes.age.length} />
							</g>
						</g>
						<text class="now" x={ROWS.now} y={ROWS.age}>{view.age}</text>
					</g>
				</g>
			</svg>
		}
		<div class="buttons">
			@if (isAlias(kind)) {
				<button type="button" class="press" onClick={() => go('name')}>
					<svg viewBox={'0 0 ' + art.button.width + ' ' + art.button.height} preserveAspectRatio="none" aria-hidden="true">
						<use class="tab-side" href={INK + art.button.side} />
						<use class="tab-face" href={INK + art.button.face} />
						<use class="tab-wash" href={INK + art.button.wash} />
						<use class="tab-ink" href={INK + art.button.ink} />
					</svg>
					<span class="labels" data-cover={cover}>
						<span class="go">Go undercover</span>
						<span class="blow">Blow his cover</span>
					</span>
				</button>
			}
			@if (kind !== 'alias') {
				<button type="button" class="press" onClick={() => go('age')}>
					<svg viewBox={'0 0 ' + art.button.width + ' ' + art.button.height} preserveAspectRatio="none" aria-hidden="true">
						<use class="tab-side" href={INK + art.button.side} />
						<use class="tab-face" href={INK + art.button.face} />
						<use class="tab-wash" href={INK + art.button.wash} />
						<use class="tab-ink" href={INK + art.button.ink} />
					</svg>
					<span>Birthday</span>
				</button>
			}
			@if (kind === 'rename') {
				<button type="button" class="press" onClick={() => go('name')}>
					<svg viewBox={'0 0 ' + art.button.width + ' ' + art.button.height} preserveAspectRatio="none" aria-hidden="true">
						<use class="tab-side" href={INK + art.button.side} />
						<use class="tab-face" href={INK + art.button.face} />
						<use class="tab-wash" href={INK + art.button.wash} />
						<use class="tab-ink" href={INK + art.button.ink} />
					</svg>
					<span>Rename</span>
				</button>
			}
		</div>
		<figcaption class="sr">{caption}</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.object {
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

			.pair {
				display: grid;
				grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
				gap: var(--space-s) var(--space-m);
			}

			.paper {
				fill: var(--sheet);
			}

			.photo {
				fill: color-mix(in oklch, var(--sheet) 88%, var(--ink));
			}

			.shade {
				fill: var(--figure-shade);
			}

			.ink {
				fill: var(--ink);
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

			.faint {
				opacity: 0.45;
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

			.wood {
				fill: var(--figure-kraft);
			}

			.rubber {
				fill: var(--sheet);
			}

			.label,
			.old,
			.now,
			.hand {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				fill: var(--ink);
			}

			.label {
				font-size: 15px;
				font-weight: 600;
				opacity: 0.7;
			}

			.now {
				font-size: 34px;
				font-weight: 800;
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-dasharray: 260;
			}

			.row[data-mark='set'] .now,
			.trail[data-mark='set'] .imprint {
				fill: var(--on-accent);
				stroke: var(--on-accent);
			}

			.card .label {
				font-size: 13px;
			}

			.alias-card .label {
				font-size: 14px;
			}

			.portrait .ink {
				fill: var(--on-accent);
			}

			.portrait .hatch {
				stroke: var(--on-accent);
			}

			.backdrop {
				fill: color-mix(in oklab, var(--purple) 30%, var(--cream));
			}

			.skin {
				fill: color-mix(in oklch, var(--pink) 28%, color-mix(in oklch, var(--yellow) 22%, var(--cream)));
			}

			.shirt {
				fill: color-mix(in oklch, var(--green-star) 60%, var(--cream));
			}

			.hair {
				fill: color-mix(in oklch, var(--on-accent) 88%, var(--cream));
			}

			.fur {
				fill: color-mix(in oklch, var(--highlight) 80%, var(--on-accent));
			}

			.disguise {
				transform-box: fill-box;
				transform-origin: 50% 0;
			}

			.disguise[data-cover='off'] {
				opacity: 0;
			}

			.card[data-field='name'] .disguise[data-cover='on'] {
				animation: var(--don) 420ms 380ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.card[data-field='name'] .disguise[data-cover='off'] {
				animation: var(--doff) 360ms ease-in both;
			}

			@keyframes don-a {
				from {
					transform: translateY(-24px) rotate(-12deg);
					opacity: 0;
				}

				6% {
					opacity: 1;
				}

				70% {
					transform: translateY(2px) rotate(4deg);
				}
			}

			@keyframes doff-a {
				from {
					opacity: 1;
				}

				65% {
					transform: translateY(-18px) rotate(10deg);
					opacity: 1;
				}

				to {
					transform: translateY(-24px) rotate(12deg);
					opacity: 0;
				}
			}

			@keyframes don-b {
				from {
					transform: translateY(-24px) rotate(-12deg);
					opacity: 0;
				}

				6% {
					opacity: 1;
				}

				70% {
					transform: translateY(2px) rotate(4deg);
				}
			}

			@keyframes doff-b {
				from {
					opacity: 1;
				}

				65% {
					transform: translateY(-18px) rotate(10deg);
					opacity: 1;
				}

				to {
					transform: translateY(-24px) rotate(12deg);
					opacity: 0;
				}
			}

			.labels {
				display: grid;
			}

			.labels > span {
				grid-area: 1 / 1;
			}

			.labels[data-cover='off'] .blow,
			.labels[data-cover='on'] .go {
				visibility: hidden;
			}

			.old {
				font-size: 15px;
				font-weight: 600;
				opacity: 0.6;
			}

			.trail-old {
				font-size: 17px;
			}

			.hand {
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: 22px;
				letter-spacing: 0.16em;
				text-anchor: middle;
			}

			.strike {
				fill: none;
				stroke: var(--ink);
				stroke-width: 1.6;
				stroke-linecap: round;
				stroke-dasharray: var(--l);
			}

			.spot {
				opacity: 0;
			}

			.row[data-mark='set'] .spot,
			.trail[data-mark='set'] .spot {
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

			.pool {
				fill: var(--marker);
				stroke: none;
				opacity: 0.5;

				html.dark & {
					fill: var(--marker);
					stroke: none;
					opacity: 0.5;
				}
			}

			.wash-edge {
				fill: var(--highlight);
				opacity: 0.6;
			}

			.crossed[data-mark='none'],
			.row[data-mark='none'] .crossed,
			.shift[data-mark='none'] {
				display: none;
			}

			.card[data-beat='odd'],
			.form[data-beat='odd'] {
				--strike: strike-a;
				--slide: slide-a;
				--shift: shift-a;
				--ink-in: ink-in-a;
				--wash-in: wash-in-a;
				--stamp: stamp-a;
				--lift: lift-a;
				--land: land-a;
				--don: don-a;
				--doff: doff-a;
			}

			.card[data-beat='even'],
			.form[data-beat='even'] {
				--strike: strike-b;
				--slide: slide-b;
				--shift: shift-b;
				--ink-in: ink-in-b;
				--wash-in: wash-in-b;
				--stamp: stamp-b;
				--lift: lift-b;
				--land: land-b;
				--don: don-b;
				--doff: doff-b;
			}

			.crossed {
				transform-origin: 0 0;
			}

			.card[data-field='age'] .age-row .strike,
			.card[data-field='name'] .name-row .strike,
			.card[data-all='all'][data-field='age'] .name-row .strike {
				animation: var(--strike) 220ms ease-out both;
			}

			.card[data-field='age'] .age-row .crossed,
			.card[data-field='name'] .name-row .crossed,
			.card[data-all='all'][data-field='age'] .name-row .crossed {
				animation: var(--slide) 280ms 220ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.card[data-field='age'] .age-row .now,
			.card[data-field='name'] .name-row .now,
			.card[data-all='all'][data-field='age'] .name-row .now {
				animation: var(--ink-in) 480ms 400ms ease-out both;
			}

			.card[data-field='age'] .age-row .spot,
			.card[data-field='name'] .name-row .spot,
			.card[data-all='all'][data-field='age'] .name-row .spot {
				animation: var(--wash-in) 380ms 440ms ease-out both;
			}

			.form[data-field='age'] .second .strike {
				animation: var(--strike) 200ms ease-out both;
			}

			.form[data-field='age'] .second {
				animation: var(--slide) 220ms 200ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.form[data-field='age'] .shift {
				animation: var(--shift) 220ms 200ms cubic-bezier(0.3, 0.7, 0.4, 1) both;
			}

			.form[data-field='age'] .stamped {
				animation: var(--land) 1000ms linear both;
			}

			.form[data-field='age'] .spot {
				animation: var(--wash-in) 360ms 520ms ease-out both;
			}

			.form[data-field='age'] .stamp {
				animation: var(--stamp) 1000ms ease-in-out both;
			}

			.form[data-field='age'] .contact {
				animation: var(--lift) 1000ms linear both;
			}

			@keyframes strike-a {
				from {
					stroke-dashoffset: var(--l);
				}

				to {
					stroke-dashoffset: 0;
				}
			}

			@keyframes strike-b {
				from {
					stroke-dashoffset: var(--l);
				}

				to {
					stroke-dashoffset: 0;
				}
			}

			@keyframes slide-a {
				from {
					transform: translate(var(--step), var(--rise, 0px)) scale(var(--k));
				}
			}

			@keyframes slide-b {
				from {
					transform: translate(var(--step), var(--rise, 0px)) scale(var(--k));
				}
			}

			@keyframes shift-a {
				from {
					transform: translateX(var(--step));
				}
			}

			@keyframes shift-b {
				from {
					transform: translateX(var(--step));
				}
			}

			@keyframes ink-in-a {
				from {
					stroke-dashoffset: 260;
					fill-opacity: 0;
				}

				55% {
					fill-opacity: 0;
				}

				to {
					stroke-dashoffset: 0;
					fill-opacity: 1;
				}
			}

			@keyframes ink-in-b {
				from {
					stroke-dashoffset: 260;
					fill-opacity: 0;
				}

				55% {
					fill-opacity: 0;
				}

				to {
					stroke-dashoffset: 0;
					fill-opacity: 1;
				}
			}

			@keyframes wash-in-a {
				from {
					opacity: 0;
				}
			}

			@keyframes wash-in-b {
				from {
					opacity: 0;
				}
			}

			@keyframes stamp-a {
				30% {
					transform: translate(-243.5px, -45px);
				}

				42%,
				52% {
					transform: translate(-243.5px, -21px);
				}

				64% {
					transform: translate(-243.5px, -45px);
				}
			}

			@keyframes stamp-b {
				30% {
					transform: translate(-243.5px, -45px);
				}

				42%,
				52% {
					transform: translate(-243.5px, -21px);
				}

				64% {
					transform: translate(-243.5px, -45px);
				}
			}

			@keyframes lift-a {
				8%,
				92% {
					opacity: 0;
				}
			}

			@keyframes lift-b {
				8%,
				92% {
					opacity: 0;
				}
			}

			@keyframes land-a {
				0%,
				51.9% {
					opacity: 0;
				}

				52% {
					opacity: 1;
				}
			}

			@keyframes land-b {
				0%,
				51.9% {
					opacity: 0;
				}

				52% {
					opacity: 1;
				}
			}

			.buttons {
				display: flex;
				flex-wrap: wrap;
				justify-content: center;
				gap: var(--space-s);
				margin-top: var(--space-xs);
			}

			.press {
				position: relative;
				display: inline-grid;
				place-items: center;
				min-width: 9rem;
				min-height: 2.9rem;
				padding: 0 1.2rem 0.35rem;
				border: 0;
				background: none;
				color: var(--on-accent);
				font: 700 1.05rem/1 'Shantell Sans', system-ui, sans-serif;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			.press svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.press span {
				position: relative;
			}

			.press:active svg,
			.press:active span {
				transform: translateY(2px);
			}

			.press:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 4px;
				border-radius: 10px;
			}

			.tab-face {
				fill: color-mix(in oklch, var(--pink) 55%, var(--cream));
			}

			.tab-wash {
				fill: var(--pink);
				opacity: 0.7;

				html.dark & {
					opacity: 1;
				}
			}

			.tab-side {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				stroke-linecap: round;
				opacity: 0.8;
			}

			.tab-ink {
				fill: var(--ink);
			}

			@media (prefers-reduced-motion: reduce) {
				.scene *,
				.press * {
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
