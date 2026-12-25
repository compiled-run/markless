export function Mark({ kind }: { readonly kind: string }) @{
	<i data-mark>
		@switch (kind) {
			@case 'plus': {
				<b>+</b>
			}
			@case 'minus': {
				<b>-</b>
			}
		}
	</i>
}
