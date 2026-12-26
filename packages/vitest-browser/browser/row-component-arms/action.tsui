type Form = { readonly path: string; readonly fields: Readonly<Record<string, string>> };

export default function Action({ form, consequence }: { readonly form: Form; readonly consequence: string | null }) @{
	<div class="action">
		@if (consequence === null) {
			<form method="post" action={form.path} data-plain>
				@for (const [name, value] of Object.entries(form.fields); key name) {
					<input type="hidden" name={name} value={value} />
				}
				<button type="submit">Go</button>
			</form>
		} @else {
			<details data-confirm>
				<summary>Go…</summary>
				<p>{consequence}</p>
				<form method="post" action={form.path}>
					@for (const [name, value] of Object.entries(form.fields); key name) {
						<input type="hidden" name={name} value={value} />
					}
					<button type="submit">Yes</button>
				</form>
			</details>
		}
	</div>
}
