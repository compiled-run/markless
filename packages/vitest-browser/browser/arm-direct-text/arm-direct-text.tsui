import { computed, state } from '@markless/core';

export default function Page() @{
	let revision = state(1);
	let open = state(true);
	const shown = computed(() => revision > 0);

	<main>
		<button type="button" data-bump onClick={() => (revision = revision + 1)}>Bump</button>
		<section data-arm>
			@if (shown) {
				<>
				Revision {revision}
				<form method="post" action="/never">
					<input name="typed" data-typed />
					<textarea name="said" data-said></textarea>
					<select name="pick" data-pick>
						<option value="a">A</option>
						<option value="b">B</option>
					</select>
					<details data-more>
						<summary>More</summary>
						<p>Details</p>
					</details>
				</form>
				</>
			}
		</section>
		<button type="button" data-toggle onClick={() => (open = !open)}>Toggle</button>
		<section data-flip>
			@if (open) {
				<>
				Count {revision}
				<input name="counted" data-counted />
				</>
			} @else {
				<>
				Closed
				<input name="closed" data-closed />
				</>
			}
		</section>
	</main>
}
