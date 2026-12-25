// A Save dialog for a bike repair shop's new file: the folder chosen in Where becomes part of the address.
import { computed, element, state } from '@markless/core';
import * as save from './save-as.ts';

export default function SaveAs() @{
	let name = state(save.START_NAME);
	let where = state<string>('pages/repairs');
	let saved = state<string[]>([]);
	let address = state('/');
	let title = state('');
	const field = element<HTMLInputElement>();
	const footer = computed(() => save.willAnswer(where, name));
	const view = computed(() => save.view(saved, address));
	const canSave = computed(() => save.isPage(where, name));

	<figure
		class="pages-run save-as"
		data-view={view}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			name = save.START_NAME;
			field.value = save.START_NAME;
			where = 'pages/repairs';
			saved = [];
			address = '/';
		}}
	>
		<form
			class="dialog"
			onSubmit={(event) => {
				event.preventDefault();
				if (!canSave) return;
				const opened = save.opened(where, name);
				if (!opened) return;
				saved = [...saved, save.fileOf(where, name)];
				title = name;
				address = opened;
			}}
		>
			<label class="row as">
				<span>Save As:</span>
				<input
					el={field}
					type="text"
					value={save.START_NAME}
					spellcheck="false"
					autocomplete="off"
					onInput={(event) => {
						if (!(event.target instanceof HTMLInputElement)) return;
						name = save.cleaned(event.target.value);
					}}
				/>
				<i>.tsrx</i>
			</label>
			<label class="row where">
				<span>Where:</span>
				<select
					onChange={(event) => {
						if (!(event.target instanceof HTMLSelectElement)) return;
						where = event.target.value;
					}}
				>
					@for (const folder of save.FOLDERS; key folder) {
						<option value={folder} selected={folder === 'pages/repairs'}>
							{folder}
						</option>
					}
				</select>
			</label>
			<p class="footer" aria-live="polite">{footer}</p>
			<button class="save" type="submit" disabled={!canSave}>Save</button>
		</form>

		<div class="browser">
			<p class="bar">
				<span class="host">spokes.example</span>
				<b>{address}</b>
			</p>
			<div class="page">
				<p class="title home">Spokes & Sons</p>
				<p class="title section">Repairs</p>
				<p class="title new">{title}</p>
				<p class="title lost">Not found</p>
				<i class="picture" />
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of a Save dialog beside a browser, for a bike repair shop. The new file is brakes.tsrx. Choose a folder in Where, and the dialog says the address the file will answer. Save, and the browser opens it. Escape starts again.
		</figcaption>

		<style>
			.save-as {
				display: flex;
				flex-wrap: wrap;
				gap: var(--space-s);
				align-items: start;
				justify-content: center;
				margin: var(--space-m) auto;
				max-width: 680px;
				font-family: 'Shantell Sans', sans-serif;
			}

			.save-as .dialog,
			.save-as .browser {
				position: relative;
				container-type: inline-size;
				background: 0 0 / 100% 100% no-repeat;
			}

			.save-as .dialog {
				--u: calc(100cqw / 200);
				flex: 1 1 300px;
				max-width: 420px;
				aspect-ratio: 200 / 120;
				margin: 0;
				background-image: url(/examples/ink/pages-files2-dialog.svg);
			}

			.save-as .browser {
				--u: calc(100cqw / 200);
				flex: 1 1 300px;
				aspect-ratio: 200 / 150;
				background-image: url(/examples/ink/pages-files2-browser.svg);
				user-select: none;
				-webkit-user-select: none;
			}

			.save-as .row,
			.save-as .save {
				font-size: calc(9 * var(--u));
			}

			.save-as .row {
				position: absolute;
				left: calc(12 * var(--u));
				right: calc(12 * var(--u));
				display: flex;
				align-items: center;
				gap: calc(4 * var(--u));
			}

			.save-as .as {
				top: calc(12 * var(--u));
			}

			.save-as .where {
				top: calc(34 * var(--u));
			}

			.save-as .row span {
				width: calc(44 * var(--u));
				font-weight: 700;
				text-align: right;
			}

			.save-as input,
			.save-as select {
				flex: 1;
				min-width: 0;
				padding: calc(2 * var(--u)) calc(4 * var(--u));
				border: 2px solid;
				border-radius: calc(4 * var(--u));
				background: none;
				color: inherit;
				font: calc(8.5 * var(--u)) var(--font-mono);
				accent-color: var(--ink);
			}

			.save-as select option {
				background: var(--paper);
				color: var(--ink);
			}

			.save-as .row i {
				font: normal calc(8.5 * var(--u)) var(--font-mono);
			}

			.save-as .footer {
				position: absolute;
				top: calc(58 * var(--u));
				left: calc(12 * var(--u));
				right: calc(12 * var(--u));
				margin: 0;
				padding: calc(3 * var(--u)) calc(5 * var(--u));
				background: 0 0 / 100% 100% no-repeat url(/examples/ink/pages-run-wash.svg);
				color: var(--on-accent);
				font: calc(7.6 * var(--u)) / 1.35 var(--font-mono);
			}

			.save-as .save {
				position: absolute;
				top: calc(96 * var(--u));
				left: calc(140 * var(--u));
				width: calc(50 * var(--u));
				height: calc(14 * var(--u));
				padding: 0;
				border: 0;
				background: none;
				color: var(--on-accent);
				font-family: inherit;
				font-weight: 700;
				cursor: pointer;
				user-select: none;
				-webkit-user-select: none;
			}

			.save-as .save:disabled {
				opacity: 0.35;
				cursor: not-allowed;
			}

			.save-as :focus-visible {
				outline: 2px dashed;
				outline-offset: 2px;
			}

			.save-as .bar {
				position: absolute;
				top: calc(6.5 * var(--u));
				left: calc(37 * var(--u));
				width: calc(136 * var(--u));
				height: calc(11 * var(--u));
				display: flex;
				align-items: center;
				margin: 0;
				font: calc(6.6 * var(--u)) var(--font-mono);
				white-space: nowrap;
				overflow: hidden;
			}

			.save-as .host {
				opacity: 0.7;
			}

			.save-as .page {
				position: absolute;
				inset: calc(26 * var(--u)) calc(10 * var(--u)) calc(10 * var(--u));
				text-align: center;
			}

			.save-as .title {
				display: none;
				margin: 0 0 calc(4 * var(--u));
				font-size: calc(13 * var(--u));
				font-weight: 700;
				text-transform: capitalize;
			}

			.save-as[data-view='home'] .home,
			.save-as[data-view='section'] .section,
			.save-as[data-view='new'] .new,
			.save-as[data-view='lost'] .lost {
				display: block;
			}

			.save-as .picture {
				display: block;
				width: calc(70 * var(--u));
				aspect-ratio: 60 / 56;
				margin: 0 auto;
				background: 50% 50% / contain no-repeat url(/examples/ink/pages-files2-bike.svg);
			}

			.save-as[data-view='lost'] .picture {
				background-image: url(/examples/ink/pages-run-not-found.svg);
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
