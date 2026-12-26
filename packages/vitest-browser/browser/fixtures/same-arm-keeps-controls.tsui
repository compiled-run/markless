import { computed, state } from '@markless/core';

type Step = { readonly label: string; readonly fields: Record<string, string>; readonly note: string };

function Step({ step }: { readonly step: Step }) @{
	const fields = computed(() => Object.entries(step.fields));

	<div data-step={step.label}>
		<form method="post" action="/never">
			@for (const [name, value] of fields; key name) {
				<input type="hidden" name={name} value={value} />
			}
			<input name="typed" data-typed />
			<textarea name="said" data-said></textarea>
			<select name="pick" data-pick>
				<option value="a">A</option>
				<option value="b">B</option>
			</select>
			<details data-more>
				<summary>More</summary>
				<p data-note>{step.note}</p>
			</details>
		</form>
	</div>
}

export function App() @{
	let steps = state([{ label: 'Still on', fields: { revision: '1' }, note: 'first' }] as Step[]);
	let revision = state(1);
	const shown = computed(() => revision > 0);

	function bump() {
		revision = revision + 1;
		steps = steps.map((step) => ({ ...step, fields: { revision: String(revision) }, note: `note ${revision}` }));
	}

	<main>
		<button type="button" data-bump onClick={bump}>Bump</button>
		<section data-rows>
			@for (const step of steps; key step.label) {
				<Step step={step} />
			}
		</section>
		<section data-arm>
			@if (shown) {
				<form method="post" action="/never">
					<input type="hidden" name="revision" value={String(revision)} />
					<input name="typed" data-typed />
					<textarea name="said" data-said></textarea>
					<details data-more>
						<summary>More</summary>
						<p data-note>{`note ${revision}`}</p>
					</details>
				</form>
			}
		</section>
	</main>
}
