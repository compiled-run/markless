export default function Rows({ items, mark }: { readonly items: readonly { readonly key: string }[]; readonly mark: string }) @{
	<ul>
		@for (const item of items; key item.key) {
			<li>{mark}{item.key}</li>
		}
	</ul>
}
